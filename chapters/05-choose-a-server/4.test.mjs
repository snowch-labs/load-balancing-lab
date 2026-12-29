const add = line => ({file: text => text.replace('  balance uri', `  balance uri\n  ${line}`)});
export default {
  guess: 'A',
  output: /(moved[\s\S]*){6}/,
  wrong: [
    {...add('hash-type map-based'), hint: /should all have stayed|fixed places/},
    {file: text => text.replace('balance uri', 'balance roundrobin'), hint: /several servers/},
    {file: text => text.replace('balance uri', 'balance source'), hint: /Not every server/},
    {commands: [['web2', 'nginx -s stop; sleep 8']], hint: /web2 is not in use/},
  ],
  solve: add('hash-type consistent'),
  also: [{file: text => text.replace('  balance uri', '  balance hash path\n  hash-type consistent')}],
};
