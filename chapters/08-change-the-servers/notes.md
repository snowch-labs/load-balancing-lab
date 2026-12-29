# Notes: chapter 8, Change the servers

## Tried in the guest

HAProxy 2.6.12 on lb, three web servers, one visitor after another. The large file is sent by nginx with `limit_rate 20k`, so it takes the same time on a slow phone.

| What | Result |
|---|---|
| `state drain` on web2, with one visitor loading a file of 300 kB there | The file ended whole after 14.2 s. No new visitor went to web2 |
| `state maint` in the same place | The same: the file ended whole after 14.1 s. The lesson accepts it, and does not teach it |
| `state drain`, and `nginx -s stop` at once | The file was cut off after 4 s, with 81,660 of 300,000 bytes |
| Weights 100, 100 and 10 % | 20, 20 and 2 of 42 visitors, twice. Between two visitors of web3 come 20 others |
| 25 % and 50 % | 3 of 27, and 4 of 20 |
| 10 % and 50 % of the base weight 1 | The weight becomes 0, and web3 gets nobody. 100 % brings it back |
| A weight given by command, and then a reload | The weight in the file counts again |
| A reload with one visitor loading a large file | Two HAProxy programs, 84 and 90. Only the new one listens. The old one ended with the file |
| 900 requests, 4 at once, and three reloads with `-sf`, twice | 0 failed |
| 600 requests, 4 at once, and one restart | 596 failed |

## What differs from the plan

- **8.2** asks for the share that 10 % brings. The mistake to expect is that 10 % means one visitor in ten. The fix is the plan's: the new version has a fault.
- **8.3** asks which HAProxy programs run, because the title already says that nothing breaks. The learner corrects a script that restarts the balancer.
- **The task** puts weights in the file. A weight given by command is lost with a reload, and the check does a reload to see whether the learner's change stays.
- The manual question is about `hard-stop-after`.

## Left out

- `-x` and `expose-fd listeners`, which hand the open ports over to the new HAProxy. The guest lost nothing without them. HAProxy's management guide (section 4) says that a reload under very heavy load can lose a few connections, about 1 for 10,000 new ones a second. The lesson does not say this.
- `server-state-file`, which keeps states over a reload.
- `systemctl reload haproxy`: the guest has no systemd. On a usual Linux machine that is how a reload is done.

## Not sure

- Whether a learner sees that a visitor with a large file is there before its tick appears. The row of visitors shows each visitor only when it has ended.
- In 8.1, a learner who runs `nginx -s quit` within a second or two after Reset passes without a drain. Right after its own start, HAProxy counts a server as down after one failed check, and not three (7 of 9 tries), and in 4 of the 9 no visitor met the stopped server. The page is then right to accept it. A few seconds later, a visitor met it in every try.
- The check of 8.3 also connects many times a second while the script runs, because the gap between a soft stop and a new start can be too short for the usual visitors. It waits for a large file, so it takes 10 to 30 seconds.
