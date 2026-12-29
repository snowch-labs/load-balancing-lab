const port = text => text.replace(':8080', ':80'), next = text => text.replace('listen 80;', 'listen 80;\n    proxy_next_upstream error timeout http_500;');
const page = (line = 'error_page 502 /closed.txt;') => text => text.replace('listen 80;', 'listen 80;\n    ' + line), all = (...steps) => text => steps.reduce((now, step) => step(now), text);
export default {
  wrong: [
    {file: all(port), hint: /still get the error 500/},
    {file: all(next, page()), hint: /none comes from web3/},
    {file: all(port, next), hint: /own page for the error 502/},
    {file: all(port, next, page('error_page 502 /srv/closed.txt;')), hint: /Look at your new line again/},
    {file: all(port, next, page('error_page 500 /closed.txt;')), hint: /Look at your new line again/},
    {file: all(port, page(), text => text.replace(/\n.*10\.0\.2\.12.*/, '')), hint: /out of the list/},
    {file: all(port, next, page('error_page /closed.txt;')), says: /Not reloaded/, line: 18},
  ],
  solve: {file: all(port, next, page())},
  also: [
    {file: all(port, next, page('error_page 500 502 503 504 /closed.txt;'))},
    {file: all(port, next, page('error_page 502 =200 /closed.txt;'))},
  ],
  answer: '60s',
};
