export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('error-limit 1', 'error-limit 50'), hint: /went on using it for too long/},
    {file: text => text.replace('  default-server observe layer7\n', ''), hint: /went on using it for too long/},
  ],
  solve: {file: text => text.replace('error-limit 1', 'error-limit 3')},
  also: [{file: text => text.replace('error-limit 1', 'error-limit 5')}],
};
