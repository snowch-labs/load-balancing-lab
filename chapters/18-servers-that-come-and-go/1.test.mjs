export default {
  guess: 'A',
  output: /UP,10\.0\.2\.11:80[^]*|MAINT/,
  wrong: [
    {file: text => text.replace('10.0.1.53', '10.0.2.5O'), says: /Not reloaded/},
    {file: text => text.replace('10.0.1.53', '10.0.1.1'), hint: /no answer from a name server/},
    {file: text => text.replace(/  server-template.*/, '  server web1 10.0.2.11:80\n  server web2 10.0.2.12:80\n  server web3 10.0.2.13:80'), hint: /no longer has the name/},
    {file: text => text.replace('10.0.1.53', '10.0.2.50').replace('1-5', '1-2'), hint: /a place for each/},
  ],
  solve: {file: text => text.replace('10.0.1.53', '10.0.2.50')},
  also: [{file: text => text.replace('nameserver dns 10.0.1.53:53', 'nameserver old 10.0.1.53:53\n  nameserver new 10.0.2.50:53')}],
};
