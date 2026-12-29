const web1 = /  server web1 .*\n/, add = (text, line) => text.trimEnd() + '\n' + line + '\n';
export default {
  wrong: [
    {file: text => text.replace(web1, ''), hint: /no spare one/},
    {file: text => add(text.replace(/\n  server web2 .*/, ''), '  server web4 10.0.2.50:80 maxconn 3 check'), hint: /still in use/},
    {file: text => add(text.replace(web1, ''), '  server web4 10.0.2.50:80 maxconn 4 check'), hint: /up to 4 requests/},
    {file: text => add(text.replace(web1, ''), '  server web4 10.0.2.50:80 maxconn 2 check'), hint: /can take more/},
    {file: text => add(text.replace(web1, ''), '  server web4 10.0.2.50:80 maxconn 3'), hint: /would not notice/},
  ],
  solve: {file: text => add(text.replace(web1, ''), '  server web4 10.0.2.50:80 maxconn 3 check')},
  also: [{file: text => text.replace('web1 10.0.2.11:80 maxconn 2', 'web1 10.0.2.50:80 maxconn 3')}],
  answer: '-t',
};
