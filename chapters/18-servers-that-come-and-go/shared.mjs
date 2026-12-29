// What the lessons of chapter 18 share: the balancer's file with servers that are found by name, the name server's list and its
// start, and the shop whose web servers say when they are ready, with the program on dns that keeps the list.
export const NAME = 'web.shop.example', LIST = '/etc/lab/servers';
export const address = n => `10.0.2.1${n}`;
export const listOf = servers => servers.map(n => `${address(n)} ${NAME}\n`).join('');
export const dnsmasq = `dnsmasq --no-resolv --no-hosts --addn-hosts=${LIST} --pid-file=/run/dnsmasq.pid`;
// Writes the list, and has the name server read it again.
export const setList = servers => `printf '${listOf(servers).replace(/\n/g, '\\n')}' > ${LIST}; pkill -HUP dnsmasq`;

export const found = ({resolver = '10.0.1.53', hold = '', places = '1-5'} = {}) => `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode http
  timeout connect 2s
  timeout client 10s
  timeout server 5s

resolvers shopdns
  nameserver dns ${resolver}:53
${hold ? `  hold obsolete ${hold}\n` : ''}
frontend shop
  bind :80
  default_backend servers

backend servers
  balance roundrobin
  default-server check resolvers shopdns init-addr none
  server-template place ${places} ${NAME}:80
`;

export const places = 'echo "show stat" | socat stdio /run/haproxy.sock | grep place | cut -d, -f2,18,74';
// What the balancer has in its places: {'10.0.2.11': 'UP', ...}.
export async function inPlaces(on) {
  const lines = (await on('lb', places)).text.trim().split('\n').map(line => line.split(','));
  return Object.fromEntries(lines.filter(([, , at]) => /^\d/.test(at ?? '')).map(([, state, at]) => [at.replace(/:\d+$/, ''), state]));
}
// Runs a command that takes server n off the list, and gives the seconds until the balancer no longer uses it, or more than limit. It
// asks the balancer and not the visitors, who are too few on a slow device. The clock starts before the command, which can take 1.6 s there.
export async function stays({on, pause}, n, limit, host, command) {
  const from = performance.now(), seconds = () => (performance.now() - from) / 1000;
  await on(host, command);
  for (let last = 0, silent = 0; ;) {
    const asked = seconds(), now = await inPlaces(on);
    if (now[address(n)]?.startsWith('UP')) last = asked;
    else if (Object.keys(now).length || ++silent > 3) return last;
    if (last > limit) return last;
    await pause(200);
  }
}
// Waits until every server of the list is up in the balancer: a command for a scene, at most 15 s.
export const untilUp = count => `i=0; until [ "$(${places} | grep -c 'UP,')" = ${count} ]; do i=$((i + 1)); [ $i -gt 75 ] && break; sleep 0.2; done`;

// ---- The shop whose servers say when they are ready ----
// nginx for a shop that has to load its prices first. page is where it says so; /alive says only that the program runs. Any other page is a 404.
export const shopPage = (page = 'ready', alive = false) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log off;
  server {
    listen 80;
${alive ? '    location = /alive { return 200 "yes\\n"; }\n' : ''}    location ~ ^/(${page})?$ {
      if (!-f /srv/${page}) { return 503 "still loading the prices\\n"; }
      return 200 "hello from $hostname\\n";
    }
  }
}
`;
export const keeper = (page = 'ready') => `page=/${page}
while sleep 1; do
  for n in 11 12 13; do
    server=10.0.2.$n
    curl -sf -m 1 $server$page > /srv/answer &&
      echo $server ${NAME}
  done > /srv/new
  cmp -s /srv/new ${LIST} && continue
  cp /srv/new ${LIST}
  pkill -HUP dnsmasq
done
`;
// Starts the keeper, or starts it again with a new file. Its number is kept in a file, so that only this program is stopped.
const restart = `kill $(cat /run/keeper.pid) 2>/dev/null
setsid sh -c 'echo $$ > /run/keeper.pid; exec sh /etc/lab/keeper' </dev/null >/dev/null 2>&1 &
sleep 0.2
`;
export const RESTART = 'sh /etc/lab/restart-keeper';
// The scene. ready: the servers that are ready at the start, page: the page that says so, asks: the page that the keeper asks for.
export function readyShop({config = found(), ready = [1, 2, 3], page = 'ready', asks = page, alive = false, stopped = [], files = {}, after = []} = {}) {
  return {
    files: {
      'lb:/etc/haproxy/haproxy.cfg': config,
      'dns:/etc/lab/keeper': keeper(asks), 'dns:/etc/lab/restart-keeper': restart, [`dns:${LIST}`]: '',
      ...Object.fromEntries([1, 2, 3].map(n => [`web${n}:/etc/nginx/nginx.conf`, shopPage(page, alive)])), ...files,
    },
    setup: [
      ...ready.map(n => [`web${n}`, `touch /srv/${page}`]),
      ...[1, 2, 3].map(n => [`web${n}`, stopped.includes(n) ? 'nginx -s stop' : 'nginx -s reload']),
      ['dns', `ip route add 10.0.2.0/24 via 10.0.1.1; ${dnsmasq}; ${RESTART}`],
    ],
    after,
  };
}
