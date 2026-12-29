// What the pages of this chapter share: visitors at a steady rate, and web servers that can only do so much.

// The usual visitors come one after another, so slow servers would get fewer of them. In these lessons they keep coming.
const STEADY = `#!/bin/bash
# steady EVERY [NTH PATH]: a new visitor every EVERY ms, whether those before have their page or not. Every NTH asks for PATH.
# One process does it all, because starting a program for each visitor would take most of a phone's time.
mkfifo /tmp/.steady; exec 9<>/tmp/.steady
declare -A since
now() { t=$((\${EPOCHREALTIME/./} / 1000)); }
show() { printf '\\035V %s %s %s\\037' "$1" "$2" $((t - $3)) > /dev/ttyS0; }
now; next=$t n=0
while :; do
  now
  if [ $t -ge $next ]; then
    path=/; [ -n "$2" ] && [ $((++n % $2)) = 0 ] && path=$3
    next=$((next + $1)); [ $next -lt $((t - 500)) ] && next=$t
    if exec {fd}<>/dev/tcp/10.0.1.1/80; then
      printf 'GET %s HTTP/1.1\\r\\nHost: shop.example\\r\\nConnection: close\\r\\n\\r\\n' $path >&$fd; since[$fd]=$t
    else show 000 - $t; fi 2>/dev/null
  fi
  for fd in "\${!since[@]}"; do
    read -t 0 -u $fd || continue
    now; code=000 who=-
    read -r -t 5 -u $fd line && { line=\${line#* }; code=\${line%% *}; }
    while read -r -t 5 -u $fd line; do [ "$line" = $'\\r' ] && break; done
    read -r -t 5 -u $fd line; [ "$code" = 200 ] && who=\${line##* }
    exec {fd}<&-; show $code $who \${since[$fd]}; unset "since[$fd]"
  done
  now; left=$((next - t)); if [ $left -gt 60 ]; then left=060; elif [ $left -lt 10 ]; then left=010; else left=0$left; fi
  read -r -t 0.\${left} -u 9
done
`;
export const steady = (every, nth = '', path = '') => ({
  files: {'visitor:/etc/lab/steady': {text: STEADY, mode: '755'}},
  start: ['visitor', `setsid /etc/lab/steady ${every} ${nth} ${path} </dev/null >/dev/null 2>&1 &`],
});

// nginx with a file for its page. perTen: how many requests it answers in ten seconds; the others wait in line (limit_req with
// a burst and no nodelay), and so do health checks. Without the file every request gets 500. extra: more lines for its server.
export const small = ({perTen = 0, extra = ''} = {}) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log crit;
events { worker_connections 128; }
http {
  access_log off;
${perTen ? `  limit_req_zone $server_port zone=all:1m rate=${perTen * 6}r/m;\n` : ''}  server {
    listen 80;
    root /srv;
${perTen ? '    limit_req zone=all burst=60;\n' : ''}${extra}    location / { try_files /index.html =500; }
  }
}
`;
export const servers = options => Object.fromEntries(['web1', 'web2', 'web3'].flatMap(name => [
  [`${name}:/srv/index.html`, `hello from ${name}\n`], [`${name}:/etc/nginx/nginx.conf`, small(options)]]));
export const reloadServers = ['web1', 'web2', 'web3'].map(name => [name, 'nginx -s reload']);
export const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18';

// Fifty-five visitors in ten seconds, and servers that answer twenty-five each: enough for three, too little for two.
export const EVERY = 182, PER_TEN = 25;
export const quickError = visitor => visitor.code === '503' && visitor.ms < 1000;
// Watches for some seconds whether these servers stay in use and most visitors get a page. Returns what went wrong, or null.
// A server may still be out from before the last reload, so it first waits until all of them are up.
export async function staysOpen({stat, visitors, pause}, names, seconds, backend = 'servers') {
  const down = async () => { const now = await stat(backend); return names.some(name => !now[name]?.startsWith('UP')); };
  for (let i = 0; i < 40 && await down(); i++) await pause(700);
  if (await down()) return {down: true};
  let over = false, fell = false;
  const seen = visitors(() => over, seconds * 1000 + 15000), from = performance.now();
  while (!fell && performance.now() - from < seconds * 1000) { await pause(1000); fell = await down(); }
  over = true;
  const list = await seen;
  return {down: fell, list, pages: list.filter(v => v.code === '200').length / Math.max(1, list.length)};
}
