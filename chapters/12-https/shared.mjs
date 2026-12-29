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

// One visitor after another over HTTPS, who trusts the lab's authority and asks for each of `urls` in turn. The row of visitors
// shows "error with the certificate" when curl refuses it (60), and so on; \240 is a space that does not end the word.
const SCRIPT = `#!/bin/bash
mkfifo /tmp/.pause.$$; exec 9<>/tmp/.pause.$$
while :; do
  for url in "$@"; do
    out=$(curl -sL --max-redirs 5 --max-time 10 --cacert /etc/lab/ca.crt -w '\\n%{http_code} %{time_total}' "$url"); end=$?
    last=\${out##*$'\\n'} page=\${out%$'\\n'*} code=\${last% *} s=\${last#* } who=-
    case $end in
      0) [ "$code" = 200 ] && who=\${page##* } who=\${who%$'\\n'};;
      35) code=$'with\\240HTTPS';;
      47) code=$'from\\240too\\240many\\240redirects';;
      60) code=$'with\\240the\\240certificate';;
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
