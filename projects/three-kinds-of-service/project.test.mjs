// How tests/lesson.mjs goes through the project (docs/writing-a-project.md). In step 1 the reload of the file fails until the
// certificate and key are one file, so the terminal makes that file and reloads.
const RELOAD = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
const pem = ['lb', `cd /etc/lab; cat shop.crt shop.key > shop.pem; ${RELOAD}`];
const front = (line, crt = 'shop.pem') => t => t.replace('bind :80', `bind :443 ssl crt /etc/lab/${crt}\n  ${line}`);
const listen = (lines, end = 'check') => t => `${t}
listen baskets
  bind :6379
${lines.map(line => `  ${line}\n`).join('')}  server web1 10.0.2.11:6379 ${end}
  server web2 10.0.2.12:6379 ${end}
  server web3 10.0.2.13:6379 ${end}
`;
const ROLE = ['option tcp-check', 'tcp-check send info\\ replication\\r\\n', 'tcp-check expect string role:master'];

export default {steps: [
  {first: /nobody answers/,
    wrong: [{file: front('http-request set-header X-Real-IP %[src]', 'shop.crt'), says: /Not reloaded|Reloaded\./, hint: /private key/},
      {file: front('http-request add-header X-Real-IP %[src]'), says: /Not reloaded|Reloaded\./, commands: [pem], hint: /believed/}],
    also: [{file: front('http-request del-header X-Real-IP\n  http-request add-header X-Real-IP %[src]'), says: /Not reloaded|Reloaded\./, commands: [pem]}],
    solve: {file: front('http-request set-header X-Real-IP %[src]'), says: /Not reloaded|Reloaded\./, commands: [pem]}},
  {first: /lose their basket/,
    wrong: [{file: t => t.replace('balance roundrobin', 'balance source'), hint: /every visitor went to/}],
    solve: {file: t => t.replace('  balance roundrobin\n', '  balance roundrobin\n  cookie SRV insert\n').replace(/(10\.0\.2\.1(\d):80 check)/g, '$1 cookie s$2')}},
  {first: /nothing answers there/,
    wrong: [{file: listen([]), hint: /speaks HTTP|not as Redis/}, {file: listen(['mode tcp']), hint: /role/}],
    solve: {file: listen(['mode tcp', ...ROLE])}},
  {first: /after a few seconds/,
    wrong: [{file: t => t.replace('  mode tcp\n', '  mode tcp\n  timeout client 1h\n'), hint: /server/}],
    solve: {file: t => t.replace('  mode tcp\n', '  mode tcp\n  timeout client 10m\n  timeout server 10m\n')}},
  {first: /went on asking/,
    wrong: [{file: t => t.replace(/:6379 check/g, ':6379 check on-marked-down shutdown-sessions'), hint: /take no orders/}],
    solve: {file: t => t.replace('  mode tcp\n', '  mode tcp\n  default-server on-marked-down shutdown-sessions\n'), commands: [['inside', 'pkill redis-cli']]}},
]};
