export default {
  guess: 'A',
  output: /Server closed the connection/,
  wrong: [
    {file: text => text.replace('timeout client 1h', 'timeout client 10h'), hint: /less than a minute[\s\S]*side of the server/},
    {file: text => text.replace('timeout server 5s', 'timeout server 60s'), hint: /side of the server/},
    {file: text => text.replace('timeout server 5s', 'timeout server 600'), hint: /counts milliseconds/},
  ],
  solve: {file: text => text.replace('timeout server 5s', 'timeout server 1h')},
  also: [
    {file: text => text.replace('timeout server 5s', 'timeout server 10m')},
    {file: text => text.replace('timeout server 5s', 'timeout server 5s\n  timeout tunnel 1h')},
  ],
};
