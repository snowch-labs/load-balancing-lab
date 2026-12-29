export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('10.0.2.11:80 check inter 500ms', '10.0.2.11:80 check inter 600ms'), hint: /How long does it take|Compare two times/},
    {file: text => text.replace('10.0.2.11:80 check inter 500ms', '10.0.2.11:80'), hint: /does not check web1/},
    {file: text => text.replace(/\n.*httpchk.*/, ''), hint: /only connects now/},
    {file: text => text.replace('10.0.2.11:80 check inter 500ms', '10.0.2.11:80 check inter 1m'), hint: /too long/},
  ],
  solve: {file: text => text.replace('10.0.2.11:80 check inter 500ms', '10.0.2.11:80 check')},
  also: [{file: text => text.replaceAll('inter 500ms', 'inter 2s')}, {file: text => text.replace('option httpchk GET /', 'option httpchk GET /\n  timeout check 3s')}],
};
