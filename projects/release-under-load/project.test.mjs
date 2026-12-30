// How node tests/lesson.mjs p2 goes through the project (docs/writing-a-project.md).
const limits = (a, b, c) => text => text.replace('10.0.2.11:80 check', `10.0.2.11:80 check maxconn ${a}`)
  .replace('10.0.2.12:80 check', `10.0.2.12:80 check maxconn ${b}`).replace('10.0.2.13:80 check', `10.0.2.13:80 check maxconn ${c}`);
const queue = text => text.replace('timeout queue 1s', 'timeout queue 10s');
const SOCKET = '| socat stdio /run/haproxy.sock';
const RELOAD = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
// The same with a weight of 0 in place of the drain.
const byWeight = name => [
  ['lb', `echo "set weight servers/${name} 0" ${SOCKET}`],
  ['lb', `i=0; until [ "$(echo "show stat" ${SOCKET} | grep ^servers,${name}, | cut -d, -f5)" = 0 ] || [ $i = 60 ]; do sleep 0.5; i=$((i + 1)); done`],
  [name, '/etc/lab/upgrade'],
  ['lb', `echo "set weight servers/${name} 1" ${SOCKET}`],
];
// One server at a time: drain it, wait until nobody is on it, upgrade it, and let visitors come again.
const release = name => [
  ['lb', `echo "set server servers/${name} state drain" ${SOCKET}`],
  ['lb', `i=0; until [ "$(echo "show stat" ${SOCKET} | grep ^servers,${name}, | cut -d, -f5)" = 0 ] || [ $i = 60 ]; do sleep 0.5; i=$((i + 1)); done`],
  [name, '/etc/lab/upgrade'],
  ['lb', `echo "set server servers/${name} state ready" ${SOCKET}`],
];
const cart = maxconn => text => text.replace('  default_backend servers', '  acl cart path_beg /cart\n  use_backend cart if cart\n  default_backend servers') +
  `\nbackend cart\n${[1, 2, 3].map(n => `  server web${n} 10.0.2.1${n}:80 check${maxconn ? ' maxconn 1' : ''}\n`).join('')}`;

export default {steps: [
  {first: /error 500/,
    wrong: [{file: limits(2, 2, 3), hint: /waited in the balancer/}, {file: text => queue(limits(1, 1, 1)(text)), hint: /gets only 1/}],
    also: [{file: text => queue(text).replace('balance roundrobin', 'balance roundrobin\n  default-server maxconn 2').replace('10.0.2.13:80 check', '10.0.2.13:80 check maxconn 3')},
      {file: text => limits(2, 2, 3)(text).replace('timeout queue 1s', 'timeout queue 3s')}],
    solve: {file: text => queue(limits(2, 2, 3)(text))}},
  {first: /error 500/,
    wrong: [{file: text => text.replace(/maxconn 2$/gm, 'maxconn 2 weight 2'), hint: /error 500/},
      {file: text => text.replace('balance roundrobin', 'balance roundrobin\n  option httpchk GET /'), hint: /one in five/}],
    also: [{file: text => text.replace('balance roundrobin', 'balance roundrobin\n  option httpchk GET /').replace(/maxconn 2$/gm, 'maxconn 2 weight 40').replace('maxconn 3', 'maxconn 3 weight 20')}],
    solve: {file: text => text.replace('balance roundrobin', 'balance roundrobin\n  option httpchk GET /').replace(/maxconn 2$/gm, 'maxconn 2 weight 2')}},
  {first: /version 2/,
    wrong: [{commands: [['web1', '/etc/lab/upgrade']], hint: /this step began/i},
      {commands: [...release('web1'), ...release('web2')], hint: /each should get a third/},
      {file: text => text.replace('balance roundrobin', 'balance roundrobin\n  option redispatch'), commands: [['web1', '/etc/lab/upgrade']], hint: /lost the sale page in the middle/}],
    also: [{file: text => text.replaceAll(' weight 2', ''), commands: [...byWeight('web1'), ...byWeight('web2')]}],
    solve: {file: text => text.replaceAll(' weight 2', ''), commands: [...release('web1'), ...release('web2')]}},
  {first: /Both/,
    wrong: [{commands: [['lb2', 'nft flush ruleset']], hint: /buyers got the sale page from lb2/}, {commands: [['lb2', RELOAD]], hint: /Both/}],
    also: [{file: text => text.replace('timeout queue 10s', 'timeout queue 3s'),
      commands: [['lb2', "sed -i 's/timeout queue 10s/timeout queue 3s/' /etc/haproxy/haproxy.cfg"], ['lb2', "sed -i '/vrrp drop/d' /etc/lab/firewall.conf && nft -f /etc/lab/firewall.conf"], ['lb2', RELOAD]]},
      {commands: [['lb2', 'nft flush ruleset'], ['lb2', 'kill $(cat /run/haproxy.pid); sleep 1; haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid']]}],
    solve: {commands: [['lb2', 'nft flush ruleset'], ['lb2', RELOAD]]}},
  {first: /wait in the queue/,
    wrong: [{file: text => text.replace('  default_backend servers', '  http-request deny if { path_beg /cart }\n  default_backend servers'), hint: /cart still got/},
      {file: text => text.replace('timeout server 5s', 'timeout server 3s'), hint: /wait in the queue|home pages took/}],
    also: [{file: cart(false)}],
    solve: {file: cart(true)}},
]};
