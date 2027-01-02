# Send alerts to your own system

Your private page can write to Slack, Teams or your phone. It can also send JSON to a system of your own: a log collector, a SIEM or a script. A website writes to one place at a time, so your own system takes the place of Slack.

## Set it up

On your private page, open **Settings**, then **Alerts**, **Somewhere else** and **My own system**. If your website already writes somewhere, press **Change** instead.

1. Paste the address. It has to start with `https://`, and be open to the internet on the usual port, 443. An address with a port in it, such as `:8088`, doesn't work yet.
2. Does it want a token? Paste it as `Bearer <your token>` behind `Authorization`, or type in the header it asks for. You can add up to ten headers.
3. Tick **Tell it of everybody who is caught** if you want one message for each of them. Too much noise? Most of them only ask for `/.env` and leave. So pick [how deep somebody has to get](#how-deep-somebody-has-to-get) first. You can change both later.
4. Press **Connect**, then **Send a test**.

Many websites? Make [one private link for all of them](many-websites.md), and save the address once in the **Settings** of that page. It counts for every website there, also for those you add later. Every message says which website it's from.

We never show the address or a header's value again. To change one, press **Change** and paste both again. So nobody who gets hold of your page can have your token sent to themselves.

## When you get a message

You don't get one for every request. Somebody who is caught may send thousands.

| `event` | When |
|---|---|
| `caught` | Somebody was caught, or got as deep as you picked. Once for each visitor, the moment it happens. Only if you ticked it |
| `caught-more` | More than 60 were caught within ten minutes. The others are counted in `count` |
| `hunter` | Somebody worth looking at: an AI agent, someone who keeps at it, someone in a browser who was locked out, or an attacker with many addresses |
| `hunters` | How many more of those there were, at most every six hours. The number is in `count` |
| `door-open` | One of your addresses gives personal data or a key to anyone who asks |
| `door-kept` | Somebody was kept from such an address |
| `plugin-gone`, `plugin-back` | The plugin stopped answering, or works again |
| `update` | An update you shouldn't put off |
| `page` | Your private page can be opened in a new way, such as by a passkey, a new link or a list. Or a website was removed from Cantic Maze |
| `week` | The week in a few sentences. If your websites share one link, it's one message about all of them |
| `test` | You pressed **Send a test** |

`hunter` comes on top of `caught`, however deep you picked. If you count attackers, count the different `visitor.id`s in `caught`.

**An attacker that reads the maze from thousands of addresses is one visitor.** You get `caught` for the first few, until it's clear that they belong together. Then one `hunter` tells you so, with the number in `visitor.addresses`. One that only walks into traps looks like many, and each address counts for itself.

If it goes by the name of a browser, a customer at one of its addresses may get locked out with it. The message says so. If it only starts that later, you get one more.

**Want an alarm for single events only?** Leave out every message with `"summary": true`. If you ticked **Tell it of everybody who is caught**, you don't miss anyone in a browser that way: whoever is locked out comes as a `hunter`. What's only counted in `hunters` are programs that didn't get as deep as you picked.

## How deep somebody has to get

| `depth` | `layer` | What they did |
|---|---|---|
| 1 | Entrance | Touched bait such as `/.env`, or attacked your site. Most scanners stop here |
| 2 | Hidden area | Followed the bait into the made-up company |
| 3 | Stolen keys | Used a key they took from the bait |
| 4 | The maze | Went on reading records that never end |

Pick 2, and you hear of somebody the moment they open the hidden area. Whoever only asks for `/.env` is locked out all the same, and stands on your private page. If someone in a browser is locked out, you still get `hunter`: that could be one of your own people.

## What a message looks like

```json
{
  "id": "03f106c4ccbf59f99b622e65",
  "event": "caught",
  "summary": false,
  "website": "www.yoursite.com",
  "text": "A program was caught on www.yoursite.com, from 198.51.100.23. It asked for /.env. It is shut out now, and has not been told. There is nothing you need to do.",
  "at": "2026-12-27T14:03:22Z",
  "timestamp": 1798380202549,
  "visitor": {
    "id": "f29a824b29bd",
    "ip": "198.51.100.23",
    "userAgent": "python-requests/2.32",
    "kind": "program",
    "lockedOut": true,
    "path": "/.env",
    "signs": ["bait"],
    "why": "Asked for /.env.",
    "requests": 1,
    "firstSeen": "2026-12-27T14:03:22Z",
    "depth": 1,
    "layer": "Entrance"
  }
}
```

| Field | What it is |
|---|---|
| `id` | The same each time a message is sent again. Use it to drop duplicates |
| `summary` | `true` in `caught-more`, `hunters` and `week`, which only sum things up. `false` in all others |
| `website` | Which of your websites. Empty where a message is about all of them |
| `text` | The same in words, for a person |
| `at`, `timestamp` | When it happened: as text, and in milliseconds since 1970 |
| `visitor` | Who it's about. Only in `caught` and `hunter` |
| `count` | How many. Only in `caught-more` and `hunters` |

About a visitor:

| Field | What it is |
|---|---|
| `id` | A number for this visitor, the same in every message about them. After a quiet day they get a new one |
| `ip`, `userAgent` | Where they came from, and what their browser or program calls itself |
| `addresses` | How many addresses they came from so far. Only there if they keep changing it. `ip` is one of them then |
| `kind` | `program`, `browser`, or `ai-agent` if it gave itself away |
| `lockedOut` | Whether they're locked out. `false` while your website only watches, and after a first attack from a browser: [that takes three](how-it-works.md#2-telling-visitors-apart) |
| `path` | The address they asked for |
| `signs`, `why` | What gave them away: a word for your code, and a sentence for you |
| `requests`, `firstSeen` | How many of their requests we know of, and since when |
| `depth`, `layer` | [How deep they are](#how-deep-somebody-has-to-get) by then, as a number and as a name |

These messages have IP addresses in them. Whoever can read your logs can read those too.

## The words in `signs`

| Word | What they did |
|---|---|
| `bait` | Asked for something only attackers ask for, such as `/.env` |
| `tripwire`, `called-out` | Walked into a trap of yours, or your own code called them an attacker |
| `traversal`, `injection`, `script`, `template`, `command`, `cloud-keys`, `header-split`, `pollution`, `exploit` | Sent a trick |
| `tool` | Used a program that's made for breaking in |
| `walked`, `refused`, `rejected`, `census`, `harvest` | Went through addresses or records one by one, or kept trying after your website said no |
| `accounts` | Had several people's logins, and tried to reach one person's things with another's. For that alone you get no message: it's only shown on your private page |
| `forged` | Showed a login that it had made up or changed |
| `sign-in` | Tried one wrong password after another |
| `many-names` | Tried a wrong password for one name after another, in a browser. It can also be [a whole office while your login is broken](limits.md#who-it-can-hit-by-mistake) |
| `stolen` | Used a key from the maze |
| `marked`, `followed` | Was caught before, and came back as somebody else |
| `disguise`, `mask`, `verb`, `bare-admin`, `probe` | Did several odd things that no visitor does |
| `loot` | Asked for personal data or a key without being signed in |

There may be more words later. Skip any you don't know.

## If your system doesn't answer

- Any answer from 200 to 299 is fine. Everything else means it didn't arrive. We don't follow redirects.
- We try each message again after 1, 5, 15 and 60 minutes, and then every three hours, for three days. New messages don't wait for that.
- While nothing arrives we try about once a minute at most. Once your system takes messages again, the others follow: usually right away, after three hours at the latest.
- We keep the last 200 messages. If there are more, the oldest `caught` ones go first, and `caught-more` tells you how many.
- Answer within five seconds, and do the work afterwards. If you answer too late, you get the same message again, with the same `id`. After six tries without any answer we give that message up.
- Your private page shows what went wrong. If a token has run out, press **Change** there, and paste the address and the new token. What's waiting is sent then.

## Is it really from us?

Every message is signed. The header `X-Cantic-Signature` is `sha256=` and the HMAC-SHA256 of the body. The secret is on your private page, and every website has its own. In Node:

```js
import { createHmac, timingSafeEqual } from "node:crypto";

// body: exactly as it came, before you read it as JSON
export function isFromCantic(body, header, secret) {
    const right = Buffer.from("sha256=" + createHmac("sha256", secret).update(body).digest("hex"));
    const given = Buffer.from(header ?? "");
    return given.length === right.length && timingSafeEqual(given, right);
}
```

**One private link for all your websites?** Then there's a second signature, made with one secret for all of them: `X-Cantic-Signature-All`. The secret is in the **Settings** of that page, and it's the same for websites you add later. A message about all of them only has this one.

The messages come from the addresses at [maze.cantic.ai/ips.txt](https://maze.cantic.ai/ips.txt).

## Amazon CloudWatch

By Amazon's guide, CloudWatch takes these messages as they are, with nothing in between.

1. In CloudWatch, open **Settings**, then **Logs**, and press **Generate API key**. Copy the secret.
2. Make a log group and a stream, and let the group take API keys:

   ```sh
   aws logs create-log-group --log-group-name cantic-maze --region us-east-1
   aws logs create-log-stream --log-group-name cantic-maze --log-stream-name alerts --region us-east-1
   aws logs put-bearer-token-authentication --log-group-identifier cantic-maze --bearer-token-authentication-enabled --region us-east-1
   ```

3. On your private page, paste this address, with your own region:

   ```
   https://logs.us-east-1.amazonaws.com/ingest/json?logGroup=cantic-maze&logStream=alerts
   ```

4. Behind `Authorization`, type `Bearer`, a space, and the secret.

For an alarm that leaves the summaries out, use this filter pattern: `{ $.summary IS FALSE }`.

Amazon's key runs out on the day you chose there. Your private page says so then. More in [Amazon's own guide](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_HTTP_Endpoints_StructuredJSON.html).

We haven't tried it on a live Amazon account yet. If something doesn't work, [tell us](https://github.com/vzdr/cantic-maze/issues).
