export default {
  guess: 'A',
  output: /Connection refused/,
  wrong: [
    {file: text => text.replace('-A -t', '-A -u'), says: /Service not defined/, hint: /no name server is/},
    {file: text => text.replace(/-t/g, '-u').replace(/.*2\.13.*\n?/, ''), hint: /not all three/},
    {file: text => text.replace(/-t/g, '-u').replace(/ -m/g, ''), hint: /do not come back/},
  ],
  solve: {file: text => text.replace(/-t/g, '-u')},
  also: [{commands: [['lb', 'ipvsadm -A -u 10.0.1.1:53 -s rr; for i in 1 2 3; do ipvsadm -a -u 10.0.1.1:53 -r 10.0.2.1$i -m; done']]}],
};
