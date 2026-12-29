# Notes for chapter 1

## Tried in the guest

- There is no balancer yet, so visitor asks the web servers themselves. visitor has no way to 10.0.2.0/24 in the saved network. Each scene adds a route
  through lb, which only passes the packets on. The pictures leave this out.
- 1.1: two nginx programs run on web1, each with a file and a port of its own, because the lesson says that a port leads to a program.
- 1.3: a stopped web server refuses in about 3 ms (`curl` says `(7)`, and "Connection refused" only with `-v`). The silent server is made with an nft rule on
  lb that drops what goes to it. With `-m 3`, `curl` ends with `(28)` after 3001 ms. With the server's network card switched off, `curl` gave up only after
  67 s, and said `(7)`, the same number as for a refusal. The lesson shows refusals with `-v` for that reason.
- 1.4: HAProxy 2.6.12 without `mode` works in `tcp` mode (`show stat` says so), as its manual says. The page of statistics is at `/haproxy?stats`,
  about 20 KB of HTML. The check reads HAProxy's log, which goes to a file on lb through `socat`.
- After `nginx -s reload` the old nginx can still answer a visitor for a moment, and once that request was missing from the log that the check reads. So the
  scenes stop nginx, wait until its port is free, and start it.
- The part to fix takes 14 to 27 s to set up here. About 10 to 18 s of that is the guest's `lab-reset`, as in every chapter.
- Task: a server that takes the connection and closes it makes `curl` print `(52) Empty reply from server`. The manual of 7.88.1 has 52 in "EXIT CODES".

## Changed from the plan

- 1.2: the fix page has a friendly text and status 404, so the text alone does not show the fault.
- 1.4: "retries" was a candidate, but its entry in the manual does not give the default. `mode` and `stats uri` do.
- 1.4: `shared-manual.mjs` has a few entries of HAProxy's manual, word for word, with their licence (GPL 2 or later). They are on lb as a file, so that the
  lesson has something to search in the guest, also without a connection. When the Manuals panel has the whole manual, the text of 1.4 should say so.

## Not sure

- Part 2 of the task needs the manual of curl on the web. There is no copy in the course yet.
- The manual on curl.se is for the newest version, not 7.88.1.
- docs.haproxy.org could not be opened from where this was written. The address of the entry `mode` follows the anchors in Debian's package haproxy-doc.
