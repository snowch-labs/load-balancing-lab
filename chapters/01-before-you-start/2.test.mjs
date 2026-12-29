export default {
  guess: 'C',
  output: /> GET \/offers HTTP\/1\.1[\s\S]*< HTTP\/1\.1 404 Not Found[\s\S]*There is no such page here/,
  wrong: [
    {commands: [['visitor', 'curl http://10.0.2.12/sale']], hint: /status 404/},
    {commands: [['visitor', 'curl -v http://10.0.2.12/']], hint: /not the page of the sale/},
  ],
  solve: {commands: [['visitor', 'curl -v http://10.0.2.12/sale'], ['visitor', 'curl -v http://10.0.2.12/winter-sale']]},
  also: [{commands: [['visitor', 'curl 10.0.2.12/winter-sale']]}],
};
