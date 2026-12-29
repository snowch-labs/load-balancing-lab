const add = line => text => text.trimEnd() + '\n' + line + '\n';
export default {
  guess: 'B',
  wrong: [
    {file: add('  server web3 10.0.2.13:80 check'), hint: /limit 1/},
    {file: add('  server web3 10.0.2.13:80 maxconn 1'), hint: /would not notice/},
    {file: add('  server web3 10.0.2.13:80 maxconn 1 check backup'), hint: /marked backup/},
    {file: text => text.replace('web1 10.0.2.11', 'web3 10.0.2.13'), hint: /does not use web1/},
  ],
  solve: {file: add('  server web3 10.0.2.13:80 maxconn 1 check')},
  also: [{file: text => text.replace('  server web1', '  server spare 10.0.2.13:80 check maxconn 1\n  server web1')}],
};
