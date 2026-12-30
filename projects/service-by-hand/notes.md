# The project of Part 4: A Service by hand

An optional project at the end of Part 4, in four steps on one shop. The visitors ask 10.0.9.1, an address that no machine has. On lb a
rule in the kernel (nftables) sends their connections to the web servers, as kube-proxy does for a Kubernetes Service. Kubernetes itself
is not in the guest; the project builds the idea with the course's own tools. Every number below was measured in the guest with
`tests/try.mjs` (Linux 6.1, nft 1.0.6, HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1).

**Relies on:** chapters 18 to 21, HAProxy's checks and `option redispatch` (chapter 6), and one section of nft's manual (hash expressions).

## Summary

| Step | What the learner does | Ideas from | What is in the way |
|---|---|---|---|
| 1. One address for the shop | Gives the rule all three servers with their ports, and mends a way back | 19.1, 19.2, 19.3 | The map has web1 and web2:80 only (web2 listens at 8080), `mod 2`; web3's default route leads to lb2 |
| 2. Servers that come and go | Mends the program that writes the rule every second | 18.3, 19.3 | It asks `/alive`, not `/ready`; its counter is always `mod 3` |
| 3. Each person on their server | Calculates the number from the sender's address, with a seed | task 19 (jhash), 20.2 (the same sum gives the same server), 18.2 (the list changes) | `numgen` counts; `jhash` without a seed gets a new random seed with each new rule |
| 4. The kernel or a program? | Decides that HAProxy does the job, starts it, and points 10.0.9.1 at it | 21.2, 21.3, 19.2, 6.4 | One office behind one address: the kernel can only hash the address |

## The shop

- The file is `/etc/lab/service` on lb, the **Service**: a shell program. Its test is `sh -n`; Reload (`/etc/lab/restart`) stops the program
  that runs, starts the file again in the background and shows what it printed in its first three seconds. nft prints only errors, so any
  output fails the reload. In step 1 the file is a heredoc with the rule and ends at once; from step 2 it is a loop. One file for the whole
  project was needed because the engine has one editor (see "Engine").
- Web servers: nginx with `/alive` (always 200) and every other page 503 until `/srv/ready` exists. web2 listens at 8080 in every step.
- Visitors: `/etc/lab/visit` on visitor, a bash loop that picks a person of `/etc/lab/people` at random and visits with
  `curl --interface ADDRESS` and a cookie jar per person.
- `/etc/lab/ask` lets each person visit once, and prints name, address, status and server. The checks of steps 3 and 4 use it rather than
  the row of visitors, so that they know who got which server. It runs one curl for each person, all at once, to be quick on a busy machine.
  One curl for all, with `--next`, was quicker, but it shares one set of cookies between the visits, and under HAProxy the whole office came
  to one server. It also keeps cookie jars of its own: when it shared them with the visitors, a jar read while the visitors wrote it lost its
  cookie, and in one run of step 4 a person moved to another server under HAProxy.
- `tcp_syn_retries=1` on visitor, as in chapter 19: a lost answer fails after 3 s.

## Step 1: One address for the shop

Faults: the map names `10.0.2.12 . 80`, and web2 listens at 8080; web3 is not in the map; web3's default route leads to 10.0.2.2.
Done when every visitor gets a page and all three answer. Step 1 judges "all three answer" from six visitors, and watches up to 14 more when a server is missing, so that `numgen random`
(the way kube-proxy chooses, lesson 19.2) passes too: with 20 visitors it misses a server in about 1 Check in 1000. Check refuses a web2 moved back to 80 (the text says it stays at 8080, because
the program of step 2 names 8080).

Hints after a wrong Check, in order: web2 not at 8080; no rule; numbers without a server (`gaps`); every page but fewer than three servers;
then by how visitors failed. Quick failures (< 2 s): if a server of the map does not listen at its port, the hint says so (named after a first
wrong Check), else a general one. Slow failures (>= 2 s): if a server of the map has no route back via 10.0.2.1 (`ip route get 10.0.1.10`), the
hint says so, else "nothing answers where the rule sends them". Both: "two kinds of failure".

