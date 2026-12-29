const balance = how => ({file: text => text.replace('balance roundrobin', `balance ${how}`)});
export default {
  guess: 'A',
  output: /20 hello from web3/,
  wrong: [
    {...balance('source'), hint: /web2 got 60|do not share/},
    {file: text => text.replace(/(web[13] .*check)/g, '$1 weight 5'), hint: /different weights/},
    {file: text => text.replace(/\n.*web2.*/, ''), hint: /web2 is missing/},
    {...balance('leastcon'), says: /Not reloaded/},
  ],
  solve: balance('leastconn'),
};
