// What the pages of this chapter share: the small S3 store, an NFS server, and nginx as a balancer and as a web server with files.

// The store: bash behind socat. Checked with the worked example in Amazon's documentation (notes.md).
const S3 = `#!/bin/bash
# A small store that speaks a part of S3, for this lab: socat starts it for each connection.
# It answers GET, HEAD and PUT for one key, and checks AWS signature version 4 as Amazon's rules say.
# Left out: buckets of their own, lists, signed links and other queries, uploads in parts, HTTPS.
. /etc/lab/key          # KEY and SECRET
files=\${FILES:-/srv/store} host='' body='' LC_ALL=C
declare -A head

answer() {  # answer STATUS CODE MESSAGE [REQUEST]: an error, in S3's form. REQUEST: what the store used for the signature
  local n=$'\\n' more=''; [ "$4" ] && more="<CanonicalRequest>$4</CanonicalRequest>$n"
  local text="<Error>$n<Code>$2</Code>$n<Message>$3</Message>$n$more</Error>"
  printf 'HTTP/1.1 %s\\r\\nContent-Type: application/xml\\r\\nContent-Length: %d\\r\\nConnection: close\\r\\n\\r\\n' "$1" $((\${#text} + 1))
  [ "$method" = HEAD ] || echo "$text"
  rm -f "$body"
  exit
}
sha() { sha256sum | cut -d' ' -f1; }
hmac() { printf %s "$2" | openssl dgst -sha256 -mac HMAC -macopt "hexkey:$1" | sed 's/.* //'; }
hex() { printf %s "$1" | od -An -v -tx1 | tr -d ' \\n'; }

# The request: its first line, its headers and its body
read -r method path _ || exit
while IFS= read -r line; do
  line=\${line%$'\\r'}; [ "$line" ] || break
  name=\${line%%:*}; read -r value <<< "\${line#*:}"; head[\${name,,}]=$value
done
size=\${head[content-length]:-0}
[ "\${head[expect]}" ] && printf 'HTTP/1.1 100 Continue\\r\\n\\r\\n'
body=$(mktemp /tmp/s3.XXXXXX); [ "$size" -gt 0 ] && head -c "$size" > "$body"
[[ $path == *\\?* ]] && answer '501 Not Implemented' NotImplemented 'This small store knows no queries.'

# The signature: work it out again from what arrived, and compare
[[ \${head[authorization]} =~ ^AWS4-HMAC-SHA256\\ Credential=([^/]+)/([0-9]+)/([a-z0-9-]+)/s3/aws4_request,\\ *SignedHeaders=([^,]+),\\ *Signature=([0-9a-f]+)$ ]] ||
  answer '403 Forbidden' AccessDenied 'The request is not signed.'
id=\${BASH_REMATCH[1]} day=\${BASH_REMATCH[2]} region=\${BASH_REMATCH[3]} signed=\${BASH_REMATCH[4]} signature=\${BASH_REMATCH[5]} at=\${head[x-amz-date]}
[ "$id" = "$KEY" ] || answer '403 Forbidden' InvalidAccessKeyId 'This store does not know the key.'
then=$(date -ud "\${at:0:4}-\${at:4:2}-\${at:6:2} \${at:9:2}:\${at:11:2}:\${at:13:2}" +%s 2>/dev/null) now=\${NOW:-$(date +%s)}
[ "$then" ] && [ "\${at:0:8}" = "$day" ] && ((now - then < 900 && then - now < 900)) || answer '403 Forbidden' RequestTimeTooSkewed 'The time in the request is too far from the time of the store.'
[[ ";$signed;" == *";host;"* ]] || answer '403 Forbidden' AccessDenied 'The name of the host is not signed.'
sum=$(sha < "$body") said=\${head[x-amz-content-sha256]:-$sum}
[ "$said" = "$sum" ] || [ "$said" = UNSIGNED-PAYLOAD ] || answer '400 Bad Request' XAmzContentSHA256Mismatch 'The content is not the content that was signed.'
request="$method"$'\\n'"$path"$'\\n\\n'
for name in \${signed//;/ }; do request+="$name:\${head[$name]}"$'\\n'; done
request+=$'\\n'"$signed"$'\\n'"$said"
text="AWS4-HMAC-SHA256"$'\\n'"$at"$'\\n'"$day/$region/s3/aws4_request"$'\\n'"$(printf %s "$request" | sha)"
kept=/tmp/key-$day-$region      # the key for signing is the same all day
if [ -s "$kept" ]; then k=$(< "$kept"); else
  k=$(hmac "$(hex "AWS4$SECRET")" "$day"); k=$(hmac "$k" "$region"); k=$(hmac "$k" s3); k=$(hmac "$k" aws4_request); echo "$k" > "$kept"
fi
[ "$(hmac "$k" "$text")" = "$signature" ] || answer '403 Forbidden' SignatureDoesNotMatch 'The signature does not match the request that arrived.' "$request"

# The file
[[ $path =~ ^/[A-Za-z0-9._/-]+$ && $path != *..* && $path != */ ]] || answer '400 Bad Request' InvalidURI 'This small store takes only plain names.'
if [ "$method" = PUT ]; then
  mkdir -p "$files\${path%/*}" && mv "$body" "$files$path" || answer '500 Internal Server Error' InternalError 'The file could not be kept.'
  printf 'HTTP/1.1 200 OK\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n'
elif [ "$method" = GET ] || [ "$method" = HEAD ]; then
  [ -f "$files$path" ] || answer '404 Not Found' NoSuchKey 'There is no such file.'
  printf 'HTTP/1.1 200 OK\\r\\nContent-Length: %d\\r\\nConnection: close\\r\\n\\r\\n' "$(stat -c %s "$files$path")"
  [ "$method" = HEAD ] || cat "$files$path"
else answer '405 Method Not Allowed' MethodNotAllowed 'This small store knows GET, HEAD and PUT.'; fi
rm -f "$body"
`;
export const KEY = 'shop', SECRET = 'blue-teapot';
export const store = (host, files = {}) => ({
  files: {[`${host}:/etc/lab/s3`]: {text: S3, mode: '755'}, [`${host}:/etc/lab/key`]: `KEY=${KEY}\nSECRET=${SECRET}\n`,
    ...Object.fromEntries(Object.entries(files).map(([path, text]) => [`${host}:/srv/store${path}`, text]))},
  start: [host, 'mkdir -p /srv/store; setsid socat TCP-LISTEN:9000,reuseaddr,fork EXEC:/etc/lab/s3 </dev/null >/dev/null 2>&1 &'],
});
export const curl = `curl -s --aws-sigv4 aws:amz:us-east-1:s3 --user ${KEY}:${SECRET}`;

