const wait = time => text => text.replace(/timeout queue .*/, `timeout queue ${time}`);
export default {
  guess: 'A',
  output: /12 visitors at once: 6 pages, 6 errors/,
  wrong: [
    {file: wait('3s'), hint: /6 of them got a page/},
    {file: wait('8'), hint: /milliseconds/},
    {file: text => text.replaceAll(' maxconn 1\n', '\n'), hint: /limit of one/},
  ],
  solve: {file: wait('6s')},
  also: [{file: wait('5000')}],
};
