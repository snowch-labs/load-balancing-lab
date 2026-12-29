const add = (line, text) => text.replace('tcp dport 80 accept', `tcp dport 80 accept\n    ${line}`);
export default {
  guess: 'A',
  wrong: [
    {file: text => add('ip protocol vrp accept', text), says: /Not reloaded/, line: 8},
    {file: text => add('ip protocol vrrp drop', text), hint: /still hold|Both balancers/},
    {file: text => text.replace('policy drop', 'policy accept'), hint: /lets everything in/},
    {file: text => text.replace('tcp dport 80 accept', 'ip protocol vrrp accept'), hint: /port 80/},
  ],
  solve: {file: text => add('ip protocol vrrp accept', text)},
  also: [{file: text => add('ip protocol 112 accept', text)}, {file: text => add('ip saddr 10.0.1.1 accept', text)}],
};
