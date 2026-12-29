const address = ['web3', 'ip addr add 10.0.2.100/32 dev lo'], add = ['lb2', 'ipvsadm -a -t 10.0.2.100:80 -r 10.0.2.13 -g'];
export default {
  wrong: [
    {commands: [add], hint: /those that lb passes on to web3/},
    {commands: [address], hint: /what does lb have that lb2 does not/},
  ],
  solve: {commands: [address, add]},
  // First the mistake with eth0, until inside has learnt web3's hardware address, and then the fix.
  also: [{commands: [['web3', 'ip addr add 10.0.2.100/32 dev eth0'], ['inside', 'ip neigh flush all'], ['inside', 'sleep 3'], ['web3', 'ip addr del 10.0.2.100/32 dev eth0'], address, add]}],
  answer: '-i',
};
