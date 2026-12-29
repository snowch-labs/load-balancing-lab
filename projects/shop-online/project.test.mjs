// The way through the project for tests/lesson.mjs. Each answer starts from the shop as it was at the start of the step.
const server = (name, port = 80, end = ' check') => `  server ${name} 10.0.2.1${name.at(-1)}:${port}${end}`;
const LOG_LINES = text => text.replace('  maxconn 200\n', '  maxconn 200\n  log /dev/log local0\n').replace('  timeout server 5s\n', '  timeout server 5s\n  log global\n  option httplog\n');
const STATS = '\nfrontend stats\n  bind 10.0.2.1:8404\n  stats uri /stats\n';
export default {steps: [
  {
    first: /web2 and web3 sent no pages/,
    wrong: [
      {file: text => text.replace(server('web1'), [server('web1'), server('web2'), server('web3')].join('\n')), hint: /DOWN/},
      {file: text => text.replace(server('web1'), [server('web1', 80, ''), server('web2', 80, ''), server('web3', 80, '')].join('\n')), hint: /error 503/},
    ],
    also: [{file: text => text.replace(server('web1'), [server('web1', 80, ''), server('web2', 80, ''), server('web3', 8080, '')].join('\n')), commands: [['web2', 'nginx']]}],
    solve: {file: text => text.replace(server('web1'), [server('web1'), server('web2'), server('web3', 8080)].join('\n')), commands: [['web2', 'nginx']]},
  },
  {
    first: /no new line came into the log/,
    wrong: [
      {file: text => LOG_LINES(text) + '\n' + STATS, hint: /error 500/},
      {file: text => LOG_LINES(text).replace(server('web2') + '\n', '') + '\n' + STATS, hint: /web3 sent no pages/},
    ],
    also: [{file: text => text.replace('  maxconn 200\n', '  maxconn 200\n  log /dev/log local0\n').replace('  default_backend servers', '  log global\n  option httplog\n  default_backend servers').replace(server('web2') + '\n', '') + '\nfrontend stats\n  bind :8404\n  stats uri /stats\n', commands: [['web3', 'nginx']]}],
    solve: {file: text => LOG_LINES(text).replace(server('web2') + '\n', '') + '\n' + STATS, commands: [['web3', 'nginx']]},
  },
  {
    first: /error 404/,
    wrong: [
      {file: text => text.replace(server('web1') + '\n', server('web1') + '\n' + server('web2') + '\n').replace('  default_backend', '  acl photos path_beg /photos\n  use_backend photos if photos\n  default_backend') + '\nbackend photos\n' + server('web3', 8080) + '\n', hint: /404/},
      {file: text => text.replace(server('web3', 8080) + '\n', server('web2') + '\n').replace('  default_backend', '  acl photos path_beg /photos\n  use_backend photos if photos\n  default_backend') + '\nbackend photos\n' + server('web3') + '\n', hint: /DOWN/},
      {file: text => text.replace(server('web3', 8080) + '\n', server('web2') + '\n'), hint: /photo/},
    ],
    solve: {file: text => text.replace(server('web3', 8080) + '\n', server('web2') + '\n').replace('  default_backend', '  acl photos path_beg /photos\n  use_backend photos if photos\n  default_backend') + '\nbackend photos\n' + server('web3', 8080) + '\n'},
  },
  {
    first: /all of them from web3/,
    wrong: [
      {file: text => text.replace('balance roundrobin', 'balance leastconn').replace('backend photos\n', 'backend photos\n' + server('web2') + '\n'), hint: /same photo/},
      {file: text => text.replace(server('web1'), server('web1', 80, ' check weight 1')).replace(server('web2') + '\n', server('web2', 80, ' check weight 4') + '\n').replace('backend photos\n', 'backend photos\n  balance uri\n' + server('web2') + '\n'), hint: /different weights/},
      {file: text => text.replace('backend photos\n', 'backend photos\n  balance uri\n' + server('web2') + '\n'), hint: /to the slow web1/},
      {file: text => text.replace('balance roundrobin', 'balance uri').replace('backend photos\n', 'backend photos\n  balance uri\n' + server('web2') + '\n'), hint: /no pages to web1|every page to web1/},
      {file: text => text.replace('balance roundrobin', 'balance leastconn').replace('backend photos\n', 'backend photos\n  balance uri\n' + server('web2', 8080) + '\n'), hint: /DOWN for it/},
    ],
    also: [
      {file: text => text.replace('balance roundrobin', 'balance random(2)').replace('backend photos\n', 'backend photos\n  balance uri\n  hash-type consistent\n' + server('web2') + '\n')},
      {file: text => text.replace('balance roundrobin', 'balance leastconn').replace('backend photos\n', 'backend photos\n  balance uri\n' + server('web2') + '\n')},
    ],
    solve: {file: text => text.replace('balance roundrobin', 'balance leastconn').replace('backend photos\n', 'backend photos\n  balance uri\n  hash-type consistent\n' + server('web2') + '\n')},
  },
]};
