export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace(/\n.*option redispatch.*/, ''), hint: /still get an error/},
    {file: text => text.replace(/\n.*option redispatch.*/, '').replace('retries 0', 'retries 3'), hint: /some wait a second/},
    {file: text => text.replace('10.0.2.13:80 check', '10.0.2.13:80'), hint: /does not check web3/},
    {file: text => text.replace(/\n.*web3.*/, ''), hint: /no longer in the list/},
  ],
  solve: {file: text => text.replace('retries 0', 'retries 3')},
  also: [{file: text => text.replace(/\n.*retries 0/, '')}, {file: text => text.replace('retries 0', 'retries 1')}],
};
