const mode = text => text.replace('mode tcp', 'mode http'), alpn = text => text.replace('alpn http/1.1', 'alpn h2,http/1.1'), limit = text => text.replace('timeout server 4s', 'timeout server 30s');
export default {
  wrong: [
    {file: alpn, hint: /do not understand HTTP\/2/},
    {file: mode, hint: /still uses HTTP\/1\.1/},
    {file: text => alpn(mode(text)), hint: /lost its second line/},
  ],
  solve: {file: text => limit(alpn(mode(text)))},
  also: [{file: text => limit(alpn(text.replace('  mode tcp\n', '')))}],
  answer: 'proto h2',
};
