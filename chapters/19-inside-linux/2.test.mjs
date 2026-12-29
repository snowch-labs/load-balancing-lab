export default {
  guess: 'B',
  output: /Destination Net Unreachable/,
  wrong: [
    {file: text => text.replace('10.0.2.11 . 80,', '10.0.2.11 . 80'), says: /Not reloaded/, line: 11},
    {file: text => text.replace(/\. 80\b/g, '. 8080'), hint: /never answers/},
    {file: text => text.replace('10.0.2.12', '10.0.2.11'), hint: /needs its own server/},
    {file: text => text.replace('dport 80', 'dport 8080'), hint: /No visitor gets a page/},
  ],
  solve: {file: text => text.replace('10.0.2.12 . 80', '10.0.2.12 . 8080')},
  also: [{commands: [['web2', 'sed "s/8080/80/" /etc/nginx/nginx.conf > /tmp/n; cat /tmp/n > /etc/nginx/nginx.conf; nginx -s reload']]}],
};
