# Notes on chapter 3

## How the scenes work

- The name is `www.shop.example`. The usual `shop.example` stands in visitor's `/etc/hosts`, which no scene may change.
- dnsmasq on dns gives the names, from `/etc/lab/dnsmasq.conf`. It reads this file only when it starts, so Reload runs `/etc/lab/restart`: 0.4 s in the guest.
  Visitors who ask meanwhile ask again.
- The line `local=/shop.example/` is needed: without it dnsmasq answers `REFUSED` to a question for an IPv6 address, and nslookup prints that as an error.
- The visitors are a script in `shared.mjs`: one curl after another, and the row says which balancer (`remote_ip`) answered.
- In 3.3 and the task, dns runs a second dnsmasq as the cache on 10.0.1.53, and the shop's name server has 10.0.1.54.

## Measured in the guest

| What | Result |
|---|---|
| Two addresses, six curls | 3 and 3, strictly in turn |
| HAProxy stops on lb2, the machine stays on | No wait: the connection is refused, and curl goes on at once |
| lb2 is cut off, curl without a time limit | 11 s for every second visitor. 2 to 4 s when the visitor had not talked to lb2 before |
| lb2 is cut off, curl with `--connect-timeout 5` | 2.2 to 4 s for every second visitor. `curl -v` says "ipv4 connect timeout after 2485ms, move on!" |
| TTL 20, address changed | All visitors follow together, when the cache's 20 s are over |
| `local-ttl=5`, a line without a TTL | The answer has 5 s |

The limit of 5 s keeps the wait short and alike from run to run. The page says so.

## Different from the plan

- 3.2: every second visitor waits. The plan had two in six, from an earlier test with three addresses.
- 3.2, the fix: the learner first has to find out which balancer is away. The example cuts off lb2, the fix lb.
- 3.3, the fix: the learner prepares the move, and the check makes the move itself, waits for the visitors and moves back. The old TTL is 40 s, because the
  check has to wait until the cache has dropped the old answer. A real one is often an hour.

## Left out

- `dig` is not in the guest, and BusyBox's nslookup does not show the TTL. tcpdump does, with `-vvv`, so it is in the optional part of 3.3.
- Linux's own library sorts addresses of its own network by how near they look (RFC 6724), after DNS has turned them. For 10.0.1.1, .2 and .3, seen from
  10.0.1.10, the order stays. By that rule .8 or .11 would always come first (not tried), so do not use such addresses here.

## Not sure

- The links to manpages.debian.org and curl.se could not be opened from the machine where this was written. The options were read in the manual pages of
  Debian's packages (dnsmasq-base 2.90-4~deb12u2, curl 7.88.1-10+deb12u15).
- 3.3 needs `fresh` in `site/lesson.mjs`. Without it, the first run can begin just as the cache asks again, and then the visitors follow at once.
