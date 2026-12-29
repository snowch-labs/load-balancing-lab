# Notes on chapter 20

Tried in the guest on 2026-12-28 and 29, at full speed unless it says otherwise.

## What was measured

- **20.1** Direct routing: the packets that lb passed on are counted, and `OutPkts` stays 0. In one run, 6 photos of 100 kB made 103 packets in and 0 out.
  Without the shared address on web3, every third visitor gets nothing. With it on `eth0`, web3 answered ARP, and all of 6 visitors went to web3.
  The kernel updates these counts every two seconds, so a count can lag behind the visitors.
- **20.2** Six open connections, lb cut off (`ip link set eth1 down`), one run of each: with `sh` on both balancers and `sloppy_tcp` 1, all 6 lived on, after a wait of 3.5
  to 3.7 s. With `rr` on lb2, all 6 broke. With `sh` on both and `sloppy_tcp` 0, tried with one connection, it broke. `mh` on both also works.
  For `sh` the order of the servers matters: a table in the order 3, 2, 1 sent most visitors to other servers.
- **20.3** One connection with six requests: one HAProxy, and web1, web2, web3 twice each. The next connection got the other HAProxy. With HAProxy off on
  one host, every second visitor was refused at once.
- **20.4** A visitor every 0.7 s, about a second for each page, one page at a time for each server: with one server in south, about a quarter
  got 503 after a second in the queue. With two servers, nobody did, once those who came first had been served.

- With the address on `eth0` of web3 for a moment, inside keeps web3's hardware address for it, also after a reset, and the right fix then failed 6 of 6 times.
  So the scenes and the checks of 20.1, 20.2 and the task empty inside's neighbour table; after that 6 of 6 passed.

## What differs from the plan

- 20.1 was "Answers that skip the balancer" and 20.2 "The same choice on every balancer". Both titles gave the answer to the guess away.
- 20.4 is about room for all visitors at the second site. That a name keeps its old answer for a time belongs to chapter 3, and is one sentence here.

## What is made for the lab

- The visitors of 20.1, 20.2 and the task are on `inside`, because direct routing then needs no router. At a real site the answers go to the visitors through a router.
- In 20.3 `inside` gets a second interface in 10.0.1.0/24, made by the scene. `lab-reset` takes its address away and leaves the interface.
- In 20.4 a small shell script on dns stands for a service that watches the sites. Both sites are on the same networks, and nothing is far away. nginx's `limit_conn` and
  `limit_rate` make each server do one slow page at a time.
- "Nearer site", routes (one address announced from several places) and copies of data cannot be shown here. The lesson says so.

## Not sure

- `sloppy_tcp` is named in the kernel's ipvs-sysctl document of 6.1, but has no entry of its own there. What the lesson says about it comes from the runs above.
- In one of the test runs of 20.2 at half speed, while other tests ran beside it, the page called the run unusual. It did not come back in 9 runs at half speed. The visitor
  then waited 8 s for an answer, which TCP's later and later retries can exceed on a slow machine; it waits 20 s now, and 9 of 9 runs at a third of the speed were usual.
  That this was the cause is likely, not proven.
