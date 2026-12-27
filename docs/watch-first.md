# Watch first, then lock

For a site where locking out one customer would be one too many. You try it on your live site, and nobody notices.

## 1. Only watch

On your private page, open **Settings** and switch off **Hold what is caught hunting**. Or set `CANTIC_HUNT=watch` where your site runs.

From then on nobody is locked out. Your page lists who would have been.

It can't switch itself on either. A copy of your site that starts while our service is down can't ask what you chose. It then goes by what you chose before. If it doesn't know that, it only watches.

## 2. Give it a week or two

Do that on each live site. A test site never sees your customers, so it tells you nothing about them.

## 3. Look at the people

Your page says how many visitors it would have locked out, and how many of them came in a person's browser. Look at each of those: what did they ask for?

- **A partner's program, or your own monitoring?** Put the addresses that it needs into `CANTIC_NEVER`. Your own security scanner goes into `CANTIC_SCANNERS`.
- **A customer?** Then we have something to fix. [Tell us](https://github.com/vzdr/cantic-maze/issues), without names or network addresses, and keep watching until it's fixed.

## 4. Switch it on, one site at a time

Start with the site where a mistake costs least. First do two things:

- **Tell it where to write to you,** under **Settings**: Slack, Teams or [your own system](your-own-system.md). You get a message when somebody in a browser is locked out, a few a day at most.
- **Tell your support team.** Nobody who is locked out sees an error. They'll say "I keep getting logged out". Then look for their network address on your page, and press **Let it go**. They're back within a minute.

Then press **Lock attackers out** on that site's page.

## 5. If you change your mind

Switch **Hold what is caught hunting** off again. Every copy of your site hears of that within a minute, or with its next visitor, and lets everyone go. It stays off until you switch it on, whatever you deploy.

To switch off the whole plugin, set `CANTIC_SITE_KEY=off`.

## For your change log

Do you have to tell a customer or an auditor before you change something? Start from this, and check it against your own setup.

| | |
|---|---|
| **What changes** | Our website recognises automated attackers by what they do. Whoever is caught sees our website as somebody who isn't logged in sees it, for an hour or a day |
| **For everyone else** | Nothing changes |
| **Where it runs** | Inside our own website, or in our own Cloudflare Worker |
| **What leaves our systems** | What those who were caught asked for, their network address, and the name of their browser or program. [The whole list](privacy.md) |
| **Where that goes** | To Cantic's service, on Microsoft Azure in the United States, behind Cloudflare. It answers those who were caught with a made-up company, and nobody else |
| **If that service is down** | Our website carries on, and so does the lock |
| **If the plugin itself fails** | Our website answers as if it wasn't there |
| **How we tested it** | It only watched our live website for … days. It would have locked out … visitors. … of them were customers |
| **How we undo it** | With one switch. It takes about a minute |

Should nothing leave your systems, and nobody be shown anything made up? [Run it without our server](alone.md). Then there's only the lock.
