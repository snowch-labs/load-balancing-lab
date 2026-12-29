// The task of chapter 14. Three things are wrong: new visitors are chosen by address, the line `cookie … insert` is missing, and
// web3's line is a copy of web2's, with the same value: HAProxy sends the visitors of web3 back to web2, the first with this value.
import { mountTask } from '../../lesson.mjs';
import { basketShop, cookies, shopping, said, DOWN } from './shared.mjs';

mountTask({
  fix: {
    scene: basketShop({file: cookies(['a', 'b', 'b'], {balance: 'source', line: ''}), shoppers: true}), said,
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['curl -si http://shop.example/ben/add/tea', 'ls /srv'],
    file: {},
    async check({visitors, text, wrong}) {
      const {enough, silent, lost, only, missing} = await shopping({visitors});
      if (!enough || silent) return DOWN;
      if (lost) {
        if (!/^\s*cookie\s/m.test(text)) return '<p>The office is no longer on one server, but baskets get lost: visitors do not come back to the server that has theirs. The server lines have values for a cookie. Which line is missing that adds the cookie?</p>';
        return wrong > 1 ? '<p>Some baskets still get lost. Compare the values at the ends of the three server lines.</p>'
          : '<p>Some baskets still get lost. Watch the row: does each of the three servers take money? What does the cookie of a visitor on web3 say?</p>';
      }
      if (only) return `<p>Everybody goes to ${only}. These visitors all have the same address. Which line makes the balancer look at it?</p>`;
      if (missing.length) return `<p>No basket gets lost now, but no visitor went to ${missing.join(' or ')}. The new server has to work too.</p>`;
      return null;
    },
    answer: '<p>New visitors have to go to the servers in turn, the balancer has to add the cookie, and web3 needs a value of its own:</p><pre class="code-block">backend servers\n  balance roundrobin\n  cookie SRV insert\n  default-server check\n  server web1 web1:80 cookie a\n  server web2 web2:80 cookie b\n  server web3 web3:80 cookie c</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The office now uses all three servers, and a cookie brings each visitor back to the server with the basket.',
  },
  question: {
    accept: /^(?:cookie \S+ insert )?maxidle (?:30m|1800s?|1800000ms)$/,
    replies: [
      [/maxlife/, '<p>The option <code>maxlife</code> counts from the first visit, also when the cookie is in use. Look for the option next to it, which counts from the last use.</p>'],
      [/^maxidle$/, '<p>That is the right word. It needs a time after it: 30 minutes, written as HAProxy writes times.</p>'],
      [/maxidle/, '<p>The word is right, but the time is not 30 minutes. A number alone counts as seconds. HAProxy also takes a letter for the unit, straight after the number.</p>'],
    ],
    other: '<p>That is not it. In the part about <code>cookie</code>, read the list of options near its end, and look for the ones that set a time.</p>',
    answer: '<p>The option is <code>maxidle</code>, with the time after it:</p><pre class="code-block">cookie SRV insert maxidle 30m</pre>',
    right: '<strong>Right.</strong> HAProxy writes the time into the cookie, and ignores the cookie when it has not been used for 30 minutes. It then chooses a server again. In this shop that visitor would also lose the basket, so choose a time that is long enough.',
  },
});
