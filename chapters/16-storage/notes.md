# Notes on chapter 16

Tried in the guest on 2026-12-28 and 29: HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1, Linux 6.1 with its own NFS server, nfs-utils 2.6.2.

## The small S3 store (`shared.mjs`)

- Bash behind socat, about 80 lines. It works out AWS signature version 4 with sha256sum and openssl, and answers GET, HEAD and PUT.
- Checked against the worked example "GET Object" in Amazon's page on the Authorization header: the published signature is accepted,
  one changed digit is refused, and so is another host name. In the guest: a right key gives the file; a wrong secret and a changed name give
  `SignatureDoesNotMatch`; an unknown key gives `InvalidAccessKeyId`; no signature gives `AccessDenied`.
- An upload is checked against `x-amz-content-sha256`. S3 always asks for that header. This store also takes a request without it, and
  works the sum out from what arrived, because curl 7.88.1 does not send it. curl signs an upload without the header as if it were empty, so the task's
  script gives it.
- Left out: buckets, lists, signed links and other queries, uploads in parts, HTTPS. A query gets `NotImplemented`.
- The first signed request took 2 to 3.5 s, because openssl starts five times. The key for signing is kept for the day, as Amazon's rules allow.

## What was measured

- 16.1: nginx sends `10.0.2.11:9000` as Host by default. With `$http_host` the file comes back.
- At half speed a signed request can take more than 5 s, so HAProxy waits up to 40 s in 16.1, and the task asks for its photo only twice: with two stores in
  turn, that still meets both.
- 16.2: nginx refused 2 MB with 413, and web1's log had no line. A limit inside `location` counts before the one of `server`.
- 16.3: after web1's NFS server had stopped, the visitor was on web2 in under a second in one run (about 4 s in Network Lab). The file was not there. With only
  web1 in the list, reading waited, and gave the file about 22 s after the server was back, 10 s of which was the grace period. The pages end that period at once.
- 16.3: an NFS server may let a client keep a file that it has read (a delegation). Then the visitor went on reading its order from its own memory, with web1
  off, until it listed the folder. The lab turns this off (`fs.leases-enable`), so that each read asks the server. The lesson does not say it.
- 16.4: a file that web1 took was given out by all three.
- An NFS client whose server is stopped first makes the reset wait for more than 30 s. The scenes unmount first (`leave`).

## Changed from the plan

- 16.2 is about the limit on size only. Limits on time would be a second idea. That a signed link lets the visitor go straight to the store is one sentence, not a
  run, because the small store has no signed links.
- 16.4 was "choose for three kinds of files". The three kinds are a short list in the explanation, and the fix is a server that keeps the files in its own
  folder, because that can be checked by what happens.
- The files in 16.2 and 16.4 are kept by nginx's own `dav_methods`, not by the store, so that these lessons need no signatures.

## Not sure

- The links into Amazon's, HAProxy's and nginx's manuals could not be opened from here. nginx's text was read in its source, github.com/nginx/nginx.org.
- An NFS client can remember for a while that a file was not there. The check of 16.4 uses new names, so it does not meet this, and the lesson does not say it.
- A real shop would mount the shared folder from a machine with a spare. The lesson says only that all servers now depend on it.
