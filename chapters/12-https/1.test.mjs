// The test changes the file first and then runs the commands, so the commands reload.
const reload = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
const pem = text => text.replace('shop.crt', 'shop.pem');
export default {
  guess: 'A',
  output: /10\.0\.2\.1\.\d+ > 10\.0\.2\.1\d\.80[\s\S]*GET \/orders\/17 HTTP\/1\.1\nhost: shop\.example/,
  wrong: [
    {commands: [['lb', 'ls /etc/lab']], hint: /it holds only one|finds no private key/},
    {file: pem, says: /Not reloaded/, line: 12, hint: /has no certificate in it, or does not exist/},
    {file: text => text.replace(' ssl crt /etc/lab/shop.crt', ''), hint: /word ssl/},
  ],
  solve: {file: pem, says: /Not reloaded/, commands: [['lb', 'cd /etc/lab; cat shop.crt shop.key > shop.pem'], ['lb', reload]]},
  also: [
    {commands: [['lb', 'cp /etc/lab/shop.key /etc/lab/shop.crt.key'], ['lb', reload]]},
    {commands: [['lb', 'cat /etc/lab/shop.key >> /etc/lab/shop.crt'], ['lb', reload]]},
  ],
};
