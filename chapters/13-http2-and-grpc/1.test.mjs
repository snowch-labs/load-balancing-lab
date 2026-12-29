export default {
  guess: 'A',
  output: /request 6, connection/,
  wrong: [
    {file: text => text.replace('balance roundrobin', 'balance leastconn'), hint: /still went to web/},
    {file: text => text.replace('mode tcp', 'mode http').replace('alpn h2,http/1.1', 'alpn http/1.1'), hint: /used HTTP\/1\.1/},
    {file: text => text.replace('mode tcp', 'mode http').replace(/\n.*web2.*/, ''), hint: /not between all three/},
  ],
  solve: {file: text => text.replace('mode tcp', 'mode http')},
  also: [{file: text => text.replace('  mode tcp\n', '').replace(/^(frontend|backend) (\w+)$/gm, '$1 $2\n  mode http')}],
};
