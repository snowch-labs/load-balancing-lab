export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('option httpchk GET /\n', 'option httpchk GET /basket\n'), hint: /which page do the visitors|both pages/},
    {file: text => text.replace(/\n.*httpchk.*/, ''), hint: /only connects now/},
    {file: text => text.replace(/\n.*web3.*/, ''), hint: /no longer in the list/},
    {file: text => text.replace('10.0.2.13:80 check', '10.0.2.13:80'), hint: /does not check web3/},
    {commands: [['web3', 'nginx -c /etc/lab/cart.conf']], hint: /choose Reset/},
  ],
  solve: {file: text => text.replace('GET /', 'GET /cart')},
  also: [{file: text => text.replace('GET /', 'HEAD /cart HTTP/1.0')}],
};
