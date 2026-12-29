export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('/alive', '/ready'), hint: /not both on the list/},
    {file: text => text.replace('11 12 13', '11 12'), hint: /go on asking web3/},
    {file: text => text.replace('done > /srv/new', 'don > /srv/new'), says: /Not reloaded/},
  ],
  solve: {file: text => text.replace('/alive', '/loaded')},
  also: [{file: text => text.replace('page=/alive', 'page=/')}],
};
