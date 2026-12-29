# The project of Part 3: One balancer for three kinds of service

An optional project at the end of Part 3, in five steps on one shop. The balancer, lb, takes on three kinds of service in turn: the
shop's web pages by HTTPS, which must know the visitor's address; baskets, which must stay with the visitor or be shared; and Redis,
which is not HTTP and keeps its connections open. Every number below was measured in the guest (HAProxy 2.6.12, Redis 7.0.15, curl
7.88.1, OpenSSL 3.0), with `tests/try.mjs` and then with the page itself.

**Relies on:** chapters 12 to 15, and 4 and 8 from the parts before. One word comes from HAProxy's manual, section 5.2, which step 5's
hint names. The steps' texts name no lesson; their closed hints do.

## Summary

| Step | What the learner does | Ideas from | What is in the way |
|---|---|---|---|
| 1. The shop by HTTPS | Makes one file of the certificate and key, binds 443 with `ssl crt`, and writes the visitor's address into `X-Real-IP` | 12.1, 12.3, 4.2 | Plain HTTP only; the key is in a file of its own; `add-header` would let a visitor's own header win |
| 2. Keep each basket | Lets the balancer add a cookie with a value for each server | 14.1, 14.2, 12.1 | Baskets on each server's disk; all visitors share one address, so `balance source` sends them all to one server |
| 3. Baskets in Redis | Writes a part for Redis on port 6379, in `mode tcp`, with a check for `role:master` | 14.3, 4.1, 15.1, 15.4 | Nothing listens on 10.0.2.1:6379; `mode http` comes from `defaults`; two of three servers are copies |
| 4. Packers that wait | Gives the part for Redis time limits of its own | 15.3, 13.3 | `timeout server 5s` from `defaults` cuts a packer that is quiet for 10 s |
| 5. A new primary | Adds `on-marked-down shutdown-sessions`, reloads, and lets the packers connect again | 15.2, 15.4, 8.3, manual 5.2 | web2 is the primary now; the packers' open connections stay on web1, which answers READONLY |

## The shop

- **The web servers** run a bash script behind socat on port 80, as in chapter 14, in place of nginx. It answers `/` with a page that
  names the visitor's address, `/staff` only for 10.0.1.53 (the host `dns`, as in 12.3), and `/NAME/add/THING` and `/NAME/pay`. It reads the
  address in `X-Real-IP`, the first one when there are two, as nginx does; without it, it names the address that connected, 10.0.2.1. Baskets
  are in `/srv` or, from step 3, in Redis at 10.0.2.1:6379. Paying also puts an order in the list `orders`.
- **The visitors** use curl by HTTPS with the lab's own authority and a cookie jar. In step 1 they look at the first page; from step 2 they
  put tea in a basket and pay (`/etc/lab/visiting`, which the begin of step 2 changes). The row says "a page from" or "paid on" by the step
  that the bench stands in.
- **The certificate** is made when the scene is set up (ECDSA, as in chapter 12): `shop.crt` and `shop.key` on lb, the authority's certificate
  on visitor and dns. No key is in the repository.
- **Redis** runs on web1, web2 and web3 from step 3: web1 the primary, the others copies (as in 15.4).
- **The packers** (step 4) are two scripts on `inside`. Each keeps one connection through the balancer and asks every 10 s for up to 20
  orders (`redis-cli -r -1 -i 10 lpop orders 20`). When the connection ends, a packer waits 10 s and connects again. They log to
  `/var/log/packer.log`.

## Step 1: The shop by HTTPS

Start: `shop()` on port 80, the certificate and key in two files. The visitors ask for `https://shop.example/`.

Check, in order: the file passes `haproxy -c` (else: no certificate, or no key, in the file that `crt` names; a refused file leaves the old
balancer running, so this comes first); the balancer runs; a visitor gets the first page by HTTPS (curl's exit 7: nobody on 443, or the file
was not reloaded; 35: not HTTPS; 60: the certificate); the page names 10.0.1.10 and not 10.0.2.1; with `X-Real-IP: 10.0.1.53` written by the
visitor it still names 10.0.1.10 (with `add-header` and a wrong Check: the hint about adding and replacing); dns gets `/staff`; the row is all 200.

Measured: before the fix, `curl https://…` ends with 7. With `add-header`, the forged header wins: `/staff` answers the visitor. With
`set-header`, and with `del-header` and then `add-header`, it does not. In `mode tcp` with `ssl` the pages work, and the address is the balancer's.

## Step 2: Keep each basket

Begin: the visitors buy. Without a cookie every visitor gets 404 at the till (tried: five of five). With `balance source` all go to web1.
With `cookie SRV insert` and a value for each server, all pay, on all three servers.

## Step 3: Baskets in Redis

