export default {
  guess: 'A',
  output: /No such file/,
  wrong: [
    {file: text => text.replace(' check backup', ' check'), hint: /web2|Which server|another server/},
    {file: text => text.replace(/\n *server web1.*/, ''), hint: /has to stay/},
  ],
  solve: {file: text => text.replace(/\n *server web2.*/, '')},
  also: [{file: text => text.replace('check backup', 'check backup disabled')}],
};
