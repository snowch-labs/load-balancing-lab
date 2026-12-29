export default {
  guess: 'A',
  output: /OutPkts/,
  wrong: [
    {commands: [['lb', 'ipvsadm -d -t 10.0.2.100:80 -r 10.0.2.13']], hint: /web3 gets no visitors/},
    {commands: [['web3', 'ip addr add 10.0.2.100/32 dev eth0']], hint: /on eth0 now/},
    {commands: [['web3', 'ip addr add 10.0.2.100/24 dev lo']], hint: /another number after the slash/},
  ],
  solve: {commands: [['web3', 'ip addr add 10.0.2.100/32 dev lo']]},
  // The second way: first the mistake with eth0, until inside has learnt web3's hardware address, and then the fix.
  also: [{commands: [['web3', 'ip address add 10.0.2.100 dev lo']]},
    {commands: [['web3', 'ip addr add 10.0.2.100/32 dev eth0'], ['inside', 'ip neigh flush all'], ['inside', 'sleep 3'], ['web3', 'ip addr del 10.0.2.100/32 dev eth0'], ['web3', 'ip addr add 10.0.2.100/32 dev lo']]}],
};
