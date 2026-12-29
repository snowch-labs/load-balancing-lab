const address = ['web3', 'ip addr add 10.0.2.100/32 dev lo'], add = ['lb2', 'ipvsadm -a -t 10.0.2.100:80 -r 10.0.2.13 -g'];
export default {
  wrong: [
    {commands: [add], hint: /those that lb passes on to web3/},
    {commands: [address], hint: /what does lb have that lb2 does not/},
  ],
  solve: {commands: [address, add]},
  answer: '-i',
};
