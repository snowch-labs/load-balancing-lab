# Notes on chapter 21

Tried and measured in the guest on 2026-12-29 with `tests/try.mjs`: HAProxy 2.6.12 and nginx 1.22.1.

## What was measured

| What | Result |
|---|---|
| nginx with three servers in `upstream` and nothing else, six requests | web1, web2, web3, web1, web2, web3 each time |
| All three ports wrong | 502 at once. nginx's log has `connect() failed (111: Connection refused)` for each server, then `no live upstreams` |
| One port wrong | no error: nginx takes the next server. So the fix of 21.1 has all three wrong |
| web2 stops, HAProxy's defaults | one visitor, and sometimes a second, waits 3.1 s and gets 503 |
| The same, nginx | no error and no wait |
| The same, HAProxy with `option redispatch` | no error and no wait: a refused connection goes to another server at once |
| web2's network cable out (`ip link set eth0 down`), 32 s, HAProxy | one visitor waits 8 s and gets 503, then nobody waits |
| The same, nginx | everybody gets a page; the 2nd and the 35th visitor waited 3.1 s |
| web2 answers 500, nginx | every third visitor gets it, until `proxy_next_upstream` names `http_500`. A `POST` goes to a second server only with `non_idempotent` |
| `ip_hash`, six people from 10.0.1.10 | all on web2. 10.0.1.77 and 10.0.1.200 too, because it uses three of the four numbers |
| HAProxy `cookie SERVER insert`, the same six | two on each server, and each comes back |
| A new file for `http-request return ... file` | HAProxy goes on with what it read at its start; nginx gives the new file at once |
| nginx starts while HAProxy has port 80 | `Address already in use`, and it gives up after 2.6 s |

## What the manuals say

- nginx: `health_check` is part of the commercial subscription. The directive `sticky` was too, before 1.29.6. `ip_hash` uses the first three octets of an
  IPv4 address. Defaults: `proxy_next_upstream error timeout`, `max_fails=1`, `fail_timeout=10s`, `proxy_connect_timeout 60s`.
- HAProxy: `balance` is `roundrobin` when a backend names none. The introduction (`intro.html` in Debian's haproxy-doc) says that HAProxy is not a static
  web server, because it opens no file once it has started.

## How the lessons differ from the plan

- **21.2, fix:** the plan was to choose the setting that gives the same result. HAProxy's `option redispatch` is chapter 6's fix already, so here nginx has the
  fault: web2 answers with 500, and nginx passes it on. So the example shows a weak side of HAProxy, and the fix one of nginx.
- **21.3:** the example is a job that only HAProxy does here (a cookie), and the fix is one that only nginx does (pictures from a folder). Both programs are
  prepared, and the learner reads the files, chooses and starts one. There is no editor, because it would show which file is the right one.
- **Task:** `error_page` is the setting that the course never teaches. nginx's `backup` was the other idea, but HAProxy has the same word, and it fits chapter 20.

## Left out

- nginx can also choose by a cookie that the shop itself sets (`hash $cookie_NAME`; tried, it works). It does not help at the first visit.
- nginx sends the name of the `upstream` as the host name, unless `proxy_set_header Host` says otherwise. The servers here do not look at it.
- nginx's module for TCP and UDP (`stream`) is not in the guest.

## Not sure

- What 21.3 says about Envoy and cloud balancers is general knowledge, and nothing in the guest shows it.
- The four jobs of 21.3 are a judgement. Other choices can be right too.
- 21.2 needs HAProxy's visitor to meet web2 before the check finds out. It did so in every run. The page says so when it does not.
- The check of 21.2 stops web3 and watches the visitors of the row as well as requests of its own. After one failure nginx leaves a server alone for ten
  seconds, so the error may come to either; a first version of the check missed it.
