export default {
  guess: 'A',
  output: /OutPkts/,
  wrong: [
    {commands: [['lb', 'ipvsadm -d -t 10.0.2.100:80 -r 10.0.2.13']], hint: /web3 gets no visitors/},
    {commands: [['web3', 'ip addr add 10.0.2.100/32 dev eth0']], hint: /on eth0 now/},
    {commands: [['web3', 'ip addr add 10.0.2.100/24 dev lo']], hint: /another number after the slash/},
  ],
  solve: {commands: [['web3', 'ip addr add 10.0.2.100/32 dev lo']]},
  also: [{commands: [['web3', 'ip address add 10.0.2.100 dev lo']]}],
};
