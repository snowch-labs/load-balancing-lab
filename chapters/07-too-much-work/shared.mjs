// What the pages of this chapter share: a sale page that a server can make only one at a time, and the scripts of the visitors.
// The scripts report each visitor to the page as guest/bin/visitors does: V, status, name, milliseconds.
import { web } from '../../configs.mjs';

const WEBS = ['web1', 'web2', 'web3'];
// The sale page takes two seconds. It consists of two pieces, and nginx fetches one after the other from itself; each takes a second,
// because its last bytes are over the limit of the first (limit_rate). A second visitor meanwhile gets error 500. The other pages are
// quick. X-Server names the server, for curl. (One piece of two seconds would not do: limit_rate counts whole seconds of the clock,
// so on a slow machine it is now and then ready after one.)
const nginx = web({
  http: `  limit_conn_zone $hostname zone=busy:32k;
  server { listen 127.0.0.1:9000; root /srv; limit_rate 1000; }
`,
  extra: `    add_header X-Server $hostname always;
    location = /sale { root /srv; limit_conn busy 1; limit_conn_status 500; ssi on; ssi_types *; }
    location = /piece { proxy_pass http://127.0.0.1:9000; }
`});
const PIECE = '<!--# include virtual="/piece" wait="yes" -->';
export const sale = {
  files: {...Object.fromEntries(WEBS.map(name => [`${name}:/etc/nginx/nginx.conf`, nginx])), ...Object.fromEntries(WEBS.map(name => [`${name}:/srv/sale`, `hello from ${name}\n${PIECE}${PIECE}`]))},
  setup: WEBS.map(name => [name, "head -c 1500 /dev/zero | tr '\\0' . > /srv/piece; nginx -s reload"]),
};

const script = text => ({text, mode: '755'});
// Reads lines "V status name seconds", reports each one, and counts pages and errors.
const REPORT = `$1 == "V" {ms = int($4 * 1000); printf "\\035V %s %s %d\\037", $2, $3, ms > "/dev/ttyS0"; fflush(); n++; if ($2 == 200) p++; else e = $2; if (ms > m) m = ms}`;

// crowd NUMBER [GAP]: that many visitors at once for the sale page. With GAP again and again, GAP seconds after the last answer.
// One crowd at a time, so that a check and the crowds that keep coming do not mix.
export const crowd = {'visitor:/etc/lab/crowd': script(`#!/bin/sh
trap 'rmdir /tmp/crowd.lock 2>/dev/null; exit' INT TERM
while :; do
  until mkdir /tmp/crowd.lock 2>/dev/null; do sleep 0.2; done
  curl -sZ --parallel-immediate --parallel-max 50 -o /dev/null -m 20 -w '%{stderr}\\nV %{http_code} %header{x-server}- %{time_total}\\n' "http://shop.example/sale?[1-$1]" 2>&1 |
  awk '{sub(/-$/, "", $3); if ($3 == "") $3 = "error"} ${REPORT}
    END {printf "%d visitors at once: %d pages, %d errors. The last answer came after %.1f s.\\n", n, p, n - p, m / 1000}'
  rmdir /tmp/crowd.lock
  [ "$2" ] || exit 0
  sleep $2
done
`)};

// asks NAME ADDRESS AT_ONCE GAP [ROUNDS]: a visitor who asks AT_ONCE times, one request after another, then waits GAP seconds.
const asks = `#!/bin/sh
i=0
while [ $i != "\${5:-forever}" ]; do i=$((i + 1))
  curl -s -o /dev/null --interface $2 -m 8 -w "V %{http_code} $1 %{time_total}\\n" "http://shop.example/?[1-$3]"
  sleep $4
done | awk '${REPORT}
  END {printf "%s: %d requests, %d pages, %d errors%s\\n", "'$1'", n, p, n - p, e ? " (" e ")" : ""}'
`;
export const asking = {
  'visitor:/etc/lab/asks': script(asks),
  'visitor:/etc/lab/robot': script('#!/bin/sh\n# robot NUMBER: four requests a second from 10.0.1.66, NUMBER in all\nexec /etc/lab/asks robot 10.0.1.66 4 1 $((${1:-20} / 4))\n'),
};

// slow NUMBER: that many visitors begin a request at once, and never end it. slow NUMBER GAP: also a new one every GAP seconds.
// Each one sends a letter a second, so the connection is never quiet.
export const slow = {'visitor:/etc/lab/slow': script(`#!/bin/bash
[ "$1" = - ] || { setsid /etc/lab/slow - "$@" </dev/null >/dev/null 2>&1 & sleep 1; echo "$1 visitors have begun a request. They send one letter a second, and never finish."; exit; }
trap '' PIPE
mkfifo /tmp/.slow.$$; exec 9<>/tmp/.slow.$$
all=()
begin() { exec {fd}<>/dev/tcp/10.0.1.1/80 && printf 'GET / HTTP/1.1\\r\\nHost: shop.example\\r\\nX-Slow: ' >&$fd && all+=($fd); }
for ((i = 0; i < $2; i++)); do begin; done
while read -r -t \${3:-1} -u 9; [ $? -gt 128 ]; do
  kept=(); for fd in \${all[@]}; do if printf a >&$fd; then kept+=($fd); else exec {fd}>&-; fi; done
  all=(\${kept[@]})
  [ -z "$3" ] || begin
done
`)};

// Visitors who come one after another, and give up after eight seconds without an answer. The name is the server that answered.
export const patient = {'visitor:/etc/lab/visits': script(`#!/bin/sh
while :; do
  curl -s -o /dev/null -m 8 -w 'V %{http_code} %header{x-server}- %{time_total}\\n' http://shop.example/
  sleep 0.4
done | awk '{sub(/-$/, "", $3); if ($3 == "") $3 = "-"} ${REPORT}'
`)};
export const background = command => ['visitor', `setsid ${command} </dev/null >/dev/null 2>&1 &`];
export const seconds = ms => (ms / 1000).toFixed(1);

// The task's three kinds of visitors, one report for each. The slow one runs beside the others. `now` leaves out the wait that gives
// the balancer's ten-second count time to forget the visitors of an earlier run.
export const saleDay = {...crowd, ...asking, 'visitor:/etc/lab/sale-day': script(`#!/bin/bash
trap '' PIPE
if [ "$1" != now ] && [ -e /tmp/last ]; then w=$(($(</tmp/last) + 11 - \${EPOCHSECONDS})); [ $w -gt 0 ] && { echo "Waiting $w seconds, so that the last visitors are forgotten."; sleep $w; }; fi
slow() {
  local a=\${EPOCHREALTIME/./} line i
  exec 3<>/dev/tcp/10.0.1.1/80 || { echo "slow visitor: could not connect"; return; }
  printf 'GET / HTTP/1.1\\r\\nHost: shop.example\\r\\nX-Slow: ' >&3
  for ((i = 0; i < 8; i++)); do
    read -r -t 1 line <&3; [ $? -gt 128 ] || { a=$(((\${EPOCHREALTIME/./} - a) / 100000)); echo "slow visitor: sent away after $((a / 10)).$((a % 10)) s"; return; }
    printf a >&3
  done
  echo "slow visitor: still there after 8 s"
}
slow 2>/dev/null > /tmp/slow.txt &
/etc/lab/asks robot 10.0.1.66 40 0 1
echo "buyers: $(/etc/lab/crowd 9)"
wait
cat /tmp/slow.txt
echo $EPOCHSECONDS > /tmp/last
`)};
