export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace('maxconn 40', 'maxconn 20'), hint: /went out of use again/},
    {file: text => text.replace('  default-server maxconn 40\n', ''), hint: /has no limit now/},
    {file: text => text.replace('maxconn 40', 'maxconn 4').replaceAll(/( server web.*) check/g, '$1'), hint: /lost its check/},
  ],
  solve: {file: text => text.replace('maxconn 40', 'maxconn 4')},
  also: [{file: text => text.replace('  default-server maxconn 40\n', '').replaceAll(/( server web.* check)/g, '$1 maxconn 2')}],
};
