const turn = text => text.replace('balance source', 'balance roundrobin'), line = text => text.replace(/(\n  balance \w+\n)/, '$1  cookie SRV insert\n');
const value = text => text.replace(/(web3.*cookie) b/, '$1 c');
export default {
  wrong: [
    {file: turn, hint: /adds the cookie/},
    {file: text => line(turn(text)), hint: /What does the cookie of a visitor on web3 say|Compare the values/},
    {file: text => value(line(text)), hint: /Everybody goes to web1/},
    {file: text => line(turn(text)).replace(/\n.*web3.*/, ''), hint: /no visitor went to web3/},
  ],
  solve: {file: text => value(line(turn(text)))},
  also: [{file: text => value(line(text.replace('balance source', 'balance leastconn')))}],
  answer: 'maxidle 30m',
};
