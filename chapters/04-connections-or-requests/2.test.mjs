export default {
  guess: 'A',
  output: /\/shoes in EUR from web\d\n\/hats in EUR from web\d\n\/bags in EUR from web\d/,
  wrong: [
    {file: text => text.replace('  mode tcp\n', ''), says: /incompatible tcp backend[\s\S]*Not reloaded/},
    {file: text => text.replaceAll('  mode tcp\n', '').replace(/  http-request.*\n/, ''), hint: /not told that the currency is GBP/},
    {file: text => text.replace('mode http', 'mode tcp'), hint: /what does the balancer say|same cause/},
    {file: text => text.replaceAll('mode tcp', 'mode http').replace(/  server web3.*\n?/, ''), hint: /not all three servers/},
  ],
  solve: {file: text => text.replaceAll('mode tcp', 'mode http')},
  also: [{file: text => text.replaceAll('  mode tcp\n', '')}],
};
