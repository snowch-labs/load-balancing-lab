export default {
  guess: 'A',
  output: /a blue cup\s+a blue cup\s+a blue cup/,
  wrong: [
    {file: text => text.replace('alias /srv/receipts/', 'alias /srv/shared/pictures/'), hint: /could not give it out/},
    {file: text => text.replace('alias /srv/receipts/;', 'alias /srv/receipts/'), says: /Not reloaded/},
  ],
  solve: {file: text => text.replace('/srv/receipts/', '/srv/shared/receipts/')},
  also: [{file: text => text.replace('alias /srv/receipts/;', 'root /srv/shared;')}],
};
