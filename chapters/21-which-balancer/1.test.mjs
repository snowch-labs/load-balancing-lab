const add = text => text.replace(/(10\.0\.2\.1\d):80/g, '$1:8080');
export default {
  guess: 'A',
  output: /web3/,
  wrong: [
    {file: text => text.replace('10.0.2.11:80', '10.0.2.11:8080'), hint: /none from web2 or web3/},
    {file: text => add(text).replace('listen 80;', 'listen 8080;'), hint: /Nothing answers on port 80/},
    {file: text => add(text).replace(/\n.*10\.0\.2\.13.*/, ''), hint: /no longer has all three/},
    {file: text => text.replace('servers;', 'servers'), says: /Not reloaded/, line: 21},
    {commands: [['web1', "sed -i 's/8080/80/' /etc/nginx/nginx.conf; nginx -s reload; sleep 1"]], hint: /no longer listens on its new port/},
  ],
  solve: {file: add},
};
