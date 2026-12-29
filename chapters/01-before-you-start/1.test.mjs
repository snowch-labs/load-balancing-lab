export default {
  guess: 'A',
  output: /In stock: 12 hats/,
  wrong: [
    {commands: [['visitor', 'curl http://10.0.2.12:8080/']], hint: /run ss as the lesson shows/},
    {commands: [['visitor', 'curl http://10.0.2.12/']], hint: /Port 80 leads to the pages of the shop/},
    {commands: [['web2', 'curl http://10.0.2.12:9000/']], hint: /web2 asked itself/},
  ],
  solve: {commands: [['web2', 'ss -ltn'], ['visitor', 'curl http://10.0.2.12:9000/']]},
  also: [{commands: [['visitor', 'curl -v 10.0.2.12:9000']]}, {commands: [['visitor', 'wget -O - http://10.0.2.12:9000/']]}],
};
