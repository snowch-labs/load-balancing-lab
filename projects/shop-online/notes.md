# The project of Part 1: Put a shop online

An optional project at the end of Part 1, in four steps on one shop. A small shop goes online behind HAProxy on lb: the learner
brings its servers in, turns on the log and the statistics to find two faulty servers, sends the photos to a server of their own,
and chooses how each backend shares the work. Every number and output below was seen in the guest (see "What I verified").

**Relies on:** chapters 1 to 5, and nothing else. The steps name no lesson; their closed hints do.

## Summary

| Step | What the learner does | Ideas from | What is in the way |
|---|---|---|---|
| 1. Bring the servers in | Adds web2 and web3 to the backend, and finds why both refuse | 1.1, 1.3, 2.1, 2.2 | web2's nginx is stopped; web3's nginx listens at 8080, not 80 |
| 2. Look inside the balancer | Turns on the log and the page of statistics, and uses them to find two servers | 1.3, 2.3, 2.4 | web2 answers 500 to everything (log); web3's nginx is stopped (statistics: DOWN) |
| 3. Photos on a server of their own | Brings web2 back, takes web3 out of the pages, and writes a rule for /photos | 1.2, 2.3, 4.3 | web3 now answers 404 to pages; web1 and web2 answer 404 to photos |
| 4. Share the work | Finds the slow server in the log; leastconn (or another way that looks at busy servers) for pages; a hash of the address for photos on web2 and web3 | 2.3, 5.2, 5.4 | web1 is slow (800 ms on every packet), six visitors at a time; web2 has a copy of the photos but is not in their backend |

The editor holds HAProxy's file for the whole project. The shop goes on from step to step as the learner left it; `begin` changes only
the web servers (and starts the log service in step 2), never the balancer's file. web3 listens at port 8080 in every step, so what the
learner found in step 1 stays true.

## The steps

### Step 1: Bring the servers in

> The balancer runs, but its file lists only web1. web2 and web3 are new. [...] Not everything on the new servers is as you were told.
>
> **Done when:** every visitor gets a page, and web1, web2 and web3 all send pages.

Start: `server web1 10.0.2.11:80 check` only. web2 stopped, web3 on 8080. Tabs: visitor, lb, web2, web3.

Hints: 1.1 a line for each server (2.1); 1.2 ask the server yourself from lb, the kind of error says where (1.3); 1.3 refused means
nothing listens there, ss on the server (1.1). Outline: four items, no commands.

Check: nothing on :80 of lb → "Test the file". Waits up to 6 s while a server is DOWN or on its way (a check needs about 4 s to bring
a started server UP). Nine requests on one curl. Then, in order:

| Found | Hint |
|---|---|
| some requests 503, and HAProxy's `econ` of some servers grew | first: "N of 9 requests got error 503 [...] Which one?"; later: names the servers whose `econ` grew |
| a server sent nothing, and no server line has its address | "X is not on the balancer's list" |
| a server sent nothing, and its line is DOWN | first: "The balancer knows it, but does not use it. Why not?"; later: "the balancer says DOWN [...] Ask it yourself from lb" |
| a server sent nothing, and it is UP | "Choose Check once more" |

Servers are matched by the address in `show stat` (`addr`), not by name, so a learner may name them as they like.

Answer: `nginx` on web2, three server lines with web3 at 8080. Passed: "All three servers send pages. web2 had to be started, and web3
listens at port 8080."

### Step 2: Look inside the balancer

Begin: web2 gets a file that answers 500 to everything; web3's nginx stops; `syslogd -S -O /var/log/haproxy.log` starts on lb.
Tabs: lb, visitor, web3 (not web2: it "cannot be repaired today").

> Done when: each visit gets a line in the log with its server and its status, the statistics answer at http://10.0.2.1:8404/stats,
> no visitor gets an error, and the other two servers share the visitors.

