const socket = words => `echo "${words}" | socat stdio /run/haproxy.sock`;
export default {
  guess: 'B',
  wrong: [
    {commands: [['lb', socket('set server servers/web1 weight 10%')]], hint: /web1 still/},
    {commands: [['lb', socket('set server servers/web3 weight 0%')]], hint: /web1 still/},
    {commands: [['web1', 'nginx -s stop']], hint: /should go on running/},
    {commands: [['lb', socket('set server servers/web1 weight 0%')], ['lb', socket('set server servers/web2 weight 0%')]], hint: /both get visitors/},
  ],
  solve: {commands: [['lb', socket('set server servers/web1 weight 0%')]]},
  also: [{commands: [['lb', socket('set server servers/web1 state drain')]]}, {commands: [['lb', socket('set server servers/web1 weight 0')]]}],
};
