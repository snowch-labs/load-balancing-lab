const without = text => text.replace(/\n.*10\.0\.2\.12.*/, '').replace('2 : 10.0.2.13', '1 : 10.0.2.13').replace('mod 3', 'mod 2');
const route = ['web1', 'ip route replace default via 10.0.2.1'];
export default {
  wrong: [
    {file: without, hint: /Nobody is turned away at once/},
    {commands: [route], hint: /still names a server that is off/},
    {file: text => text.replace(/\n.*10\.0\.2\.12.*/, ''), commands: [route], hint: /waits a second longer/},
    {file: text => text.replace(/10\.0\.2\.1[12]/g, '10.0.2.13'), hint: /only from web3/},
    {commands: [route, ['web2', 'nginx']], hint: /should stay off/},
  ],
  solve: {file: without, commands: [route]},
  also: [{file: text => text.replace('10.0.2.12', '10.0.2.13'), commands: [route]}],
  answer: 'jhash',
};
