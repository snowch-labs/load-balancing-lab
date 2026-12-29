const add = (...lines) => text => text.replace('rise 15', ['rise 15', ...lines.map(line => '  default-server ' + line)].join('\n'));
const watch = ['observe layer7', 'error-limit 3', 'on-error mark-down'];
export default {
  wrong: [
    {file: add('maxconn 4'), hint: /still get the error 500/},
    {file: add(...watch), hint: /web1 or web3 went out of use/},
  ],
  solve: {file: add(...watch, 'maxconn 4')},
  also: [{file: text => text.replace('GET /health', 'GET /').replaceAll(/( server web.* check)/g, '$1 maxconn 3')}],
  answer: 'slowstart',
};
