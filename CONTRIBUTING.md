# Contributing

**The best thing you can send us is a good visitor who could get locked out by mistake.** Open an issue and tell us what they did. Or write it as a test in `test/good.test.ts`.

**Something in the docs is hard to read?** Tell us which sentence. That helps too.

## Pull requests

This code runs inside other people's websites, so for now we write the changes ourselves. We read a pull request as a very exact description of a problem, and close it when our fix is in. We'll thank you by name in the changelog if you like.

## Setting up

`npm install`, `npm test`, `npm run typecheck`. That's all.

## Rules for this code

- It has no dependencies, and it stays that way.
- It never crashes a website, never makes a normal visitor wait, and never sends anything about one.
- If a change affects what we send, it needs a test that shows what leaves the website.
- Before something new can lock a visitor out, ask: could a link, an email or another website have made an innocent person send this?
- Don't post working attacks in issues or tests. Describe what an attack looks like, not how to do it.
