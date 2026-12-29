export default {
  guess: 'B',
  output: /visitors: 10[\s\S]*requests in all: 40/,
  wrong: [
    {file: text => text.replace('retries 10', 'retries 3'), hint: /made 40 requests/},
    {file: text => text.replace('retries 10', 'retries 0'), hint: /One more try would have helped/},
    {file: text => text.replace('retries 10', 'retries 1').replace('  option redispatch 1\n', ''), hint: /went to web2 as well/},
  ],
  solve: {file: text => text.replace('retries 10', 'retries 1')},
  also: [{file: text => text.replace('retries 10', 'retries 1').replace('redispatch 1', 'redispatch')}],
};
