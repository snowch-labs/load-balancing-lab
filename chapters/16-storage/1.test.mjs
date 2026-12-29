const line = /\n *http-request set-header Host.*/;
export default {
  guess: 'A',
  output: /host:10\.0\.2\.11:9000/,
  wrong: [
    {file: text => text.replace('Host files.inside', 'Host 10.0.2.11:9000'), hint: /Host|10\.0\.2\.11:9000/},
    {file: text => text.replace(line, '').replace(':9000', ':80'), hint: /does not get the file|does not reach/},
  ],
  solve: {file: text => text.replace(line, '')},
  also: [{file: text => text.replace('Host files.inside', 'Host shop.example')}],
};
