const limit = n => text => text.replaceAll('maxconn 1 check', `maxconn ${n} check`);
export default {
  guess: 'A',
  output: /Requests per second/,
  wrong: [
    {file: limit(5), hint: /up to 5 requests at once/},
    {file: limit(3), hint: /can take more/},
    {file: text => text.replace('maxconn 1 check', 'maxconn 4 check'), hint: /not\. Give all three/},
    {file: text => text.replaceAll('maxconn 1 check', 'check'), hint: /no limit now/},
    {commands: [['lb', "ab -n 24 -c 5 http://10.0.2.11/ | grep -E 'Non-2xx|\\(mean\\)'"]], hint: /only one request at a time|still 1/},
  ],
  solve: {file: limit(4)},
  also: [{file: text => text.replaceAll(' maxconn 1 check', ' check').replace('balance roundrobin', 'balance roundrobin\n  default-server maxconn 4')}],
};
