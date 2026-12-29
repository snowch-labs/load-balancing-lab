# Notes on chapter 7

All of it was measured in the guest (HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1).

## What the scripts and servers do

- **The sale page (7.1, task)** is really slow and really limited: nginx puts it together from two pieces of one second each, and `limit_conn` answers a
  second visitor with 500. So a server without `maxconn 1` gives real errors, and a higher limit is not a way round the queue.
  A page takes 2.0 to 2.2 s, also at a quarter of the speed. 500 instead of nginx's usual 503 keeps the servers' errors apart from the balancer's.
  Before, it was one piece with a lower `limit_rate`. That counts whole seconds of the clock: at a quarter of the speed, 1 of 16 pages was ready after
  1.1 s, and then 7.1 gave seven pages in place of six. A program with `sleep 2` was tried too:
  starting it took up to half a second more there, and then a queue of 5 s was too short for three rounds.
- **`crowd`** sends visitors at once with one curl (`-Z`). A lock keeps the check's crowd apart from the crowds that keep coming.
- **The robot** uses a second address on visitor, 10.0.1.66. It asks in one burst each second, so that a slow phone changes its rate little.
- **`slow`** holds its connections in one bash process and sends one letter a second to each, so *timeout client* never ends them.

## Measured

| Lesson | Result |
|---|---|
| 7.1 | 12 at once, queue of 3 s: 6 pages, 6 times 503 after 3.2 s, last page after 4.3 s. Without a limit, 6 at once: 3 pages, and 3 times 500 at once |
| 7.1, fix | 9 at once: 1 s gives 3 pages, 3 s gives 6, 5 s and 6 s give 9 |
| 7.2 | Limit of 10: the robot gets 10 pages, then 429. Refused requests count too: asking once a second, it got pages again after 8 s |
| 7.2, fix | In ten seconds the buyer makes about 15 requests and the robot about 65 |
| 7.3 | 8 places, 8 slow visitors: the next visitor connects, and gets no answer in 8 s |
| 7.3, fix | 3 new slow visitors a second: 5 s fills the 8 places, 2 s and 1 s leave some free |
| Task, part 2 | A slow body with *timeout http-request 3s*: passed on at once. With *option http-buffer-request*: 408 after 3.0 s |

## Changed from the plan

- 7.1 uses 12 visitors, not 18. With pages of two seconds and a queue of three, no round ends near the limit, so the result does not depend on the device.
- 7.3: the file to fix has a time limit that is too long, not none. With none, copying the line of the lesson would be the whole answer.
- Each example shows a number that does not solve the fix.

## Not sure

- Eight places are far fewer than any real balancer has. The text says so.
- In 7.3, 3 s is close to the edge (about 9 places wanted, 8 there), so the check may accept or refuse it. A hint is true in both cases.
- After a reload the old HAProxy process keeps its slow visitors until their time is over. They do not count against the new one.
- Only headless Chromium was used, not a real phone.

The text was checked by hand against the questions of the humanisation review.
