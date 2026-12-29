// The shop of this chapter: a small program with baskets on web1, web2 and web3, instead of nginx, and visitors who put something
// in a basket and then pay.
import { shop } from '../../configs.mjs';

// The guest has no PHP or Python, so the shop is a bash script. socat starts it for each request.
const SHOP = `#!/bin/bash
# The shop. It reads one request, such as GET /anna/add/tea, and answers it:
#   /NAME/add/THING  puts a thing in the basket     /NAME/basket  shows the basket
#   /NAME/pay        pays, and empties the basket
read -r method path rest || exit
while read -r line; do [ "$line" = $'\\r' ] && break; done
IFS=/ read -r x name action thing <<< "\${path//[^a-z0-9\\/]/}"

. /etc/lab/shop.conf      # baskets=files, or baskets= and the address of Redis
if [ "$baskets" = files ]; then
  add() { echo "$2" >> /srv/$1; }
  list() { cat /srv/$1; }
  empty() { rm -f /srv/$1; }
else
  add() { redis-cli -h $baskets rpush $1 "$2"; }
  list() { redis-cli -h $baskets lrange $1 0 -1; }
  empty() { redis-cli -h $baskets del $1; }
fi 2>/dev/null

status="200 OK"
if [ "$action" = add ]; then add $name $thing >/dev/null || status="500 Internal Server Error"; fi
basket=$(list $name 2>/dev/null); basket=\${basket//$'\\n'/ }
if [ -z "$basket" ]; then
  text="nothing in the basket on $HOSTNAME"
  [ "$action" = pay ] && status="404 Not Found"
elif [ "$action" = pay ]; then
  empty $name >/dev/null
  text="$basket paid on $HOSTNAME"
else
  text="$basket in the basket on $HOSTNAME"
fi
printf 'HTTP/1.1 %s\\r\\nContent-Length: %s\\r\\nConnection: close\\r\\n\\r\\n%s\\n' "$status" $((\${#text} + 1)) "$text"
`;

// One visitor after another: each puts tea in the basket, then pays, and sends back the cookies that it got. Each reports how paying went.
const SHOPPERS = `#!/bin/bash
trap '' PIPE      # a connection that is cut must not end this script
mkfifo /tmp/.pause; exec 9<>/tmp/.pause
ask() {
  code=000 who=-
  exec 3<>/dev/tcp/10.0.1.1/80 || return
  printf 'GET %s HTTP/1.1\\r\\nHost: shop.example\\r\\n%sConnection: close\\r\\n\\r\\n' "$1" "\${cookie:+Cookie: $cookie$'\\r\\n'}" >&3
  read -r -t 20 line <&3; line=\${line#* }; code=\${line%% *}
  while read -r -t 20 line <&3; do
    [ "$line" = $'\\r' ] && break
    case $line in [Ss]et-[Cc]ookie:*) line=\${line#*: }; line=\${line%$'\\r'}; cookie=\${line%%;*};; esac
  done
  read -r -t 20 line <&3; who=\${line##* }
  exec 3<&- 3>&-
} 2>/dev/null
n=0
while :; do
  n=$((n + 1)) cookie= a=\${EPOCHREALTIME/./}
  ask /visitor$n/add/tea; ask /visitor$n/pay
  b=\${EPOCHREALTIME/./}
  printf '\\035V %s %s %s\\037' "\${code:-000}" "\${who:--}" $(((b - a) / 1000)) > /dev/ttyS0
  read -r -t 0.3 -u 9
done
`;
export const START = 'setsid socat TCP-LISTEN:80,reuseaddr,fork,backlog=50 EXEC:/etc/lab/shop </dev/null >/dev/null 2>&1 &';
export const REDIS = 'redis-server --daemonize yes --save "" --protected-mode no --dir /tmp';
const WEBS = ['web1', 'web2', 'web3'];
const HOSTS = `127.0.0.1 localhost\n10.0.1.1 lb\n${WEBS.map((web, i) => `10.0.2.1${i + 1} ${web}\n`).join('')}`;

// file: the balancer's. baskets: where each server keeps them. shoppers: whether the visitors come.
export function basketShop({file = shop(), baskets = {}, shoppers = false, redis = false, setup = [], ...more} = {}) {
  const files = {'lb:/etc/haproxy/haproxy.cfg': file, 'lb:/etc/hosts': HOSTS, 'visitor:/etc/lab/shoppers': {text: SHOPPERS, mode: '755'}};
  for (const web of WEBS) {
    files[`${web}:/etc/lab/shop`] = {text: SHOP, mode: '755'};
    files[`${web}:/etc/lab/shop.conf`] = `baskets=${baskets[web] ?? (redis ? '10.0.2.50' : 'files')}\n`;
  }
  return {files, visitors: shoppers ? null : false, ...more,
    setup: [...WEBS.flatMap(web => [[web, 'nginx -s stop; while pidof nginx; do sleep 0.1; done'], [web, START]]), ...(redis ? [['inside', REDIS]] : []), ...setup],
    after: [...(more.after ?? []), ...(shoppers ? [['visitor', 'setsid /etc/lab/shoppers </dev/null >/dev/null 2>&1 &']] : [])]};
}

// The balancer's file with a cookie. values: what stands after `cookie` at the end of each server's line; '' leaves it out. The lines
// are short, with the servers' names and one `default-server check`, so that their ends show on a phone.
export const cookies = (values, {line = 'cookie SRV insert', ...more} = {}) =>
  shop({}, {...more, backend: [...(line ? [line] : []), 'default-server check']})
    .replace(/(server (web\d)) \S+ check/g, (all, start, web) => `${start} ${web}:80` + (values[WEBS.indexOf(web)] ? ' cookie ' + values[WEBS.indexOf(web)] : ''));

// What the next visitors meet. The first two may have come before a change, so they do not count.
export async function shopping({visitors}) {
  const list = (await visitors(10, 45000)).slice(2), used = new Set(list.filter(v => v.code === '200').map(v => v.server));
  return {enough: list.length >= 6, silent: list.some(v => v.code === '000' || v.code === '503'), lost: list.some(v => v.code !== '200'), used, only: used.size === 1 ? [...used][0] : null,
    missing: WEBS.filter(web => !used.has(web))};
}
// What the row of visitors says of the newest one.
export const said = ({code, server}) => code === '200' ? `paid on ${server}` : code === '404' ? `error 404 from ${server}, which has no such basket` : code === '000' ? 'no answer' : `error ${code}`;
export const DOWN = '<p>Not every visitor gets an answer. Do the balancer and all three servers still run? If you are not sure, choose <strong>Reset</strong>.</p>';
