const bind = text => text.replace('bnid', 'bind'), port = text => text.replace(':8000', ':80'), list = text => text + '\n  server web3 10.0.2.13:80';
export default {
  wrong: [
    {file: text => port(list(text)), says: /unknown keyword 'bnid'[^]*Not reloaded/, line: 15, hint: /./},
    {file: text => bind(list(text)), hint: /status 503/},
    {file: text => bind(port(text)), hint: /web3 does no work/},
  ],
  solve: {file: text => list(port(bind(text)))},
  answer: 'stats refresh',
};
