const add = lines => text => text.replace('bind :6380\n', 'bind :6380\n' + lines.map(line => `  ${line}\n`).join(''));
const send = String.raw`tcp-check send info\ replication\r\n`;
export default {
  guess: 'A',
  output: /OK[\s\S]*READONLY|READONLY[\s\S]*OK/,
  wrong: [
    {file: add(['option tcp-check', send, 'tcp-check expect string role:master']), hint: /all reads go to the primary/},
    {file: add(['option tcp-check', send, 'tcp-check expect string role:copy']), hint: /No server passes/},
    {file: text => text.replace(/(listen read[\s\S]*?)  server web1.*\n/, '$1'), hint: /no longer in both lists/},
  ],
  solve: {file: add(['option tcp-check', send, 'tcp-check expect string role:slave'])},
  also: [{file: add(['option tcp-check', send, 'tcp-check expect rstring role:sl.ve'])}],
};
