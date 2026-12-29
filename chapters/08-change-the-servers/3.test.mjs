const LAST = 'haproxy -D -f $cfg -p $pid', KILL = 'kill $(cat $pid)\n';
export default {
  guess: 'A',
  output: /\d+ haproxy\s+\d+ haproxy/,
  wrong: [
    // The example's command in place of the last line: the line before it still stops the old one.
    {file: text => text.replace(LAST, 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)'), hint: /cut off/},
    {file: text => text.replace(KILL, '').replace(LAST, LAST + ' -st $(cat $pid)'), hint: /cut off/},
    {file: text => text.replace(KILL, 'kill -USR1 $(cat $pid)\n'), hint: /nobody answered/},
    {file: text => text.replace(KILL, '').replace(LAST, 'true'), hint: /still the old one/},
    {file: text => text.replace(KILL, ''), hint: /never told to finish/},
  ],
  solve: {file: text => text.replace(KILL, '').replace(LAST, LAST + ' -sf $(cat $pid)')},
  also: [{file: text => text.replace(KILL, 'old=$(cat $pid)\n').replace(LAST, LAST + '\nkill -USR1 $old')}],
};
