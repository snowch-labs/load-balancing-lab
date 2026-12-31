export default {
  guess: 'B',
  output: /Connection refused/,
  // Step 3: silence from web2 ends in a time-out, and web3 answers with the status 500.
  taps: [
    {on: 'visitor', tap: 'curl -v -m 3 http://10.0.2.12/', shows: /Connection timed out after \d+ milliseconds/},
    {on: 'visitor', tap: 'curl -v -m 3 http://10.0.2.13/', shows: /^< HTTP\/1\.1 500 Internal Server Error/m},
  ],
  wrong: [
    {commands: [['web1', 'nginx']], hint: /A refusal comes at once/},
    {commands: [['web2', 'nginx']], hint: /Find the server that refuses/},
  ],
  solve: {commands: [['visitor', 'curl -v -m 3 http://10.0.2.11/'], ['visitor', 'curl -v -m 3 http://10.0.2.12/'], ['visitor', 'curl -v -m 3 http://10.0.2.13/'], ['web3', 'nginx']]},
};
