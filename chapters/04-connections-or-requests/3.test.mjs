const wide = '  use_backend shoes if shoes\n', narrow = '  use_backend photos if shoe_photos\n';
const testWide = '  acl shoes path_beg /shoes\n', testNarrow = '  acl shoe_photos path_beg /shoes/photos\n';
export default {
  guess: 'B',
  output: /\/photos\/red.jpg from web3\n\/shoes from web[12]\n\/shoes\/photos\/red.jpg from web[12]/,
  wrong: [
    {file: text => text.replace(testWide + testNarrow, testNarrow + testWide), hint: /acl lines does nothing|comes? to first/},
    {file: text => text.replace(wide, ''), hint: /page of shoes comes from web1/},
    {file: text => text.replace(testWide, '  acl shoes path_beg /shoes/\n').replace(wide + narrow, narrow + wide), hint: /page of shoes comes from web1/},
    {file: text => text.replace('default_backend servers', 'default_backend photos'), hint: /page of hats comes from web3/},
  ],
  solve: {file: text => text.replace(wide + narrow, narrow + wide)},
  also: [{file: text => text.replace(wide, '  use_backend shoes if shoes !shoe_photos\n')}],
};
