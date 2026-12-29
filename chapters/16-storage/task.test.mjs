const limit = text => text.replace('    listen 80;', '    listen 80;\n    client_max_body_size 5m;');
const name = text => text.replace('http://store;', 'http://store;\n      proxy_set_header Host $http_host;');
const one = text => text.replace(/\n *server 10\.0\.2\.12:9000;/, '');
export default {
  wrong: [
    {file: limit, hint: /signature/},
    {file: text => limit(name(text)), hint: /How many stores/},
    {file: text => limit(name(text)).replace(/\n *server 10\.0\.2\.11:9000;/, ''), hint: /on web1/},
  ],
  solve: {file: text => limit(name(one(text)))},
  also: [{file: text => limit(one(text)).replace('http://store;', 'http://store;\n      proxy_set_header Host $host;').replace('5m', '0')}],
  answer: 'proxy_request_buffering',
};
