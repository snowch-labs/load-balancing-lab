const limit = number => text => text.replace('gt 5', `gt ${number}`);
export default {
  guess: 'C',
  wrong: [
    {file: limit(10), hint: /refuses some of the buyer/},
    {file: limit(200), hint: /so does the robot/},
  ],
  solve: {file: limit(25)},
  also: [{file: limit(20)}],
};
