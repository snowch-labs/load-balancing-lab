export default {
  guess: 'A',
  output: /hello from web1\s+hello from web2\s+hello from web1\s+hello from web2/,
  wrong: [
    {file: text => text + '\n  server web3 10.0.2.14:80', hint: /Compare the addresses/},
    {file: text => text.replace('web2 10.0.2.12', 'web3 10.0.2.13'), hint: /another server gets none/},
    {file: text => text + '\n  web3 10.0.2.13:80', says: /Not reloaded/, line: 21},
  ],
  solve: {file: text => text + '\n  server web3 10.0.2.13:80'},
  // Without a port HAProxy uses the port that the visitor came to, so that works too.
  also: [{file: text => text + '\n  server web3 10.0.2.13'}, {file: text => text.replace('  server web1', '  server new 10.0.2.13:80\n  server web1')}],
};
