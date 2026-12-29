const balance = how => ({file: text => text.replace('balance random(1)', `balance ${how}`)});
export default {
  guess: 'A',
  output: /hello from web1/,
  wrong: [
    {...balance('leastconn'), hint: /no longer chooses by chance/},
    {file: text => text.replace(/(web[12] .*check)/g, '$1 weight 5'), hint: /different weights/},
    {...balance('random(two)'), says: /Not reloaded/},
  ],
  solve: balance('random(2)'),
  also: [balance('random'), balance('random(3)')],
};
