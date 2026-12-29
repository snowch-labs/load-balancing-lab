const factor = line => ({file: text => text.replace('hash-balance-factor 300', line)});
export default {
  guess: 'B',
  output: /60 hello from web1/,
  wrong: [
    {...factor('hash-balance-factor 400'), hint: /three times|How many of the six/},
    {...factor(''), hint: /no limit now/},
    {file: text => text.replace(/\n.*hash-type.*/, '').replace('300', '150'), hint: /only with a consistent hash/},
    {file: text => text.replace('balance uri', 'balance roundrobin'), hint: /every page comes from several/},
    {...factor('hash-balance-factor 90'), says: /Not reloaded/},
  ],
  solve: factor('hash-balance-factor 150'),
  also: [factor('hash-balance-factor 125'), factor('hash-balance-factor 200')],
};
