export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 10s'), hint: /still got a visitor/},
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 5m\n  hold valid 1s'), hint: /how long the balancer keeps/},
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 1s').replace('1-5', '1-2'), hint: /a place for each server/},
  ],
  solve: {file: text => text.replace('hold obsolete 5m', 'hold obsolete 5s')},
  also: [{file: text => text.replace(/\n  hold obsolete 5m/, '')}],
};