Begin: Redis starts with copies, and the web servers' `shop.conf` names 10.0.2.1. Check: first it waits up to 25 s for the balancer's
checks, because just after a reload the new HAProxy takes every server as ready (the first test run failed on this). Then a basket begins
on each server and is paid on the next, by their own addresses, so the cookie does not help.

| Tried | Result |
|---|---|
| No part on 6379 | `redis-cli` cannot connect; the shop answers 500 |
| A part without `mode tcp` | it is in `mode http` from `defaults`; redis-cli gets no PONG; every basket 500 |
| `mode tcp`, plain `check` | web2 and web3 are UP; two of three writes get READONLY |
| with `tcp-check expect string role:master` | web1 UP, web2 and web3 `DOWN, L7TOUT` within 5 s; every basket is saved and paid on another server |

redis-cli ends with 0 also after READONLY, so the shop reads its answer.

## Step 4: Packers that wait

Check: Check opens its own waiting connection from inside and reads from `show sess` how long each side may stay quiet; both must be 50 s or
55 s or more ("about a minute" in the text). Only a session that was not there before Check connected counts: the packers' sessions come from inside too. Before the fix the packers' log shows "Error: Server closed the connection" for each
packer every 15 s or so. `timeout server 5s` from `defaults` ends the quiet connection first.

## Step 5: A new primary

Begin: web2 becomes the primary (`replicaof no one`), web1 and web3 its copies.

| Tried | Result |
|---|---|
| A connection blocked in `blpop` when its server becomes a copy | Redis 7 answers UNBLOCKED and closes it. That is why the packers poll with `lpop` and do not block |
| A connection that polls with `lpop` | it stays on web1 and gets READONLY every 10 s, for good; orders pile up on web2 |
| `blpop` on a copy | READONLY at once |
| `on-marked-down shutdown-sessions` and a reload | the stuck connections stay with the old HAProxy, which has no such setting (lesson 8.3) |
| then `pkill redis-cli` on inside | the packers connect again after 10 s, to web2, and take the orders |
| then another server becomes the primary | the check marks the old one down within about 6 s, HAProxy ends the connections, and the packers follow |

Check: it finds the primary, starts a program of its own that polls through the balancer, makes the next server the primary, and waits up to 25 s
until that program no longer gets READONLY. Then it puts an order of its own at the head of the list (`lpush`: after some minutes of visitors, hundreds of orders can wait behind the tail) and waits up to 25 s for a packer (each polls every 10 s, and waits 10 s after a lost connection) to log it.

## Left out

- DNS over UDP (chapter 17) and storage (chapter 16): IPVS and keepalived have a file of their own, and the project keeps one file, the
  balancer's. Redis stands for the services whose connections last.
- HTTP/2 (chapter 13) is used only for its idea of a part with limits of its own.

## Not sure

- Step 5 asks the learner to notice that a reload leaves the stuck connections with the old HAProxy. The third hint and the answer say it.
- Step 4 does not check that the shop's own limits stay short; the answer and the passed text say why they should.

## Right ways that the test tries

| Step | Ways |
|---|---|
| 1 | `set-header`; `del-header` and then `add-header` |
| 2 | `cookie SRV insert` with values `w1` to `w3`; another cookie name, other values and `balance leastconn` |
| 3 | one `listen` part; a `frontend` on 10.0.2.1:6379 with a `backend` and `default-server check` |
| 4 | limits in the part for Redis; limits of an hour in `defaults` (it passes, and the passed text says why the part of its own is better) |
| 5 | `default-server on-marked-down shutdown-sessions` and `pkill redis-cli` on inside; the setting on each server line, and `kill` of the old HAProxy |

## Test runs

With the final code, on a machine shared with other agents (load average 13 to 23 on 4 cores): `node tests/lesson.mjs p3 phone` passed in
full twice, and `node tests/lesson.mjs p3 phone slow` passed once. In `node tests/lesson.mjs p3` the wide run failed once in step 3, where
the test waited more than 90 s for HAProxy's reload while visits took 17 to 39 s. Earlier runs on the same machine taught the checks to wait
for the new balancer's health checks, and to watch only a few visitors.

## After the review

- Step 3 tells a check that never passes (all three servers down, for example `role:primary`) from a part in `mode http`, which answers a
  Redis `PING` sent with socat with `HTTP/`. The test has the first as a wrong answer.
- Steps 4 and 5 say "choose Reload" when the file is newer than `/run/haproxy.pid`, which each start and reload writes.
- Steps 3 and 4 also ask whether the first page still names 10.0.1.10.
- Step 5's scene and begin wait until both packers' sessions are on web1 before web2 becomes the primary. The test puts 400 orders in the list
  before the packers connect again.