Check, in order: :80; the log gets new lines from HAProxy during six requests; a new line has the `httplog` form (`backend/server
t/t/t/t/t status`), else "one more line"; `curl 'http://10.0.2.1:8404/stats;csv'` begins with `# pxname`; errors (500: first "Which
server?", later "look for a line with status 500 in the log"; 503 as in step 1); web1 and web3 both sent pages, else DOWN → "What do the
statistics say?" then "the statistics say DOWN for web3". Any bind that reaches 10.0.2.1:8404 passes (`bind :8404` is one of the tested ways),
and the log lines may stand in `defaults` or in the frontend.

### Step 3: Photos on a server of their own

Begin: web2 mended (pages, 404 for /photos/), web1 404 for /photos/, web3 answers `/photos/...` with "PATH from web3" and 404 to all
else, still on 8080. Visitors ask for `/`, so a third of them get 404 from web3 as soon as the step begins.

Check: eight paths on one connection (five pages, three photos); once more if web2 sent no page. Pages with 404 → web3 is in the
backend of the pages; photos with 404 → no rule yet; photos with 503 and web3 DOWN in some backend → names the backend ("its check gets no
answer at that address and port"); photos from another server; web2 not on any list → "bring it back".

### Step 4: Share the work

Begin: web2 answers pages and photos (port 80), `tc netem delay 800ms` on web1, five more visitors (gap 0.3 s); the row's own visitor keeps its gap of 0.4 s, in the scene too.
A log line of web1 then reads `servers/web1 43/0/805/808/1656 200`: about 0.8 s to connect, 0.8 s to the answer, 1.6 s in all; web2's `42/0/7/5/54`.

The pages check also fails when web1 gets under 3 % of the pages or all of them: `balance uri` sends every page `/` to one server (web2 in the guest).
A web2 line in the backend of the photos that is DOWN (the port of web3, 8080, copied) gets its own hint.

Check: 24 photos on one connection (a, b, c, d three times each, and 1 to 12): all 200; web2 among them; no photo from two servers
(first: names the photo; later: links lesson 5.4); then the backend that holds web1: web1 still there and not in maintenance, all weights
equal; then 120 pages six at a time (`curl -Z`): all 120 came, and of all the pages that the balancer sent to the backend of the pages meanwhile
(HAProxy's `lbtot`, so the row of visitors and the five others count too), at most two in five went to web1.

Two servers cannot tell a consistent hash from the usual one (when one goes, every photo goes to the other), so the check does not ask
for `hash-type consistent`; the answer has it, and `balance uri` alone is one of the tested ways. `random(2)` for the pages is another.

Step 4 has its own line above the visitors (`visitors 4`): six at the same time.

## What I verified (in the guest, with tests/try.mjs)

- Step 1: with web2 and web3 at :80 without `check`, six requests gave 200, 503, 503, 200, 503, 503; each 503 after 3.03 s. `show stat`
  then had `econ` 2 for web2 and web3, 0 for web1, and `addr` 10.0.2.12:80 and so on. With `check`, both were DOWN (L4CON) at the first
  look after the reload, never UP first.
- Step 2: the log lines look like
  `haproxy[98]: 10.0.1.10:42508 [28/Dec/2026:23:19:59.655] shop servers/web2 0/0/3/2/5 500 164 - - ---- 1/1/0/0/0 0/0 "GET / HTTP/1.1"`.
  The statistics frontend answered 200 at /stats and 503 at /.
- Step 4, pages six at a time with the crowd running, web1 slow by 800 ms and two page servers. Of 60: roundrobin gave web1 31 to 33,
  leastconn 2 to 10, random(2) 7 to 17 (eleven runs), and 27 for roundrobin at half speed: a limit on 60 leaves too little room. With
  1500 ms the numbers hardly change (random(2) 7 to 15). Of 120: roundrobin 59 to 66, leastconn 10 to 15, random(2) 15 to 25 (six runs).
  But in a test run on a busy computer (load about 19), random(2) once gave web1 41 of 120, so a limit on curl's own count was not safe.
  Counted with `lbtot` over all pages while the 120 are asked (load about 12): roundrobin exactly a half (95 and 95, 91 and 91, 95 and 96);
  leastconn 9 to 12 %; random(2) 17 to 21 % with 800 ms, 15 to 20 % with 2000 ms. Hence `lbtot` and a limit of two in five: roundrobin
  alternates, so it cannot fall below a half at any speed, and random(2) has about twice its highest share as room.
- `node tests/lesson.mjs p1` (phone and wide) passed four times, twice after the engine's last change, and `node tests/lesson.mjs p1 phone slow`
  passed once. At half speed, roundrobin still gave the slow web1 27 of 60.

## Not sure

- Why random(2) lets the slow server have more than leastconn does with only two servers was not looked into; the limit only needs the
  measured numbers.
