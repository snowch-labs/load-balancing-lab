// Visitors who come at a set pace, also while those before them still wait: guest/bin/visitors sends one after another, so
// there a slow shop would get fewer visitors. The time of each visitor is counted from the start, so a slow device keeps the pace.
// They begin after two seconds, when the servers have settled.
export const crowd = `#!/bin/bash
# crowd GAP: a new visitor every GAP milliseconds, also when those before are still waiting.
# Without the trap, a visitor who writes to a connection that was just cut would be lost, and not counted as an error.
trap '' PIPE
visit() {
  local code=000 who=- a=\${EPOCHREALTIME/./} b line
  if exec 3<>/dev/tcp/10.0.1.1/80; then
    printf 'GET / HTTP/1.1\\r\\nHost: shop.example\\r\\nConnection: close\\r\\n\\r\\n' >&3
    read -r -t 20 line <&3; line=\${line#* }; code=\${line%% *}
    while read -r -t 20 line <&3; do [ "$line" = $'\\r' ] && break; done
    read -r -t 20 line <&3; [ "$code" = 200 ] && who=\${line##* }
    while read -r -t 20 line <&3; do :; done
  fi 2>/dev/null
  b=\${EPOCHREALTIME/./}
  printf '\\035V %s %s %s\\037' "\${code:-000}" "\${who:--}" $(((b - a) / 1000)) > /dev/ttyS0
}
sleep 2
mkfifo /tmp/.crowd.$$; exec 9<>/tmp/.crowd.$$
next=\${EPOCHREALTIME/./}
while :; do
  visit 9<&- &
  next=$((next + $1 * 1000)); wait=$((next - \${EPOCHREALTIME/./}))
  [ $wait -gt 0 ] && read -r -t $(printf '%d.%06d' $((wait / 1000000)) $((wait % 1000000))) -u 9
done
`;
