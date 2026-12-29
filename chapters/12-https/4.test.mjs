// The test changes the file first and then runs the commands, so the commands reload.
const reload = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
export default {
  guess: 'C',
  wrong: [
    {commands: [['lb', 'cat /etc/lab/renewed.crt /etc/lab/shop.key > /etc/lab/shop.pem']], hint: /What does HAProxy need/},
    {commands: [['lb', 'cp /etc/lab/renewed.crt /etc/lab/shop.pem']], hint: /private key is not/},
  ],
  solve: {commands: [['lb', 'cat /etc/lab/renewed.crt /etc/lab/shop.key > /etc/lab/shop.pem'], ['lb', reload]]},
  also: [{file: text => text.replace('shop.pem', 'two.pem'), says: /Not reloaded/, commands: [['lb', 'cat /etc/lab/shop.key /etc/lab/renewed.crt > /etc/lab/two.pem'], ['lb', reload]]}],
};
