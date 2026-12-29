# Notes on chapter 9

## What was tried in the guest (2026-12-28 and 29, keepalived 2.2.7)

Both balancers run HAProxy and keepalived. The spare has priority 100, the main one 110. The times are seconds after the command, on a computer at full speed.

| What | Result |
|---|---|
| `eth0` on lb goes down | lb2 has the address after 3.4 s. The visitor who came just then waited 3.2 s, all others none |
| `eth0` on lb comes back | lb has the address again after about 4 s. No visitor got an error |
| HAProxy stops on lb, no script | The address stays on lb. Every visitor is refused within 10 ms, for as long as the run was watched |
| HAProxy stops on lb, with a script | lb2 has the address after 1.3 to 1.8 s, and lb has it back about 5 s after HAProxy starts: keepalived on lb says at once that it gives the address up |
| lb2 drops VRRP that comes in | Both hold the address after about 4 s, each time |
| The two have different router numbers | Both hold the address, and visitors go to lb2 |

In the split of 9.3 the visitors differ from run to run: none to three went to lb2, and now and then one connection was cut. lb still hears lb2, and answers each message of
the lower priority by telling the network again that the address is on lb. The text says only what was the same in every run, and the page shows both addresses after the run.

**keepalived's timer.** In 3 of 46 starts keepalived never took the address. Its log says `Setting timer_fd returned errno 22 - Invalid argument`: the timer is not set, and
keepalived sleeps until something wakes it. This was seen in this 32-bit guest; whether it happens elsewhere was not tried. Any change of an address wakes it, so every scene
runs a small script on lb and lb2 that adds and removes 127.9.9.9 on `lo`. With it one keepalived had the fault 27 times in 48 s and still did its work, and no start of 12 was stuck.

## Where it differs from the plan

- **9.1, the fix.** The plan had different router numbers. With lb off, that fault does not show: lb2 takes the address all the same. So the shop has moved to a new address, and
  only lb's file was changed. The router numbers are now in the task, after 9.3 has shown what it means that both hold the address.
- **9.2** uses a script without `weight`: when it fails, keepalived gives the address up. The first try used a weight of -20, which needs a sum with the priorities and takes longer.
- **9.3, the fix** is another firewall: it drops everything that no line accepts, and VRRP was forgotten.

## Left out

- `weight`, `track_process`, `advert_int`, `authentication`, unicast messages, and what a cloud network does instead (many do not carry VRRP).
- Connections that are open when the address moves are lost. Chapter 20 is about that.

## Not sure

- How often keepalived's timer fails on other computers. The script above should hide it everywhere.
- keepalived refuses a file with a script unless it says who runs scripts. Those four lines stand in the files of 9.2 and the task, with one sentence about them.
- `keepalived -t` prints its messages without a hint about what to write instead.
