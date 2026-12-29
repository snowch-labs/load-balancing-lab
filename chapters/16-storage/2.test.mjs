const inner = /(location \/films\/ \{\n *client_max_body_size) 1m/;
export default {
  guess: 'A',
  output: /413 Request Entity Too Large/,
  wrong: [
    {file: text => text.replace(inner, '$1 2m'), hint: /413|too large/},
    {file: text => text.replace(inner, '$1 0'), hint: /4 MB/},
    {file: text => text.replace('size 1m', 'size 3mb'), says: /Not reloaded/, line: 15},
  ],
  solve: {file: text => text.replace(inner, '$1 3m')},
  also: [{file: text => text.replace(/\n *client_max_body_size 1m;/, '')}],
};
