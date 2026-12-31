// The first address that an nslookup answer gives for www.shop.example.
const first = text => /Name:\s+www\.shop\.example\s*\nAddress:\s*(\S+)/.exec(text)?.[1];
const add = line => ({file: text => text + '\n' + line});
export default {
  guess: 'A',
  output: /10\.0\.1\.1\s+10\.0\.1\.2/,
  // Step 3: two answers, one after the other, give both addresses in turned order.
  taps: [
    {on: 'visitor', tap: 'nslookup www.shop.example', shows: text => /10\.0\.1\.1/.test(text) && /10\.0\.1\.2/.test(text)},
    {on: 'visitor', tap: 'nslookup www.shop.example', shows: (text, [one]) => Boolean(first(text)) && first(one) !== first(text)},
  ],
  wrong: [
    {file: text => text + '\nhost-recrod=tickets.shop.example,10.0.1.2', says: /Not reloaded/},
    {...add('host-record=tickets.shop.example,10.0.2.2'), hint: /10\.0\.2\.2/},
    {file: text => text.replace('tickets.shop.example,10.0.1.1', 'tickets.shop.example,10.0.1.2'), hint: /no longer has the address of lb/},
    {...add('host-record=www.shop.example,10.0.1.2'), hint: /How many lines/},
  ],
  solve: add('host-record=tickets.shop.example,10.0.1.2'),
  also: [{file: text => text.replace(/host-record=tickets.*/, 'host-record=tickets.shop.example,10.0.1.2\nhost-record=tickets.shop.example,10.0.1.1,5')}],
};
