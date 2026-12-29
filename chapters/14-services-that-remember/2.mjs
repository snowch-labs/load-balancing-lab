// 14.2 Many visitors behind one address. In the fix the cookies are right, but new visitors are still chosen by address.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { basketShop, cookies, shopping, said, DOWN } from './shared.mjs';

const homes = [31, 32, 33].map(n => `10.0.1.${n}`);

mountLesson({
  right: 'B',
  example: {
    scene: basketShop({file: shop({}, {balance: 'source'}), setup: homes.map(address => ['visitor', `ip addr add ${address}/24 dev eth0`])}),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [...homes.map((address, i) => `curl -s --interface ${address} http://shop.example/home${i + 1}/add/tea`), 'ls /srv'],
    run: {
      on: 'visitor', command: 'for name in ann ben cat dan eve fay; do curl -s http://shop.example/$name/add/tea; done',
      shows: /^(?:tea )+in the basket on (web\d)\n(?:(?:tea )+in the basket on \1\n){5}/m,
      after({text}) { const on = /on (web\d)/.exec(text); return on ? {text: `In your run, all six people reached ${on[1]}.`} : {}; },
    },
  },
  fix: {
    scene: basketShop({file: cookies(['a', 'b', 'c'], {balance: 'source'}), shoppers: true}), said,
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['curl -si http://shop.example/ben/add/tea', 'ls /srv'],
    file: {},
    async check({visitors, wrong}) {
      const {enough, silent, lost, only, missing} = await shopping({visitors});
      if (!enough || silent) return DOWN;
      if (lost) return '<p>Some visitors lose their basket now, because they do not come back to the server that has it. The cookie did that. Choose <strong>Undo all changes</strong>, and look for another line to change.</p>';
      if (only) return wrong ? `<p>Everybody still goes to ${only}. Which line chooses the server for a visitor who has no cookie yet, and what does it look at?</p>`
        : `<p>Everybody still goes to ${only}. The cookies work: they bring each visitor back. But each visitor had to be sent somewhere the first time. Look at step 3 again.</p>`;
      if (missing.length) return `<p>The office now uses more than one server, but no visitor went to ${missing.join(' or ')}. All three servers have to work.</p>`;
      return null;
    },
    answer: '<p>A new visitor has no cookie yet, so the line <code>balance</code> chooses the server, and here it still looks at the address. Change it:</p><pre class="code-block">  balance roundrobin</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'New visitors now go to the servers in turn, also when they share an address, and the cookie brings each one back.',
  },
});
