export default {
  guess: 'B',
  output: /mode \{ tcp\|http \}[\s\S]*This is the default mode/,
  wrong: [
    {commands: [['visitor', 'curl http://10.0.1.1/stats']], hint: /Search the manual on lb/},
    {commands: [['lb', 'curl http://10.0.1.1/haproxy?stats']], hint: /lb asked itself/},
  ],
  solve: {commands: [['lb', 'grep -A 30 "^stats uri" /srv/haproxy-manual.txt'], ['visitor', 'curl http://10.0.1.1/haproxy?stats']]},
  also: [{commands: [['visitor', 'curl -v "http://shop.example/haproxy?stats"']]}, {commands: [['visitor', "curl -s 'http://10.0.1.1/haproxy?stats;csv'"]]}],
};
