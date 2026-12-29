// What several pages of this chapter use.
import { web } from '../../configs.mjs';

// A command for HAProxy's socket.
export const tell = words => `echo "${words}" | socat stdio /run/haproxy.sock`;
// One line for each server: its name, how many visitors are on it now, and its state.
export const SERVERS_NOW = 'echo "show stat" | socat stdio /run/haproxy.sock | grep ,web | cut -d, -f2,5,18';

// A visitor who loads a large file from one server, in bash like guest/bin/visitors, so that no program has to start. nginx
// sends 20 kB each second. `film web2 once` stops after one file; without `once` the next begins when one has ended. If the
// server is not to be had in 8 tries, any server will do. With `once` it tries for much longer: a slow machine may need some seconds
// before the server gets visitors. The page hears of each visitor when the file has ended: code 200
// for a whole file, and 000 with the server's name for one that was cut off (a visitor who got no answer at all has no name).
// /tmp/film.log on visitor says the same, with the word `cut`.
const FILM = `#!/bin/bash
trap '' PIPE      # a connection that is cut must not end this script
while :; do
  last=8; [ "$2" ] && last=60
  for ((try = 1; try <= last; try++)); do
    [ $try -gt 8 ] && sleep 0.2
    from=\${EPOCHREALTIME/./} who=- size=0 code=000
    exec 3<>/dev/tcp/10.0.1.1/80 || { sleep 0.3; continue; }
    printf 'GET /film HTTP/1.1\\r\\nHost: shop.example\\r\\nConnection: close\\r\\n\\r\\n' >&3
    read -r -t 20 line <&3; line=\${line#* }; code=\${line%% *}
    while read -r -t 20 line <&3; do
      line=\${line%$'\\r'}
      [ "$line" ] || break
      case \${line,,} in x-server:*) who=\${line#* };; content-length:*) size=\${line#* };; esac
    done
    [ "$who" = "$1" ] && break
    [ $try = $last ] || exec 3<&- 3>&-
  done 2>/dev/null
  if [ "$code" = 200 ]; then
    got=$(cat <&3 | wc -c)
    [ "$got" = "$size" ] || code=cut
    ms=$(((\${EPOCHREALTIME/./} - from) / 1000))
    echo "$code $who $ms $got" >> /tmp/film.log
    printf '\\035V %s %s %s\\037' "\${code/cut/000}" "$who" "$ms" > /dev/ttyS0
  fi
  exec 3<&- 3>&-
  [ "$2" ] && exit
  sleep 0.2
done 2>/dev/null
`;
// The files and commands that the large file needs. seconds: about how long one file takes. start: the words after \`film\`.
export function film(seconds, start) {
  const servers = ['web1', 'web2', 'web3'];
  const conf = web({extra: '    add_header X-Server $hostname;\n    location = /film { root /srv; limit_rate 20k; }\n'});
  return {
    files: {'visitor:/etc/lab/film': {text: FILM, mode: '755'}, ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, conf]))},
    setup: servers.map(name => [name, `head -c ${seconds * 20480} /dev/zero | tr '\\0' x > /srv/film; nginx -s reload`]),
    after: [['visitor', `setsid /etc/lab/film ${start} </dev/null >/dev/null 2>&1 &`]],
  };
}
// The visitor with the large file, in a list of visitors.
export const cutOff = visitor => visitor.code === '000' && visitor.server.startsWith('web');
export const large = visitor => cutOff(visitor) || (visitor.code === '200' && visitor.ms > 5000);
