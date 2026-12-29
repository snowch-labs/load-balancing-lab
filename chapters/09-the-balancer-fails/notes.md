# Notes on chapter 9

## What was tried in the guest (2026-12-28 and 29, keepalived 2.2.7)

Both balancers run HAProxy and keepalived. The spare has priority 100, the main one 110. The times are seconds after the command, on a computer at full speed.

| What | Result |
|---|---|
| `eth0` on lb goes down | lb2 has the address after 3.4 s. The visitor who came just then waited 3.2 s, all others none |
| `eth0` on lb comes back | lb has the address again after about 4 s. No visitor got an error |
| HAProxy stops on lb, no script | The address stays on lb. Every visitor is refused within 10 ms, for as long as the run was watched |
| HAProxy stops on lb, with a script | lb2 has the address after 1.6 s: keepalived on lb says at once that it gives the address up |
| lb2 drops VRRP that comes in | Both hold the address after about 4 s, each time |
| The two have different router numbers | Both hold the address, and visitors go to lb2 |

In the split of 9.3 the visitors differ from run to run: none to three went to lb2, and now and then one connection was cut. lb still hears lb2, and answers each message of
the lower priority by telling the network again that the address is on lb. The text says only what was the same in every run, and the page shows both addresses after the run.

A reload within about 0.1 s of keepalived's start left it stuck, without the address, in 3 of 7 tries; from 0.2 s on it always worked (17 of 17). So each scene to fix waits
until keepalived has given out the address.

## Where it differs from the plan

- **9.1, the fix.** The plan had different router numbers. With lb off, that fault does not show: lb2 takes the address all the same. So the shop has moved to a new address, and
  only lb's file was changed. The router numbers are now in the task, after 9.3 has shown what it means that both hold the address.
- **9.2** uses a script without `weight`: when it fails, keepalived gives the address up. The first try used a weight of -20, which needs a sum with the priorities and takes longer.
- **9.3, the fix** is another firewall: it drops everything that no line accepts, and VRRP was forgotten.

## Left out

- `weight`, `track_process`, `advert_int`, `authentication`, unicast messages, and what a cloud network does instead (many do not carry VRRP).
- Connections that are open when the address moves are lost. Chapter 20 is about that.

## Not sure

- keepalived refuses a file with a script unless it says who runs scripts. Those four lines stand in the files of 9.2 and the task, with one sentence about them.
- `keepalived -t` prints its messages without a hint about what to write instead.
