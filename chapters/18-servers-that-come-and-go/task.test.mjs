export default {
  wrong: [
    {file: text => text.replace('place 1-2', 'place 1-5'), hint: /All three servers get visitors\. But/},
    {file: text => text.replace('hold obsolete 5m', 'hold obsolete 1s'), hint: /uses only 2/},
    {file: text => text.replace('place 1-2', 'place 1-5').replace('hold obsolete 5m', 'hold obsolete 10s'), hint: /why did the balancer keep it/},
  ],
  solve: {file: text => text.replace('place 1-2', 'place 1-10').replace('hold obsolete 5m', 'hold obsolete 1s')},
  also: [{file: text => text.replace('place 1-2', 'place 3').replace(/\n  hold obsolete 5m/, '')}],
  answer: 'accepted_payload_size',
};
