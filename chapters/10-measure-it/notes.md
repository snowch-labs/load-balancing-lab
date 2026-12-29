# Notes on chapter 10

## How a server gets a set speed

Every slow server is nginx that sends its answer in two pieces and waits between them (`shared.mjs`: `sendfile_max_chunk` and
`limit_rate`). A delay from `tc netem`, as in the first measurements, was tried too and works. It counts twice for each page (once for
the connection, once for the answer), and nginx is finished with the request at once, so `limit_conn` cannot see that the
server is busy. With the wait inside nginx, `limit_conn` refuses the request that is one too many, as a full server does.

- `return` alone skips `limit_conn`. The page goes through `try_files` to a named location.
- nginx counts its rate in whole seconds, so a time above one second has to be a whole number.
- One page in five is slow by the last digit of nginx's number for the connection, so it is one in five each time, and not by chance.

## What was measured (desktop, in the guest)

| Lesson | Measured |
|---|---|
| 10.1 example | Average 358 to 385 ms, 50% 32 to 67 ms, 95% 1047 to 1105 ms |
| 10.1 fix | web1: average 318, 95% 368. web2: average 229, 95% 1046. web3: average 29, 95% 46 |
| 10.2 example | `ab` waits for its first answer before it sends more, so the number is about 5.5 a second and not 6. With pages of 1 s and 24 of them it was 2.5 instead of 3, which is why there are 36 of 0.5 s |
| 10.2 fix | 1, 2, 4 at once: 1.9, 3.8, 7.5 a second and no errors. 5 at once: errors |
| 10.3 example | With three servers each visitor waits a little over 3 s. Without web3 the wait grows by about 0.25 s for each visitor. The first error comes about eight visitors later, and then about one in six |
| Task | web1: average 0.5 s, 95% 2 s (calculated from its settings, not measured). web2 and web3: average and 95% about 0.5 s. The new server: 3 at once without errors, 4 at once with errors |

## Changed from the plan

- 10.1: the fix has two servers with a fault that `ab` shows: one is always a little slow and has the highest average, the other is
  the bad one. So the average alone leads to the wrong server.
- 10.2: the plan had 3, 6 and 12 visitors at once. Two measurements show the idea, and take half the time.
- 10.3: visitors come at a set pace (`shared-crowd.mjs`). `ab` waits for an answer before it sends the next visitor, so with it a shop
  that is too small only looks slower, and the queue never grows. web3 is taken out with the state `maint`, so that no error comes from
  the stop itself.
- 10.3: a page takes 3 s and a visitor comes every 1.25 s. With 2 s and 0.8 s, the queue was never empty at half speed, even with three servers.
- 10.3, fix: the file has two servers and the learner adds the third. A spare marked `backup` does not pass, because HAProxy uses it only when all others are out.

## Not sure

- On a very slow phone the visitors of 10.3 may come faster than three servers can answer. At a quarter of a desktop's speed the run and the
  right answers worked, but two wrong answers got the hint of another mistake. Half speed was fine. Not tested on a real phone.
- The manual of `ab` could not be opened from the development machine. The answer to the task's question was checked in the manual page of Debian's
  apache2-utils 2.4.68, and in the output of `ab -h`.

## Wording

The text was reviewed by hand against the questions of the shared guide's humanisation review; the skill was not available.
