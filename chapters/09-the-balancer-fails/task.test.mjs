export default {
  wrong: [
    {file: text => text.replace('pgrep nginx', 'pgrep haproxy'), hint: /Both balancers hold/},
    {file: text => text.replace('_id 15', '_id 51'), hint: /does not take|still holds/},
    {file: text => text.replace('_id 15', '_id 51').replace(/  track_script \{\n.*\n  \}\n/, ''), hint: /lb did not take over/},
  ],
  solve: {file: text => text.replace('pgrep nginx', 'pgrep haproxy').replace('_id 15', '_id 51')},
  answer: 'nopreempt',
};
