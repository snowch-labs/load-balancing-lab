const inStore = (text, front, back) => text.replace('frontend store\n', 'frontend store\n' + front).replace('backend store\n  server', `backend store\n${back}  server`);
export default {
  guess: 'A',
  output: /\/shoes from (web\d)\n\/hats from \1\n\/bags from \1/,
  wrong: [
    {file: text => inStore(text, '  mode tcp\n', ''), hint: /backend still expects HTTP/},
    {file: text => inStore(text, '', '  mode tcp\n'), says: /Not reloaded/},
    {file: text => inStore(text, '', '') + '# mode tcp\n', hint: /does not answer/},
    {file: text => text.replace(/\nfrontend store[\s\S]*/, '\n'), hint: /lost a part/},
  ],
  solve: {file: text => inStore(text, '  mode tcp\n', '  mode tcp\n')},
  also: [{file: text => text.replace('mode http', 'mode tcp')}],
};
