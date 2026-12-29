const weights = (a, b, c) => ({file: text => text.replace(/(web1 .*weight) \d+/, `$1 ${a}`).replace(/(web2 .*weight) \d+/, `$1 ${b}`).replace(/(web3 .*weight) \d+/, `$1 ${c}`)});
export default {
  guess: 'A',
  output: /6 hello from web1\s+2 hello from web2\s+2 hello from web3/,
  wrong: [
    {...weights(1, 1, 1), hint: /same share/},
    {...weights(3, 1, 1), hint: /equally large/},
    {...weights(3, 3, 1), hint: /not twice as much/},
    {file: text => text.replace(/\n.*web3.*/, ''), hint: /web3 is missing/},
    {file: text => weights(2, 2, 1).file(text).replace('roundrobin', 'source'), hint: /do not follow/},
  ],
  solve: weights(2, 2, 1),
  also: [weights(20, 20, 10), {file: text => weights(2, 2, 1).file(text).replace(/(web3 .*check) weight 1/, '$1')}],
};
