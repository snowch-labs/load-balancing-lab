export default {
  guess: 'A',
  output: /In stock: 12 hats/,
  // Step 3: on web1, one line ends in :80 and one in :8080, in the whole output and in the one column.
  taps: [
    {on: 'web1', tap: 'ss -ltn', shows: /0\.0\.0\.0:80\s[\s\S]*0\.0\.0\.0:8080\s|0\.0\.0\.0:8080\s[\s\S]*0\.0\.0\.0:80\s/},
    {on: 'web1', tap: "ss -ltn | awk '{print $4}'", shows: text => /^0\.0\.0\.0:80$/m.test(text) && /^0\.0\.0\.0:8080$/m.test(text)},
  ],
  wrong: [
    {commands: [['visitor', 'curl http://10.0.2.12:8080/']], hint: /run ss as the lesson shows/},
    {commands: [['visitor', 'curl http://10.0.2.12/']], hint: /Port 80 leads to the pages of the shop/},
    {commands: [['web2', 'curl http://10.0.2.12:9000/']], hint: /web2 asked itself/},
  ],
  solve: {commands: [['web2', 'ss -ltn'], ['visitor', 'curl http://10.0.2.12:9000/']]},
  also: [{commands: [['visitor', 'curl -v 10.0.2.12:9000']]}, {commands: [['visitor', 'wget -O - http://10.0.2.12:9000/']]}],
};
