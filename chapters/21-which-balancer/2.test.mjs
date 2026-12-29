const line = words => text => text.replace('listen 80;', `listen 80;\n    proxy_next_upstream ${words};`);
export default {
  guess: 'A',
  wrong: [
    {file: line('error timeout'), hint: /still get the error 500/},
    {file: line('error timeout http_502'), hint: /still get the error 500/},
    {file: line('http_500'), hint: /when we stopped web3/},
    {file: text => text.replace(/\n.*10\.0\.2\.12.*/, ''), hint: /out of the list/},
    {file: text => text.replace('10.0.2.12:80', '10.0.2.12:80 down'), hint: /out of the list/},
    {file: line('error timeout 500'), says: /Not reloaded/, line: 18},
  ],
  solve: {file: line('error timeout http_500')},
  also: [
    {file: text => text.replace('proxy_pass http://servers;', 'proxy_pass http://servers;\n      proxy_next_upstream http_500 http_502 http_503 timeout error;')},
    {file: text => text.replace('upstream servers {', 'proxy_next_upstream error timeout http_500;\n  upstream servers {')},
  ],
};
