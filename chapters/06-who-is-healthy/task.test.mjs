const checked = text => text.replace('10.0.2.12:80 inter 500ms', '10.0.2.12:80 check inter 500ms').replace(/10\.0\.2\.12:80$/m, '10.0.2.12:80 check');
const asks = text => text.replace('GET /', 'GET /cart');
const patient = text => text.replaceAll('inter 500ms', 'inter 2s');

export default {
  wrong: [
    {file: checked, hint: /web2 passes its checks/},
    {file: text => asks(checked(text)), hint: /web1/},
    {file: text => patient(asks(text)), hint: /server.*lacks|Compare the three lines/s},
    {file: text => asks(checked(text)).replace(/\n.*web2.*/, ''), hint: /no longer in the list/},
    {file: text => checked(text).replace('GET /', 'GET /basket\n  timeout check 2s'), hint: /./},
  ],
  solve: {file: text => patient(asks(checked(text)))},
  also: [{file: text => asks(checked(text)).replace('GET /cart', 'GET /cart\n  timeout check 2s')}],
  answer: 'timeout check',
};
