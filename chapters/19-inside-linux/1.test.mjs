export default {
  guess: 'A',
  output: /10\.0\.1\.10 - - /,
  wrong: [
    {commands: [['lb', 'ipvsadm -d -t 10.0.1.1:80 -r 10.0.2.13:80']], hint: /no longer in the list/},
    {commands: [['web3', 'ip route del default']], hint: /begins with default/},
  ],
  solve: {commands: [['web3', 'ip route replace default via 10.0.2.1']]},
  also: [{commands: [['web3', 'ip route add 10.0.1.0/24 via 10.0.2.1']]}],
};
