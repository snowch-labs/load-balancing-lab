const add = line => ({file: text => text.trimEnd() + '\n' + line + '\n'});
export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace('queue 1s', 'queue 9s'), hint: /queue does not make it faster/},
    {...add('  server web1 10.0.2.11:80 check maxconn 1'), hint: /web1 stands in north/},
    {...add('  server web3 10.0.2.13:80 check'), hint: /with the number 1/},
  ],
  solve: add('  server web3 10.0.2.13:80 check maxconn 1'),
  also: [add('  server new 10.0.2.13:80 maxconn 1')],
};
