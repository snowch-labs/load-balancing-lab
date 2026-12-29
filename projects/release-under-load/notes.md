# The project of Part 2: A release under load

Work in progress. The plan, before anything was tried in the guest:

| Step | What the learner does | Ideas from |
|---|---|---|
| 1. Ready for the sale | Measures how many sale pages each server can make at once, and sets the limits and the queue | 7.1, 10.2 |
| 2. The new version on one server | Gives web3 a small share, and a check that takes it out when the new version fails | 6.2, 8.2 |
| 3. Every server, one at a time | Puts the new version on web1 and web2 with no visitor losing a page, and gives the three equal shares again | 8.1, 8.2, 6.1 |
| 4. The spare balancer | Makes lb2 ready to take over: it must hear lb, and run your settings | 9.1, 9.3, 8.3, 7.1 |
| 5. A slow part spreads | The price service gets slow, and the cart takes every place on the servers. Gives the cart its own places | 4.3, 7.1, 11.1 |
