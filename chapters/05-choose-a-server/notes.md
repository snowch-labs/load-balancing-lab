# Notes on chapter 5

Tried and measured in the guest on 2026-12-28 with `tests/try.mjs`. "Half speed" is Chromium's processor throttling, 2x.

## What was measured

| What | Result |
|---|---|
| Weights 3, 1, 1, ten requests | 6, 2, 2 each time |
| In turn, web2 slow, 60 requests, six at a time | 20, 20, 20 each time, also at half speed |
| The same, `leastconn`, slow server 800 ms | the slow one got 2 (six runs); 5 and 3 at half speed. With 400 ms: 6 and 3 |
| `random(2)`, web1 slow by 800 ms, 60 requests | web1 got 5, 5, 10, 10 |
| `random(1)`, web3 slow by 800 ms, 120 requests | web3 got 62 and 54; with `random(2)` 26 and 16 |
| `random(1)`, no server slow, 400 requests | web1 128 and 141, web2 98 and 116, web3 174 and 143. With the weight 100 for each: 115 to 163, and none is always first |
| `balance uri`, 40 pages, one server away | with the usual hash, about half of the pages on the other two servers move; with `hash-type consistent`, none |
| One page, 60 requests, six at a time, consistent hash | web1 60. `hash-balance-factor` 300: 60, 0, 0. 200: 40, 0, 20. 150: 30, 0, 30. 125: 22, 10, 28. 300 and 150 gave the same at half speed |
| `balance uri depth 1` | all pages of a folder from one server; with `depth 2` they spread |

## How the lessons differ from the plan

- **Requests come from curl, not from the row of visitors, in the examples.** `curl -Z` sends six at a time and prints which server
  answered each one, so the learner can run the same command again. `ab` does not show the server. In 5.2, 5.3 and 5.5 the row of visitors
  below the file has six visitors at once: the usual script, started six times.
- **No lesson promises a gain in speed.** The questions and the checks count the requests that each server gets.
- **5.2 and 5.4 show the old way in the example, and the better way in the explanation.** The fix is then the first use of it.
- **5.5 has a limit already, but 300 on three servers can never stop anything.** So the learner has to understand the number, and not only
  copy a line.

## Choices behind the numbers

- A slow server is one whose packets all wait 800 ms (`tc netem`). Its health check then still works.
- The nine pages of 5.4 were chosen out of forty, so that each server has three with both kinds of hash, and six of nine move. Two of three
  is also what is usual when three servers become two. The checks use sixty other pages.
- 5.1 has no row of visitors in the example: it would take turns with the ten requests of the command.
- The check of 5.4 and of the task takes web2 out through HAProxy's socket for a moment, and puts it back.
- The check of 5.5 stops the visitors of the row while it counts, with a signal, and lets them go on.

## Not sure

- 5.3 says why drawing two is useful with many balancers. The guest does not show that; it follows HAProxy's manual, under `random`.
- With the weight 1, HAProxy's draws favour web3 a little. The lesson says so in one sentence, without the reason (the servers' places on the ring).
- The command with `-Z`, `--parallel-max` and `--no-progress-meter` is long. curl 7.88 prints a table of progress without the last one, also with `-s`.
