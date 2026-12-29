const MEND = ['web2', 'echo "10.0.1.21 chat.example" > /etc/lab/names; kill -HUP $(cat /run/dnsmasq.pid)'], udp = text => text.replace('protocol TCP', 'protocol UDP');
export default {
  wrong: [
    {file: udp, hint: /not all of them get the new address/},
    {commands: [MEND], hint: /first word of the service/},
    {file: udp, commands: [['web2', 'echo "10.0.1.21 chat.example" > /etc/lab/names']], hint: /does not give the new address/},
  ],
  solve: {file: udp, commands: [MEND]},
  also: [{commands: [MEND], file: text => text.replace('  protocol TCP\n', '  protocol  UDP\n')}],
  answer: 'require_reply',
};
