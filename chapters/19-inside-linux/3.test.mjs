export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace(/,\n.*10\.0\.2\.13.*/, ''), hint: /waits a second longer/},
    {file: text => text.replace(/,\n.*10\.0\.2\.13.*/, '').replace('mod 3', 'mod 1'), hint: /from one server only/},
    {file: text => text.replace('10.0.2.11 . 80,', '10.0.2.11 . 80 80,'), says: /Not reloaded/, line: 10},
  ],
  solve: {file: text => text.replace(/,\n.*10\.0\.2\.13.*/, '').replace('mod 3', 'mod 2')},
  also: [{file: text => text.replace('mod 3', 'mod 2')}, {file: text => text.replace('10.0.2.13', '10.0.2.11')}],
};
