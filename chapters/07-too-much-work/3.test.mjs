const wait = time => text => text.replace(/timeout http-request .*/, `timeout http-request ${time}`);
export default {
  guess: 'A',
  wrong: [
    {file: wait('5s'), hint: /3 × 5|hold every place/},
    {file: text => text.replace('maxconn 8', 'maxconn 100'), hint: /leave maxconn at 8/},
    {file: text => text.replace(/\n.*http-request.*/, ''), hint: /no longer says/},
  ],
  solve: {file: wait('2s')},
  also: [{file: wait('1s')}, {file: wait('1500')}],
};
