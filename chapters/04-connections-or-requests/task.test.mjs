const http = text => text.replace('mode tcp', 'mode http');
const store = text => text.replace('frontend store\n', 'frontend store\n  mode tcp\n').replace('backend store\n  server', 'backend store\n  mode tcp\n  server');
const order = text => text.replace(/(  use_backend account.*\n)(  use_backend bills.*\n)/, '$2$1');
export default {
  wrong: [
    {file: order, hint: /need a balancer that reads|come from web1/},
    {file: text => order(http(text)), hint: /store does not answer/},
    {file: text => store(http(text)), hint: /Which rule comes first/},
  ],
  solve: {file: text => order(store(http(text)))},
  also: [{file: text => order(text).replace(/^(frontend shop|backend (?:servers|account|bills))$/gm, '$1\n  mode http')}],
  answer: 'path_dir',
};
