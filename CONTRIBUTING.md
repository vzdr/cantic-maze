# Contributing

The most useful thing you can send is a good visitor that could be held by mistake. Write in an issue what they did, or play it out in `test/good.test.ts` the way it really behaves.

This code runs inside other people's websites, so nothing goes in that two of us have not read. We are few, and for now we write the changes ourselves: a pull request is read as a very exact description of a problem, and is closed when the change is in. You are named in the changelog if you like.

- `npm install`, `npm test` and `npm run typecheck` are all there is to setting up.
- The plugin has no dependencies, and stays that way.
- It runs inside other people's websites. It may never throw, never make an ordinary visitor wait, and never send anything about one. A change that touches what is sent needs a test that says what leaves.
- Before anything new may hold a visitor, ask who else could have made that person's software send it: a link, a picture in an email, another website's page.
- Attack recipes do not belong in issues or tests. A sign is described by what it looks like, not by how to use it.
