# Notes: chapter 19

Tried in the guest (Linux 6.1, ipvsadm 1.31, nft 1.0.6) with `tests/try.mjs`.

## Measured

- IPVS with `rr` and `-m`: nine requests, 3, 3 and 3. `ss -ltn` on lb lists no port. The web servers log the visitor's address, 10.0.1.10.
- A server whose default route leads to lb2, or that has none: its visitors get nothing. With `tcp_syn_retries` at 1 they give up after 3.0 s.
- nftables with `numgen inc mod 3` and a map: 3, 3 and 3 again. A ping to 10.0.9.1 gets "Destination Net Unreachable" from lb.
- A stopped nginx or a wrong port: refused in about 4 ms, every third request. A server whose link is down: 3.0 s, every third.
- A number that the counter gives and the map lacks: curl fails at once. The visitors' script gets a page about 1 s later, because the
  second SYN gets the next number. The check looks for that second, and the hint says it.
- `jhash ip saddr mod 3`: six of six requests to one server (part 2 of the task).

## Changed from the plan

- 19.1 asks which address the servers log. That leads to the way back, which is the part to fix.
- 19.2 asks whether the address of the Service answers a ping.
- 19.3 uses the nftables rule and not IPVS: the learner corrects a file, and has to change the counter as well as the map.
- The scenes set `tcp_syn_retries` to 1 on visitor. The usual 6 means more than two minutes, which would stop the row of visitors.

## Kubernetes

Checked in the source of kubernetes.io (reference/networking/virtual-ips, concepts/workloads/pods/pod-lifecycle) on 2026-12-28: kube-proxy writes
the rules on each node, and picks an endpoint at random by default in its iptables and nftables modes; a Pod whose readiness probe fails is taken out of
the EndpointSlices. Its IPVS mode is deprecated since 1.35, so 19.1 does not mention Kubernetes. The guest has no Kubernetes, and 19.2 says so.

## Not sure

- The manual says that `ipvsadm -p` keeps a visitor for 300 seconds by default. The guest shows 360. So the task does not ask about it.
- 19.1 and 19.2 are longer than most lessons, because each option of the commands is explained.
