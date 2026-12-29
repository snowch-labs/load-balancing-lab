export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace('priority 100', 'prioritee 100'), says: /Not reloaded/, line: 5},
    {file: text => text.replace('10.0.1.100', '10.0.1.151'), hint: /does not hold the address/},
    {file: text => text.replace('10.0.1.100', '10.0.1.150').replace('_id 51', '_id 52'), hint: /same/},
  ],
  solve: {file: text => text.replace('10.0.1.100', '10.0.1.150')},
  also: [{file: text => text.replace('10.0.1.100/24', '10.0.1.100/24\n    10.0.1.150/24')}],
};
