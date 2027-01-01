# What leaves my site?

**About normal visitors: nothing.** They never get a cookie from us either.

In WordPress and other PHP, your own people get one once they're signed in to the back office. It says that this browser is one of yours, so it's never locked out. It stays between that browser and your site.

This is everything our service is told:

| When | What is sent |
|---|---|
| A normal visitor opens a page | Nothing |
| Your site has just gone live and has no key yet | Your site's number, which isn't a secret |
| You named addresses for the maze (`CANTIC_DECOYS`) | Those addresses |
| Someone asks for a maze address | The method, the address, their network address, the browser's name, and what kind of answer they want |
| A locked-out visitor asks for something, also one locked out by mistake | The same, plus what's behind the `?` in the address. Tokens, codes and email addresses in it are removed first, as far as the plugin recognises them. If their login is locked out, a code for it too, so that every copy of your site knows it. On Cloudflare also a code for each cookie of theirs that could be a login, so that a colleague with the same browser isn't locked out with them. Nobody can turn such a code back into the login |
| Someone is inside the maze, where nothing is real | The whole request |
| Your site gives customer data or a key to someone who isn't signed in | Which address it was, whether it was customer data or a key, and the first word of the tool's name, such as "curl". Not who asked, and not what your site answered |
| One of your own servers asks for many visitors | A made-up name for that server. Nothing about the visitors |
| You press **Connect Cloudflare** or **Let our server in** | Cloudflare lets us into your account, for about a minute. [We use that once](cloudflare.md#set-it-up), give it back, and keep only the name of the Worker and the number of the rule we made |
| You want help and leave your email address, in the installer or on your page | That address. You never have to. We only write to you about your site, and you can take it back on your page |

Cookies and your visitors' logins are never sent.

**Where it goes:** to servers in the United States. What an attacker did is deleted thirty days after we last saw them. If you have us [write to a system of your own](your-own-system.md), we also keep its address and the headers it wants, until you disconnect it. A copy from before an update of our server may stay for some weeks more. You can delete everything yourself, on your page.

**Don't want any of that?** [Run it without our server](alone.md). Then your site never sends us anything.

## Check it yourself

Set `CANTIC_LOG=1`. Everything the plugin sends is then written to your own log first, word for word. Only your key is left out.

The rules it follows are at the top of [`src/core.ts`](../src/core.ts).

## Does anyone have to wait?

Normal visitors never wait for our service, unless you ask for that. There are two ways, and with both it's a second and a half at most:

- Your own code uses [`isHeld`](cloudflare.md#if-some-addresses-go-around-the-plugin). Then they sometimes wait for the plugin's newest list.
- You set [`CANTIC_START=wait`](cloudflare.md#the-first-visitors-of-a-new-copy). Then the first ones wait after each start of your site.

Three short waits can happen on your own machine:

- **When someone sends something,** it's checked before your site gets it. That takes no time you'd notice, unless it arrives slowly. Then your site gets the first part after half a second, or after three seconds if the sender said how much is coming.
- **When a tool that isn't signed in gets data,** the answer is checked first. A streamed answer, such as a chat, starts a tenth of a second later.
- **Right after your site starts,** robots.txt and suspicious requests can wait up to a second and a half. So can someone who was locked out before, if your site had no visitors for a while.

## On Vercel, and with an older `middleware` file

There the plugin can't see how your site answered. So it sometimes asks your site once more:

- about 1 in 100 requests in an app with many users
- about 1 in 10 for a bot that reads every page
- about 1 in 6 in a back office where staff open one record after another
- the first 30 records of each kind that a tool such as curl reads with someone's login

For normal visitors your own code still runs once per request. Addresses that sound like an action, such as `/api/jobs`, are never asked twice.
