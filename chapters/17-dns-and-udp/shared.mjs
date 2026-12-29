// What the pages of this chapter share: name servers (dnsmasq) on web1 to web3, and visitors who ask a question over UDP.
export const START = 'dnsmasq --no-resolv --no-hosts --addn-hosts=/etc/lab/names --user=root --pid-file=/run/dnsmasq.pid';
export const PID = '$(cat /run/dnsmasq.pid)';
const SERVERS = {web1: '10.0.2.11', web2: '10.0.2.12', web3: '10.0.2.13'};

// The commands that make lb share a service. kind: -u or -t.
export const sharing = kind => `ipvsadm -C
ipvsadm -A ${kind} 10.0.1.1:53 -s rr
${Object.values(SERVERS).map(address => `ipvsadm -a ${kind} 10.0.1.1:53 -r ${address} -m\n`).join('')}`;

// keepalived's file. check: the lines of the check in each server's part.
export const keepalived = ({servers = Object.keys(SERVERS), protocol = 'UDP', check}) => `virtual_server 10.0.1.1 53 {
  protocol ${protocol}
  lvs_sched rr
  lvs_method NAT
  delay_loop 2
  connect_timeout 1
  retry 1
  delay_before_retry 1
${servers.map(name => `
  real_server ${SERVERS[name]} 53 {
${check.map(line => `    ${line}\n`).join('')}  }
`).join('')}}
`;
export const KEEPALIVED = {host: 'lb', path: '/etc/keepalived/keepalived.conf', name: 'balancer',
  test: 'keepalived -t -f /etc/keepalived/keepalived.conf', reload: 'kill -HUP $(cat /run/keepalived.pid)'};
export const KEEPALIVED_START = 'keepalived -C -p /run/keepalived.pid';
// The scene is ready when IPVS has the last server, and two seconds later: a reload that comes while keepalived still starts is lost.
export const keepalivedRuns = last => ['lb', `ipvsadm -Ln | grep -q ${SERVERS[last]} && sleep 2`];

// One visitor after another asks lb for the address of a name. For who.example each server gives its own
// address, so the row web1 stands for the answer 10.0.2.11. With OLD and NEW, the rows are old and new.
export const ASK = `#!/bin/bash
# ask NAME [OLD NEW]: prints a line for the page after each answer
mkfifo /tmp/.pause; exec 9<>/tmp/.pause
while :; do
  a=\${EPOCHREALTIME/./} code=000 who=-
  out=$(nslookup -type=a -timeout=2 -retry=1 $1 10.0.1.1 2>/dev/null)
  case $out in *Name:*Address:*) code=200 who=\${out##*Address: };; esac
  b=\${EPOCHREALTIME/./}
  case $who in $2) who=old;; $3) who=new;; esac
  printf '\\035V %s %s %s\\037' $code \${who/#10.0.2.1/web} $(((b - a) / 1000)) > /dev/ttyS0
  read -r -t 0.4 -u 9
done
`;
export const askers = (name, addresses = []) => ['visitor', `setsid /etc/lab/ask ${[name, ...addresses].join(' ')} </dev/null >/dev/null 2>&1 &`];
export const said = ({code, server}) => code === '200' ? `an answer from ${server}` : 'no answer';
export const saidAddress = (old, now) => ({code, server}) => code === '200' ? `the ${server} address, ${server === 'new' ? now : old}` : 'no answer';

// What lb shares now: {UDP: ['web1', …], TCP: […], text}. A kind without a service on port 53 is left out.
export async function shared(on) {
  const {text} = await on('lb', 'ipvsadm -Ln'), found = {text};
  for (const part of text.split(/^(?=TCP|UDP|FWM)/m)) {
    const kind = /^(TCP|UDP) +10\.0\.1\.1:53 /.exec(part)?.[1];
    if (kind) found[kind] = Object.keys(SERVERS).filter(name => part.includes(`-> ${SERVERS[name]}:53 `));
  }
  return found;
}
// The address that a host gets for a name from the server at an address, or '' without an answer.
export async function answer(on, host, name, server) {
  const {text} = await on(host, `nslookup -type=a -timeout=2 -retry=1 ${name} ${SERVERS[server] ?? server}`);
  return /Name:[^]*Address: ([\d.]+)/.exec(text)?.[1] ?? '';
}
