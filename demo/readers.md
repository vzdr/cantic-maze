## The same trick in 123 ways to write it

A form can be written in many ways, and every website reads it with something of its own. Whoever wants to get past a guard writes it in a way that the website reads and the guard does not: behind 200,000 letters, pressed with gzip, in letters of two bytes, under the name of a picture, or with the last piece sent three seconds late. We wrote one field with a trick for a database in it in all the ways we know of ([demo/ways.mjs](demo/ways.mjs)) and sent each to what websites really read forms with: Express 5, JSON; Express 5, forms; Express 5, plain forms; Express 4, JSON; Express 4, forms; multer; busboy; formidable; multiparty; co-body, as in Koa; Fastify; Hono; request.json(); request.formData(); request.text(), read as a form; JSON5.

| | |
|---|---|
| Ways to write it that at least one of them reads | 123 |
| Tries, signed in and not, at a website that reads it so | 1,278 |
| The website was given the trick without the plugin | 1,278 |
| **The website was given the trick with the plugin** | **0** |

If you know one more, please add it.
