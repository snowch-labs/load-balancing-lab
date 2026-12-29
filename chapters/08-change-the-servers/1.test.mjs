// Waits in the guest until web3 is empty, as a learner does by looking.
const socket = words => `echo "${words}" | socat stdio /run/haproxy.sock`;
const empty = 'until echo "show stat" | socat stdio /run/haproxy.sock | grep ,web3, | cut -d, -f5 | grep -qx 0; do sleep 0.5; done';
export default {
  guess: 'A',
  wrong: [
    {commands: [['web3', 'nginx -s stop']], hint: /cut off|still got new visitors/},
    {commands: [['lb', socket('set server servers/web3 state drain')]], hint: /still loading a file|empty now/},
    {commands: [['lb', socket('set server servers/web2 state drain')]], hint: /still gets new visitors/},
    {commands: [['lb', 'sleep 2; ' + socket('set server servers/web3 state drain')], ['web3', 'nginx -s stop']], hint: /cut off/},
    {commands: [['web3', 'sleep 8; nginx -s quit; sleep 12']], hint: /still got new visitors/},
  ],
  solve: {commands: [['lb', socket('set server servers/web3 state drain')], ['lb', empty], ['web3', 'nginx -s stop']]},
  also: [{commands: [['lb', socket('set server servers/web3 state maint')], ['lb', empty], ['web3', 'nginx -s quit']]},
    {commands: [['lb', socket('set server servers/web3 state drain')], ['web3', 'nginx -s quit; while pgrep nginx; do sleep 0.5; done']]}],
};
