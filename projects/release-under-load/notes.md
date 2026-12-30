# The project of Part 2: A release under load

An optional project at the end of Part 2, in five steps on one shop. The shop has a sale, and puts a new version on its web
servers while visitors keep coming. Every number and output below comes from the guest (HAProxy 2.6.12, nginx 1.22.1,
keepalived 2.2.7, curl 7.88.1), tried with `tests/try.mjs` and the project's own test.

**Relies on:** chapters 6 to 11, and lesson 4.3 of Part 1 (a path to a backend of its own). The steps name no lesson. Their closed
hints do.

## Summary

| Step | What the learner does | Ideas from | What is in the way |
|---|---|---|---|
| 1. Ready for the sale | Measures how many sale pages each server makes at once, and sets each server's limit and the time in the queue | 7.1, 10.2 | No limits, and `timeout queue 1s` |
| 2. The new version on one server | Gives web3 one visitor in five, and a check that takes it out while the new version fails | 6.2, 8.2 | The check only connects; equal weights |
| 3. Every server, one at a time | Puts version 2 on web1 and web2 with no visitor losing a page, and gives the three equal shares again, in the file | 8.1, 8.2, 8.3 | `/etc/lab/upgrade` stops nginx at once; buyers load the sale page all the time |
| 4. A spare balancer | Makes lb2 ready to take over: it must hear lb, and run the copied file | 9.1, 9.3, 8.3, 7.1 | A firewall rule on lb2 drops VRRP (both hold the address); HAProxy on lb2 still runs last week's file |
| 5. A slow part spreads | Gives the cart places of its own, so that the home page does not wait behind it | 4.3, 7.1, 11.1 | The price service on inside needs 4 s, and twelve visitors keep asking for the cart |

How to read this document: the words of the page are in `project.html`; what each step builds and checks is in `project.mjs`.

## The shop

- **Web servers.** nginx with three pages. `/` answers at once. `/sale` takes two seconds (nginx sends it in two pieces and
  waits between them, as in chapter 10), and a server makes only a few at once: web1 and web2 two, web3 three. One more buyer
  gets 500, as in chapter 7. The server's name is in the last line of the sale page, so a page that was cut off has no name.
  Version 2 has `/cart`, which asks the host inside for the prices. The broken version 2 answers everything with 500.
- **Visitors.** `/etc/lab/visits PATH [ADDRESS]` on visitor is guest/bin/visitors, plus: the page must arrive whole, and each visitor
  who got no page is written to `/tmp/errors.log`. Step 1 and 2 have one visitor for `/`. From step 3, three more ask for `/sale`
  one after another. From step 5, twelve more ask for `/cart`. From step 4 all go to 10.0.1.100.
