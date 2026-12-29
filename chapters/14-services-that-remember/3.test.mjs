export default {
  guess: 'A',
  output: /tea bread in the basket on web[23]/,
  wrong: [
    {commands: [['web1', 'echo baskets=files > /etc/lab/shop.conf']], hint: /lose their basket/},
    {commands: [['web1', 'echo baskets=files > /etc/lab/shop.conf'], ['web2', 'echo baskets=files > /etc/lab/shop.conf']], hint: /same setting now/},
    {commands: [['web3', 'pkill socat; sleep 8']], hint: /does not use web3/},
  ],
  solve: {commands: [['web3', 'echo baskets=10.0.2.50 > /etc/lab/shop.conf']]},
  also: [{commands: [['web3', 'sed -i s/files/10.0.2.50/ /etc/lab/shop.conf']]}],
};
