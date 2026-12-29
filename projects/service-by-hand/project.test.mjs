// The way through the project: for each step the first hint, wrong answers with their hints, other ways, and the fix.
const route = ['web3', 'ip route replace default via 10.0.2.1'];
const three = text => text.replace('mod 2', 'mod 3').replace('10.0.2.12 . 80', '10.0.2.12 . 8080,\n      2 : 10.0.2.13 . 80');
const rule = line => `nft -f - <<'END'\ntable ip shop\ndelete table ip shop\ntable ip shop {\n  chain visitors {\n    type nat hook prerouting priority dstnat;\n    ${line}\n  }\n}\nEND\n`;
const HAPROXY = ['lb', 'haproxy -D -f /etc/haproxy/haproxy.cfg'];
export default {steps: [
  {
    first: /turned away at once/,
    wrong: [
      {file: three, hint: /wait three seconds[\s\S]*answers/},
      {file: text => text.replace('10.0.2.12 . 80', '10.0.2.12 . 8080'), commands: [route], hint: /only web\d and web\d answer/},
      {file: text => text.replace('mod 2', 'mod 3').replace('10.0.2.12 . 80', '10.0.2.12 . 8080'), hint: /no server in the map/},
      {file: text => three(text).replace('numgen inc', 'jhash ip saddr'), commands: [route], hint: /one address/},
    ],
    also: [{file: text => three(text).replace('10.0.2.11 . 80,\n      1 : 10.0.2.12 . 8080,\n      2 : 10.0.2.13 . 80', '10.0.2.13 . 80,\n      1 : 10.0.2.11 . 80,\n      2 : 10.0.2.12 . 8080'),
      commands: [['web3', 'ip route add 10.0.1.0/24 via 10.0.2.1']]},
      {file: text => three(text).replace('numgen inc', 'numgen random'), commands: [route]}],
    solve: {file: three, commands: [route]},
  },
  {
    first: /turned away[\s\S]*no server in the map/,
    wrong: [
      {file: text => text.replace('mod 3', 'mod $n'), hint: /error 503/},
      {file: text => text.replace('page=/alive', 'page=/ready'), hint: /no server in the map/},
    ],
    also: [{file: text => text.replace('mod 3', 'mod $n').replace('page=/alive', 'page=/')}],
    solve: {file: text => text.replace('mod 3', 'mod $n').replace('page=/alive', 'page=/ready')},
  },
  {
    first: /still counts/,
    wrong: [{file: text => text.replace('numgen inc', 'jhash ip saddr'), hint: /another server than before/}],
    also: [{file: text => text.replace('numgen inc mod $n', 'jhash ip saddr mod $n seed 0')}],
    solve: {file: text => text.replace('numgen inc mod $n', 'jhash ip saddr mod $n seed 42')},
  },
  {
    first: /whole office comes to/,
    wrong: [
      {commands: [HAPROXY], hint: /HAProxy never sees them/},
      {file: () => rule('ip daddr 10.0.9.1 tcp dport 80 dnat to 10.0.2.1:80'), hint: /nothing listens at port 80/},
    ],
    also: [
      {file: () => 'nft delete table ip shop 2>/dev/null || true\n', commands: [['lb', 'ip addr add 10.0.9.1/32 dev lo'], HAPROXY]},
      {file: () => rule('ip daddr 10.0.9.1 tcp dport 80 dnat to 10.0.1.1:80'), commands: [HAPROXY]},
    ],
    solve: {file: () => rule('ip daddr 10.0.9.1 tcp dport 80 dnat to 10.0.2.1:80'), commands: [HAPROXY]},
  },
]};
