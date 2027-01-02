# Many websites, and one private link for all of them

One link opens the pages of all your websites. New ones join it, and messages about all of them can go to one place.

## Make the link

1. Open the private page of one of your websites, and press **All websites**.
2. Press **One private link for all of them**. Tick the websites you want on it.

It shows the websites whose page was opened in that browser. You can add the others later.

Keep the link to yourself. Whoever has it can see and change every website on the list. Do you look after websites for several customers? Then make a list for each of them.

**From the command line?** Run this on the computer you set them up with, outside your websites' folders. It asks whether you want one link for them:

```sh
npx @cantic/maze@latest open
```

**One Cloudflare Worker for all of them?** [Name them in one line](cloudflare.md#one-worker-for-many-websites), and you get the link as well.

## Add a website

Press **Add a website** on the page for all of them. Then pick one of these:

- **It's new:** type its address. It's on your list from the start.
- **You signed it up already:** tick it, or paste its private link. You can paste a hundred at once, one on a line.
- **You have its code:** copy the line that's shown there, and put your website's address in it. Run it in the website's folder.

Do you set up a new website on the same computer as the others? Then the command asks whether it goes on your list. If you made the link on your page, the command doesn't know it yet, and tells you what to type.

In a script nobody can answer, so name your list. Do the same if you have several lists:

```sh
npx @cantic/maze@latest new.yoursite.com --list "$MY_LIST"
```

`MY_LIST` is your list's private link. Keep it with your other secrets, and out of your repository. If it's empty, the command stops and changes nothing.

## Messages

Open **Settings** on the page for all of them, and say where messages go. That counts for every website there, also for those you add later.

- **Does one need another place?** Say so on that website's own page. It keeps that place.
- **Once a week** there's one message about all of them. It says where attackers were, and which websites need you.
- **Do you take a website off the list?** Then messages about it no longer go to your list's place. If it wrote there before it was on the list, it still does.
- **Your own system** can check each message with [one secret for all of them](your-own-system.md#is-it-really-from-us).

## Start carefully

In the same settings, switch on **New websites only watch at first**. From then on, a website that joins before it's live locks out nobody. It only lists who it would have locked out. You switch the lock on for each of them when you're ready. [From there to the lock](watch-first.md)

## Good to know

- **Does somebody have your link who shouldn't?** Press **Make a new one**. The old one is dead at once, for every website. You need a passkey for that, so save one now.
- **Each website still has its own link.** Give somebody that one if they should only see that website. They don't see your other websites, or where your messages go.
- **Three things need a website's own link:** saving a passkey for it, making it a new link, and putting it on another list.
- **A website is on one list at a time.** If it's on another one, your page asks before it moves.
- **Don't want it any more?** Press **Give it up**. Your websites stay protected, and each has its own page. Check first that you have their own links.
