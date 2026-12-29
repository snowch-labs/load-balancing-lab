const uri = (more = '') => text => text.replace('balance roundrobin', `balance uri${more}`), large = (text, n = 2) => text.replace(/(web1 .*check)/, `$1 weight ${n}`);
const ring = '\n  hash-type consistent';
export default {
  wrong: [
    {file: text => large(text), hint: /several servers/},
    {file: text => large(uri()(text)), hint: /moved too/},
    {file: uri(ring), hint: /share of web1/},
    {file: text => text.replace('balance roundrobin', 'balance source'), hint: /Not every server/},
  ],
  solve: {file: text => large(uri(ring)(text))},
  also: [{file: text => large(uri(ring)(text), 20).replace(/(web[23] .*check)/g, '$1 weight 10')}],
  answer: 'depth',
};