- **Buyers.** `/etc/lab/crowd 12 [ADDRESS]` asks for the sale page twelve times at once (curl `-Z`, as in chapter 7) and prints one line.
- **Two balancers** from step 4, with keepalived as in chapter 9 (priority 110 and 100, and the script that wakes keepalived's timer).
  An earlier version also had a script that watches HAProxy, as in lesson 9.2: on a very busy computer its checks were late, and
  keepalived gave the address up while HAProxy ran, so it was taken out. When keepalived is stuck, the check sends it HUP.

## Step 1: Ready for the sale

**Check:** all three servers UP; twelve buyers at once; passes when all twelve get the page. It reads `hrsp_5xx` of each server
before and after, to tell the servers' errors from the balancer's. When all twelve got the page, each server's `slim` must be
its measured number (2, 2, 3): lower limits pass twelve buyers, but they leave places empty that step 5 needs (with 1, 1, 1 the
carts take every place and the home page waits), so the step asks for the measured limits of lesson 10.2.

| Result | Hint |
|---|---|
| A server's `hrsp_5xx` grew | N of 12 got the page; SERVERS got more buyers at once than they can serve (then: measure as in 10.2, set as in 7.1) |
| No server error, and a 503 | No server got too many, but the others waited in the balancer and were sent away with 503. How long may a buyer wait? |
| All twelve, and a `slim` under the measured number | SERVER can make N, and gets only M; measure as in 10.2 |
| Anything else | General: Check again, or Reset |

**Measured** (12 buyers at once, home visitors running):

| File | Result | Time of the last |
|---|---|---|
| No limits (the start) | 7 pages, 5 times 500 from the servers | 3.6 s |
| maxconn 2, 2, 3 and `timeout queue 1s` | 7 pages, 5 times 503; one home visitor got 503 after 1.1 s | 3.2 s |
| maxconn 2, 2, 3 and `timeout queue 10s` | 12 pages | 5.2 s |
| maxconn 1, 1, 1 and `timeout queue 10s` | 12 pages | 8.6 s |
| maxconn 3, 3, 3 | 7 pages, 5 times 500 | 2.7 s |

`ab -n 9 -c 3 http://10.0.2.13/sale` on lb: no errors; `-n 8 -c 4`: 4 Non-2xx. `ab -n 6 -c 2` on web2: none; `-c 3`: 3 Non-2xx.
Measuring while the sale visitors run gives noisy numbers, so steps 1 and 2 have only visitors of the home page.

## Step 2: The new version on one server

**Begin:** web3 gets the broken version 2.

**Check:** waits up to 20 s for web3 out (on a fast computer it took 8 s) and web1, web2 UP; 12 visitors without 500. Then it repairs web3, waits up to 20 s for
it to be UP, and counts 25 visitors: web3 must get 3 to 7. When the step has not passed after the repair, it breaks web3 again,
so that the next Check sees the fault too. On a pass web3 stays repaired.

| Result | Hint |
|---|---|
| A 500, or web3 UP | Visitors still get 500 from web3: the balancer does not notice (then: what should the check ask for, 6.2) |
| web1 or web2 out | Version 1 works, but the check takes it out: does the check ask for a page that a good server answers at once? (`GET /sale` does this) |
| web3 not back in 20 s | It should come back by itself (weight 0 or drain by command) |
| web3 got another share | N of 25, and a share is the weight divided by all weights |

**Measured:** with `option httpchk GET /` web3 was DOWN 8 s after the reload, and no visitor got 500 in the next 8 s. After the
repair it was UP within 6 s.

## Step 3: Every server, one at a time

**Begin:** version 2 and `/etc/lab/upgrade` on each web server, three sale visitors, and an empty `/tmp/errors.log`.

**Check:** any line in the log fails the step, with what was lost (cut sale pages, errors) and Reset. Then each server must answer
version 2. Then the check reloads the balancer, waits for all three UP, and reads the weights it uses: all three must be equal.
Counting visitors did not work: the three sale buyers skip a full server, so with `weight 2` kept web3 got a third of 30 at
times (it passed in CI).

**Measured:**

| How | Lost |
|---|---|
| `/etc/lab/upgrade` on web1, nothing else | 503 after 3.1 to 3.3 s for 2 to 4 visitors (retries to a stopped server), and buyers' pages cut in the middle |
| With `option redispatch`, no drain | No 503, but a buyer who is on the server when it stops is cut off: 2 on web1 and 1 on web2, in one try |
| `state drain`, wait for `scur` 0, upgrade, `state ready` | Nothing, in every run |

`nginx -s stop` cut a sale page after 351 of 883 bytes. With an upgrade that took 3 s, no visitor lost anything even without a
drain (the retries waited long enough), so it waits 8 s.

So that a way without a drain fails every time, and not only when a buyer happens to be on the server, `/etc/lab/upgrade` first
waits up to 4 s until nginx is writing a sale page (`stub_status`: Writing is 2 or more, its own request being one). With three
sale visitors one comes within a second or two; after a drain none comes, and it stops after 4 s. Its comment says so.

## Step 4: A spare balancer

**Begin:** keepalived on both; lb2's HAProxy starts with the old file (no limits), then lb's file is copied over it; a firewall on
lb2 drops VRRP (its file starts with `flush ruleset`, as in lesson 9.3, so that loading it again with the rule taken out works); the visitors move to 10.0.1.100.

**Check:** the holders of the address must stay the same for 6 s, within 20 s, and be lb alone (when nobody or lb2 alone holds it,
the check wakes keepalived with a HUP and waits 12 s more for 4 s). Then the three sale visitors stop, so that the check's twelve
buyers meet the same places and queue as in step 1 (with them, 15 buyers on 7 places waited about 4 s, and a `timeout queue 3s`
that passed step 1 gave 503 here). lb's `eth0` goes down; lb2 must hold it for 2 s within 12 s (else a wake and 8 s more); twelve
buyers through 10.0.1.100 must all get the page. The hint follows the errors: 500 means the old file on lb2, 503 the queue.
`eth0` comes up again and the sale visitors start again in every case (`finally`); lb must hold it alone for 3 s within 15 s (else
a wake and 10 s more).
The first version looked for three equal answers in a row, and on a busy computer it saw lb alone before lb2 had taken the address.

**Measured:** at the start both held the address. After `nft flush ruleset` on lb2, only lb within 5 s. With lb cut off, lb2 had
the address after 2.5 s. With the old file on lb2: 7 of 12 buyers, 5 times 500. After the reload with `-sf`: 12 of 12. lb took the
address back within 6 s.

## Step 5: A slow part spreads

**Begin:** lb2 goes away (keepalived and HAProxy stop there), nginx on inside, `tc qdisc add dev eth0 root netem delay 2s` there
(a cart takes 4.1 s), and twelve cart visitors. With both balancers, keepalived on a busy computer sometimes moved the address
during the check, and visitors got no answer: lb alone keeps it still.

**Check:** waits until lb holds the address, for the old HAProxy of a reload to end, and four seconds for the carts to fill the
places. Then it reads the backend `servers` four times in two seconds: its queue must be empty and its sessions under the sum of
the servers' limits. (A global `timeout server 3s` sends each cart away with 504 after 3 s, and at times the home page was quick
enough without this; the carts still fill every place.) Then up to ten requests for the home page (it stops after three slow ones, so that the check ends within 90 s), all 200 and at most two slower than a second (on a very busy computer, one took 1.2 s with the right file); no sale visitor in the error log meanwhile; then it
removes the delay, and the cart must answer 200 within five tries. When that fails, the delay comes back.

