const say = text => ['lb', `echo "${text}" | socat stdio /run/haproxy.sock`];
const COUNT = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,5 | grep web';
export default {
  guess: 'A',
  output: /web1,3\n.*web2,3\n.*web3,0/,
  // Step 3: once the connections on web1 end, web3 gets one of the new ones.
  taps: [
    {on: 'lb', tap: say('shutdown sessions server redis/web1')[1]},
    {wait: 4000},
    {on: 'lb', tap: COUNT, shows: /redis,web3,[1-9]/},
  ],
  wrong: [
    {commands: [say('shutdown sessions server redis/web1')], hint: /web1 and web3 still have no connection/},
    {commands: [say('disable server redis/web2')], hint: /does not use web2/},
  ],
  solve: {commands: [say('shutdown sessions server redis/web2')]},
  also: [{commands: [['visitor', 'pkill redis-cli']]}],
};
