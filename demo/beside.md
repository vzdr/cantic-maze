## Beside a firewall

The same shop once more, with ModSecurity and OWASP's Core Rule Set in front of it (version 4.25, as its own container comes, at its first and at its second level of strictness), and the same scenes. Two are left out, because they ask for something that only the plugin has.

| | Nothing in front | The Core Rule Set | This plugin |
|---|---|---|---|
| Went straight for a hole, and got what they came for | 9 of 9 | 4 of 9 | 0 of 9 |
| Hunted for one, and got what they came for | 15 of 15 | 15 of 15 | 0 of 15 |
| Just used the shop, and were refused something | 0 of 15 | 3 of 15 | 0 of 15 |

That is no fault of the firewall's. It looks at each request by itself, and refuses the ones that look like an attack. Most of the holes in this shop are open to a request with nothing odd in it, and whoever is refused one tries the next. The plugin remembers who has shown what they are after. The three who were refused something are somebody whose password looks like a database command, somebody who writes to the shop about one, and somebody who sends a photo called "Ana's photo (1).png". A firewall that is tuned to a website would let them through. The two go well together.

The shop is ours, and so are the scenes. `node demo/beside.mjs` plays them against whatever you have in front of yours, and its first lines say how.
