export default {
  guess: 'B',
  output: /Connection refused/,
  wrong: [
    {commands: [['web1', 'nginx']], hint: /A refusal comes at once/},
    {commands: [['web2', 'nginx']], hint: /Find the server that refuses/},
  ],
  solve: {commands: [['visitor', 'curl -v -m 3 http://10.0.2.11/'], ['visitor', 'curl -v -m 3 http://10.0.2.12/'], ['visitor', 'curl -v -m 3 http://10.0.2.13/'], ['web3', 'nginx']]},
};
