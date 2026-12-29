const limited = text => text.replace(/ check\n/g, ' check maxconn 1\n').replace(/ check$/, ' check maxconn 1');
const fewer = number => text => text.replace('gt 1000', `gt ${number}`);
const timed = text => text.replace('  bind :80\n', '  bind :80\n  timeout http-request 5s\n');
export default {
  wrong: [
    {file: text => fewer(15)(timed(text)), hint: /✕ Buyers[^]*✓ Robot[^]*✓ Slow/},
    {file: text => limited(fewer(5)(text)), hint: /✕ Buyers[^]*leave room[^]*✓ Robot[^]*✕ Slow/},
  ],
  solve: {file: text => limited(fewer(15)(timed(text)))},
  also: [{file: text => limited(fewer(10)(text)).replace('timeout client 10s', 'timeout client 10s\n  timeout http-request 3s')}],
  answer: 'option http-buffer-request',
};
