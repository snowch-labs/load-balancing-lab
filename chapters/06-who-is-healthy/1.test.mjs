// How tests/lesson.mjs goes through this lesson. guess: what it picks. wrong: files or commands that must get a hint, with
// words of that hint. solve: what must pass.
export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace('10.0.2.13:80', '10.0.2.13:80 chekc'), says: /Not reloaded/, line: 19},
    {file: text => text.replace(/\n.*web3.*/, ''), hint: /no longer in the list/},
  ],
  solve: {file: text => text.replace('10.0.2.13:80', '10.0.2.13:80 check')},
};
