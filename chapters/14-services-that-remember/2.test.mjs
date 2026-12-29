export default {
  guess: 'A',
  output: /(tea in the basket on (web\d)\n)(tea in the basket on \2\n?){5}/,
  wrong: [
    {file: text => text.replace('roundrobin', 'source').replace('balance source', 'balance roundrobin').replace(/\n  cookie SRV insert/, ''), hint: /lose their basket now/},
    {file: text => text.replace('SRV', 'SERVER'), hint: /Everybody still goes to web1/},
    {file: text => text.replace('balance source', 'balance roundrobin').replace(/\n.*web2.*/, ''), hint: /no visitor went to web2/},
  ],
  solve: {file: text => text.replace('balance source', 'balance roundrobin')},
  also: [{file: text => text.replace('balance source', 'balance leastconn')}],
};
