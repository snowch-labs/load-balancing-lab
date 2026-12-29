export default {
  guess: 'C',
  output: /through (lb2|inside)/,
  wrong: [
    {commands: [['lb', 'ipvsadm -d -t 10.0.1.100:80 -r 10.0.1.2']], hint: /no longer passes visitors on to lb2/},
    {commands: [['inside', 'haproxy -D -f /etc/lab/haproxy.cfg -p /run/haproxy.pid']], hint: /has to stay off/},
  ],
  solve: {commands: [['lb', 'ipvsadm -d -t 10.0.1.100:80 -r 10.0.1.3']]},
  also: [{commands: [['lb', 'ipvsadm -e -t 10.0.1.100:80 -r 10.0.1.3 -g -w 0']]}],
};
