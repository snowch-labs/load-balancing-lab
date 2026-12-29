// What the lessons of this chapter share: certificates that the guest makes when a scene is set up, and visitors who use HTTPS.

// A certificate authority of the lab's own signs one certificate for each entry of `issue`, {FILE: {name, days, key}}. days: -1 has
// expired already. key: the FILE whose private key this one shares. `put` says who gets what, always in /etc/lab:
// [['lb', 'shop.pem', ['shop.crt', 'shop.key']], ...]. The visitor gets the authority's certificate, ca.crt. The keys are
// elliptic-curve ones: an RSA key takes half a minute here.
export function certificates(issue, put) {
  const key = '-newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes', files = [...put, ['visitor', 'ca.crt', ['ca.crt']]];
  return [
    `mkdir -p /tmp/ca; cd /tmp/ca; openssl req -x509 ${key} -subj '/CN=Lab CA' -days 3650 -keyout ca.key -out ca.crt >/dev/null 2>&1`,
    ...Object.entries(issue).flatMap(([file, {name = 'shop.example', days = 90, key: same}]) => [
      `openssl req -new ${same ? `-key ${same}.key` : `${key} -keyout ${file}.key`} -subj /CN=${name} -out ${file}.csr >/dev/null 2>&1; echo subjectAltName=DNS:${name} > ext`,
      `openssl x509 -req -in ${file}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days ${days} -extfile ext -out ${file}.crt >/dev/null 2>&1`]),
    ...files.map(([host, file, parts]) => `cat ${parts.join(' ')} | on ${host} 'cat > /etc/lab/${file}'`),
    'cd /; rm -rf /tmp/ca',
  ].map(line => ['guest', line]);
}

// One visitor after another over HTTPS, who trusts the lab's authority and asks for each of `urls` in turn. When curl gives up,
// the reason stands in the place of the server's name, and `said` puts it into words below the row of visitors.
const SCRIPT = `#!/bin/bash
mkfifo /tmp/.pause.$$; exec 9<>/tmp/.pause.$$
while :; do
  for url in "$@"; do
    out=$(curl -sL --max-redirs 5 --max-time 10 --cacert /etc/lab/ca.crt -w '\\n%{http_code} %{time_total}' "$url"); end=$?
    last=\${out##*$'\\n'} page=\${out%$'\\n'*} code=\${last% *} s=\${last#* } who=-
    case $end in
      0) [ "$code" = 200 ] && who=\${page##* } who=\${who%$'\\n'};;
      35) who=https;;
      47) who=redirects;;
      60) who=certificate;;
      *) code=000;;
    esac
    s=\${s/./}
    printf '\\035V %s %s %s\\037' "$code" "\${who:--}" $((10#\${s:-0} / 1000)) > /dev/ttyS0
    read -r -t 0.3 -u 9
  done
done
`;
export const visitorsFile = {'visitor:/etc/lab/visitors': {text: SCRIPT, mode: '755'}};
export const visitorsCome = (...urls) => ['visitor', `setsid /etc/lab/visitors ${urls.join(' ')} </dev/null >/dev/null 2>&1 &`];

// The file that HAProxy's `bind` line names after `crt`.
export const crtOf = text => /^[ \t]*bind\s[^#\n]*?\scrt[ \t]+([^\s#]+)/m.exec(text)?.[1];

const REASONS = {https: 'error, the balancer does not speak HTTPS', redirects: 'error, too many redirects', certificate: 'error, the certificate was refused'};
export const said = ({code, server}) => code === '200' ? `a page from ${server}` : REASONS[server] ?? (code === '000' ? 'no answer from the balancer' : `error ${code}`);
