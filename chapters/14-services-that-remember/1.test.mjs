export default {
  guess: 'A',
  output: /milk in the basket on web\d\ntea in the basket on web\d/,
  wrong: [
    {file: text => text.replace(/\n.*web3.*/, ''), hint: /no visitor went to web3/},
    {file: text => text.replace('web3:80', 'web3:80 cookie b'), hint: /still lose their basket/},
    {file: text => text.replace('roundrobin', 'source'), hint: /all these visitors went to/},
  ],
  solve: {file: text => text.replace('web3:80', 'web3:80 cookie c')},
  also: [{file: text => text.replace(/cookie [ab]\b/g, '').replace(/server (web\d)(.*)/g, 'server $1$2 cookie $1')}],
};
