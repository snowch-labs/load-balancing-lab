// The test changes the file first and then runs the commands, so the commands reload.
const reload = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
const cert = ['lb', 'cat /etc/lab/valid.crt /etc/lab/valid.key > /etc/lab/site.pem'], again = ['lb', reload];
const header = text => text.replace('  default_backend', '  http-request set-header X-Forwarded-Proto https\n  default_backend');
export default {
  wrong: [
    {commands: [cert, again], hint: /The certificate is good now/},
    {file: header, hint: /refuse the certificate/},
    {file: text => header(text).replace('Proto https', 'Proto http'), commands: [cert, again], hint: /letter by letter/},
  ],
  solve: {file: header, commands: [cert, again]},
  also: [{file: text => text.replace('site.pem', 'all.pem').replace('  balance', '  http-request add-header X-Forwarded-Proto https\n  balance'), says: /Not reloaded/,
    commands: [['lb', 'cat /etc/lab/valid.key /etc/lab/valid.crt > /etc/lab/all.pem'], again]}],
  answer: 'strict-sni',
};