Measured: the start gives every second visitor a refusal in a few ms. With web3 in the map and its route to lb2, every third visitor fails
after 3.0 s. A number without a server (`mod 3` with two lines): curl fails at once (lb: net unreachable), unlike chapter 19's bash visitors,
which got a page 1 s late. So this project's hints call that "turned away at once".

## Step 2: Servers that come and go

The program reads its list of servers line by line (`while read -r address port`), so that it needs no shell syntax beyond
what chapter 18's list keeper showed and one comment. The two faults stand on plain lines: `page=/alive` and `mod 3`.

`begin` replaces the Service with the program (a colleague's) and restarts it. Faults: `page=/alive`; `numgen inc mod 3` whatever the count.
Check: stops nginx on web3, waits 3 s, the next four visitors (after one that may be on its way) must all get a page; starts web3 without
`/srv/ready`, waits 2.5 s, four visitors must all get a page (the counter takes the numbers in turn, so three in a row meet each number); touches `/srv/ready`, and web3 must answer within 20 s. It always leaves web3
running and ready.

Measured: a stopped server leaves the rule within about 1.5 s. With `/alive`, a loading web3 is back in the rule within a second and its
visitors get 503. With `mod 3` and two servers, every third visitor is turned away.

## Step 3: Each person on their server

`begin` gives the visitor eight addresses, 10.0.1.21 to 10.0.1.28, one per person. Check: two rounds of `ask` must give each person the
same server, and at least two servers; then web3 is made not ready and must leave the rule within 15 s; it comes back;
a third round must give each person the server of the first.

**Measured, the point of the step:** `jhash ip saddr mod 3` without `seed` gave a different mapping each time the same rule was loaded
again (row 1 and row 2 of 26 addresses differed in most places). With `seed 7` the mapping was the same after loading again, and after 3 → 2 → 3
servers. nft lists the rule as `seed 0x7`. The manual says only that seed is "an init value used as seed in the hashing function"; it does
not say that one is chosen at random without it, so the learner finds that by Check, and hint 3.2 leads to it.

The check asks for two servers, not three: with six addresses and seed 7, web3 had nobody. With eight people, all on one server is unlikely (3 in 3^8).

The first version had twelve people and four rounds; on a machine shared with other tests a visit took up to 3.8 s, and the check ran
longer than the test allows. So eight people and three rounds.

## Step 4: The kernel or a program?

`begin` replaces the people by an office of six, all at 10.0.1.10, and writes a ready HAProxy file (cookie insert, `option httpchk GET
/ready`, `option redispatch`, web2 at 8080). HAProxy does not run. Check: two rounds of `ask` (sticky, at least two servers), then stops
nginx on web2, and nobody may fail; nginx is started again.

Measured: with the kernel's jhash the whole office went to web2. With HAProxy (`dnat to 10.0.2.1:80`, or `nft delete table ip shop` and
10.0.9.1 on lo, or `dnat to 10.0.1.1:80`) the office went web1, web2, web3 in turn and kept its servers. When web2 stopped, its two people
got pages from other servers after waiting (six visits took 7 s), and nobody got an error. `redirect` is not in this kernel ("No such file
or directory"), so the answer uses dnat.

Hints: nothing listens on lb (rule to lb, no HAProxy); HAProxy runs but the rule still sends to the servers; a person moved; the whole
office on one server (only then the kernel-versus-cookie hint).

## Engine

- One editor for the whole project, so the Service is a shell program in every step; step 1 holds the rule in a heredoc.
- Two findings were fixed in the engine while this was written: the styles of the bench and the contents row, and the test's reading of a
  contents row inside a closed part.

## Not sure of

- Whether step 2's program reads well enough for a learner new to the shell (`while read` and a heredoc list are explained only in
  comments).
- Kubernetes claims (readiness probe, EndpointSlice, kube-proxy) follow chapters 18 and 19, which checked them in its documentation.
