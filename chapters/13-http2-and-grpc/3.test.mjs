export default {
  guess: 'A',
  output: /order 3\nthe call ended after \d/,
  wrong: [
    {file: text => text.replace('timeout server 5s', 'timeout server 30s'), hint: /stuck server now keeps/},
    {file: text => text.replace('backend orders\n  balance', 'backend orders\n  timeout server 7s\n  balance'), hint: /last order and the status are still lost/},
  ],
  solve: {file: text => text.replace('backend orders\n  balance', 'backend orders\n  timeout server 30s\n  balance')},
  also: [{file: text => text.replace('timeout server 5s', 'timeout server 1m').replace('\nbackend pages\n', '\nbackend pages\n  timeout server 5s\n')}],
};
