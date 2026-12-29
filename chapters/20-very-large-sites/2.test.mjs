export default {
  guess: 'A',
  wrong: [
    {commands: [['lb', 'ipvsadm -E -t 10.0.2.100:80 -s rr']], hint: /connections broke.*Which way of choosing/s},
    {commands: [['lb2', 'ipvsadm -d -t 10.0.2.100:80 -r 10.0.2.13']], hint: /lb2 no longer has all three/},
  ],
  solve: {commands: [['lb2', 'ipvsadm -E -t 10.0.2.100:80 -s sh']]},
  also: [{commands: [['lb', 'ipvsadm -E -t 10.0.2.100:80 -s mh'], ['lb2', 'ipvsadm -E -t 10.0.2.100:80 -s mh']]}],
};