// NFS 4 from the kernel's own server. The folder is on a tmpfs, because the kernel cannot export the overlay below /.
// v4_end_grace: no client has anything to claim back, so nobody has to wait for the end of the grace period.
// leases-enable: without it no client may keep a file that it has read (a delegation), so each read asks the server.
export const START = {web1: 'rpc.nfsd -N 3 -H 10.0.2.11 1', web2: 'rpc.nfsd -N 3 -H 10.0.2.12 1', inside: 'rpc.nfsd -N 3 -H 10.0.2.50 1'};
export const nfs = host => [host, `exportfs -ua; mkdir -p /run/files; chmod 777 /run/files; mount -t nfsd nfsd /proc/fs/nfsd; echo 0 > /proc/fs/nfsd/threads
echo 10 > /proc/fs/nfsd/nfsv4leasetime; echo 10 > /proc/fs/nfsd/nfsv4gracetime; echo 0 > /proc/sys/fs/leases-enable
exportfs -i -o rw,fsid=0,no_root_squash,no_subtree_check,insecure '*:/run/files'; rpc.mountd -N 2 -N 3; ${START[host]}; echo Y > /proc/fs/nfsd/v4_end_grace`];

const TOP = `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
`;
// nginx: http has the lines inside its http block.
export const nginx = http => `${TOP}http {
  access_log /var/log/nginx/access.log;
${http}}
`;
// nginx again after its file was changed, also when it did not run.
export const restart = host => [host, 'nginx -s stop; i=0; while [ -e /run/nginx.pid ] && [ $i -lt 50 ]; do sleep 0.1; i=$((i + 1)); done; nginx'];
