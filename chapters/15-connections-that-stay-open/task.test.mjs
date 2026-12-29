const role = text => text.replace('info\\ replication\\r\\n\n', 'info\\ replication\\r\\n\n  tcp-check expect string role:master\n'), long = text => text.replace('client 5s', 'client 1h');
export default {
  wrong: [
    {file: long, hint: /still reach a copy/},
    {file: role, hint: /loses its connection too soon/},
    {file: text => long(role(text)).replace('role:master', 'role:slave'), hint: /does not use it/},
    {file: text => long(text).replace(/  server web[12].*\n/g, ''), hint: /no longer in the list/},
  ],
  solve: {file: text => long(role(text))},
  also: [{file: text => role(text).replace('client 5s', 'client 5m').replace('  tcp-check send', '  tcp-check connect\n  tcp-check send')}],
  answer: 'on-marked-down',
};