**Measured** (twelve cart visitors, one home and one sale visitor; six home pages, then twelve buyers):

| File | Home page | Twelve buyers |
|---|---|---|
| The file of step 4 | 2.6 to 3.8 s | 12, the last after 10.2 s |
| A backend `cart` with maxconn 1 for each server | 0.02 to 0.06 s | 12, after 4.4 s |
| A backend `cart` without limits | 0.02 to 0.03 s | 12, after 4.4 s |
| `timeout server 3s` for all | 1.9 to 2.8 s | 12, after 8.7 s |

So a second backend passes with or without limits: the limits of a server count in each backend by itself. A shorter time limit for
all helps only a little: in another try the home page took 2.7 to 3.5 s with it, but in one run of the test all its home pages
came within a second, so the page can accept it. A file that refuses the cart passes the first part and fails when the prices are
quick again.

## Changed from the owner's idea

- "Measuring the result" is in step 1 (how much a server can take), not a step of its own. The project has five steps.
- "Stopping one slow part from spreading" uses the limits of step 1 and a path to its own backend (lesson 4.3), and not the lessons
  of chapter 11 directly. The chapter's idea, that one fault takes the rest down with it, is the same.

## Not sure

- keepalived in this guest is slow to settle when the computer is very busy (four tests at once on four processors). The checks of
  step 4 wait for a state that lasts; a learner may still see a slow move.
- Step 4 can be solved only in the terminal: the project's editor holds lb's file. The commands are those of lessons 9.3 and 8.3.
- The check of step 5 measures the home page with curl on a busy guest. With the fix it took at most 0.06 s, so a second leaves room.
- Only headless Chromium was used, not a real phone.

## Wording

The text was reviewed by hand against the questions of the shared guide's humanisation review; the skill was not available.
