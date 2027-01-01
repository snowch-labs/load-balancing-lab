const add = lines => text => text.replace('bind :6380\n', 'bind :6380\n' + lines.map(line => `  ${line}\n`).join(''));
const send = String.raw`tcp-check send info\ replication\r\n`;
const role = 'redis-cli info replication | grep role';
export default {
  guess: 'A',
  output: /OK[\s\S]*READONLY|READONLY[\s\S]*OK/,
  // Step 3: web1, the primary, says role:master, and web2, a copy, role:slave.
  taps: [{on: 'web1', tap: role, shows: /^role:master\s*$/m}, {on: 'web2', tap: role, shows: /^role:slave\s*$/m}],
  wrong: [
    {file: add(['option tcp-check', send, 'tcp-check expect string role:master']), hint: /all reads go to the primary/},
    {file: add(['option tcp-check', send, 'tcp-check expect string role:copy']), hint: /No server passes/},
    {file: text => text.replace(/(listen read[\s\S]*?)  server web1.*\n/, '$1'), hint: /no longer in both lists/},
  ],
  solve: {file: add(['option tcp-check', send, 'tcp-check expect string role:slave'])},
  also: [{file: add(['option tcp-check', send, 'tcp-check expect rstring role:sl.ve'])}],
};
