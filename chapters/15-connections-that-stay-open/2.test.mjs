const say = text => ['lb', `echo "${text}" | socat stdio /run/haproxy.sock`];
export default {
  guess: 'A',
  output: /web1,3\n.*web2,3\n.*web3,0/,
  wrong: [
    {commands: [say('shutdown sessions server redis/web1')], hint: /web1 and web3 still have no connection/},
    {commands: [say('disable server redis/web2')], hint: /does not use web2/},
  ],
  solve: {commands: [say('shutdown sessions server redis/web2')]},
  also: [{commands: [['visitor', 'pkill redis-cli']]}],
};
