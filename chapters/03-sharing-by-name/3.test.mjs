export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('10.0.1.1,40', '10.0.1.2,40'), hint: /The move is next week/},
    {file: text => text.replace(',40', ',90'), hint: /keep the address for 90 seconds/},
  ],
  solve: {file: text => text.replace(',40', ',5')},
  also: [{file: text => text.replace(',40', '')}],
};
