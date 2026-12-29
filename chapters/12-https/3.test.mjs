export default {
  guess: 'A',
  output: /^10\.0\.2\.1 - - \[/m,
  wrong: [
    {file: text => text.replace('  http-request add-header X-Real-IP %[src]\n', '  http-request set-header X-Forwarded-For %[src]\n'), hint: /still gets the page of the staff/},
    {file: text => text.replace('add-header X-Real-IP %[src]', 'del-header X-Real-IP'), hint: /staff do not get their page/},
    {file: text => text.replace('  http-request add', '  http-request deny if { path /staff } !{ src 10.0.1.53 }\n  http-request add'), hint: /with other pages/},
  ],
  solve: {file: text => text.replace('add-header', 'set-header')},
  also: [{file: text => text.replace('  http-request add', '  http-request del-header X-Real-IP\n  http-request add')}],
};
