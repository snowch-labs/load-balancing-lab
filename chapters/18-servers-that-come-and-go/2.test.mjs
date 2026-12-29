export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 10s'), hint: /still sent visitors to web1/},
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 5m\n  hold valid 1s'), hint: /how long it keeps/},
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 1s').replace('1-5', '1-2'), hint: /a place for each server/},
  ],
  solve: {file: text => text.replace('hold obsolete 5m', 'hold obsolete 3s')},
  also: [{file: text => text.replace(/\n  hold obsolete 5m/, '')}],
};
