// What the pages of chapter 19 share: the rule file for nft, and how the visitors reach 10.0.9.1, which no host has.
export const PATH = '/etc/lab/nftables.conf';

// The rule file. servers: [address, port] for the numbers 0, 1, 2.
export const rules = (servers = [11, 12, 13].map(n => ['10.0.2.' + n, 80])) => `# Take away the old rules first.
table ip shop
delete table ip shop

table ip shop {
  chain visitors {
    type nat hook prerouting priority dstnat;
    ip daddr 10.0.9.1 tcp dport 80 \\
    dnat to numgen inc mod ${servers.length} map {
${servers.map(([address, port], i) => `      ${i} : ${address} . ${port}`).join(',\n')}
    }
  }
}
`;
export const file = {host: 'lb', path: PATH, name: 'balancer', test: `nft -c -f ${PATH}`, reload: `nft -f ${PATH}`, keys: true};

// A visitor who gets no answer gives up after about 3 s. Linux's usual 6 repeats would take more than two minutes.
export const impatient = ['visitor', 'sysctl -w net.ipv4.tcp_syn_retries=1'];
export const service = [impatient, ['visitor', 'ip route replace 10.0.9.1 via 10.0.1.1'], ['lb', `nft -f ${PATH}`]];

// The next visitors, without the first two: they may have come before the last change.
export const next = async visitors => (await visitors(8, 45000)).slice(2);
export const good = list => list.length === 6 && list.every(v => v.code === '200');

// A number that the counter gives and the map does not have: the rule lets that packet pass, and lb says "net unreachable". The
// visitor's Linux tries again after a second. The rule gives the new try the next number, so the page comes 1 s late.
export const late = (list, rule) => {
  const count = +(/\bmod (\d+)/.exec(rule)?.[1] ?? 0), named = [...(/\bmap \{([^}]*)\}/.exec(rule)?.[1] ?? '').matchAll(/(\d+) : /g)].map(m => +m[1]);
  return list.some(v => v.ms >= 900) && Array.from({length: Math.min(count, 100)}, (_, i) => i).some(i => !named.includes(i));
};
export const lateHint = 'The counter still gives a number that has no server in the map. A visitor who gets it waits a second longer, until the next try gets another number.';
