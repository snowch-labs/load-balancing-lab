export default {
  guess: 'A',
  wrong: [
    {commands: [['web1', 'kill -HUP $(cat /run/dnsmasq.pid)']], hint: /still gives an old address/},
    {commands: [['lb', 'ipvsadm -d -u 10.0.1.1:53 -r 10.0.2.13']], hint: /still gives an old address/},
    {commands: [['web3', 'kill $(cat /run/dnsmasq.pid)']], hint: /web3 gives no address/},
  ],
  solve: {commands: [['web3', 'kill -HUP $(cat /run/dnsmasq.pid)']]},
  also: [{commands: [['web3', 'kill $(cat /run/dnsmasq.pid); sleep 1; dnsmasq --no-resolv --no-hosts --addn-hosts=/etc/lab/names --user=root --pid-file=/run/dnsmasq.pid']]}],
};
