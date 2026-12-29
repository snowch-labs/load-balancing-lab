const add = line => ({file: text => text + '\n' + line});
export default {
  guess: 'A',
  output: /10\.0\.1\.1\s+10\.0\.1\.2/,
  wrong: [
    {file: text => text + '\nhost-recrod=tickets.shop.example,10.0.1.2', says: /Not reloaded/},
    {...add('host-record=tickets.shop.example,10.0.2.2'), hint: /10\.0\.2\.2/},
    {file: text => text.replace('tickets.shop.example,10.0.1.1', 'tickets.shop.example,10.0.1.2'), hint: /no longer has the address of lb/},
    {...add('host-record=www.shop.example,10.0.1.2'), hint: /How many lines/},
  ],
  solve: add('host-record=tickets.shop.example,10.0.1.2'),
  also: [{file: text => text.replace(/host-record=tickets.*/, 'host-record=tickets.shop.example,10.0.1.2\nhost-record=tickets.shop.example,10.0.1.1,5')}],
};
