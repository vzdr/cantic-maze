## A million requests of real people

open-appsec makes a firewall. It recorded what people's browsers sent while they used well-known websites, and [published it](https://github.com/openappsec/waf-comparison-project) so that firewalls can be compared. We play every recording through the plugin, as one visitor of one website.

| | |
|---|---|
| Recordings, each of one person who browses for a while | 692 |
| Requests in them | 1,040,242 |
| Those that send something, such as a form | 240,554 |
| **People who were shut out** | **0** |
| Requests that were refused | 8 (0.0008%) |

They went to ad.doubleclick.net (8). ad.doubleclick.net is a server for advertisements that is sent whole web pages inside an address.

The same source has requests with a known trick in them. So many of those are recognised at the very first one, before the website has seen anything of it:

| The trick | Requests | Sent by a program | Sent by a browser |
|---|---|---|---|
| A question to the database in a field | 916 | 94.3% | 94.3% |
| A command in a field | 2,468 | 97.0% | 97.0% |
| A way out of a folder | 28,314 | 92.6% | 92.6% |
| XML that reaches for a file | 70 | 92.9% | 92.9% |
| The hole in Log4j | 220 | 100.0% | 100.0% |
| The hole in Bash | 48 | 89.6% | 89.6% |
| A script for somebody else's browser | 41,888 | 99.4% | 98.9% |
| Together | 73,924 | 96.7% | 96.4% |

A script for somebody else's browser counts in a form that somebody fills in who is not signed in, and in what a tool sends that somebody runs by hand. It does not in data that a page sends by itself, because pages send pieces of themselves all day, nor in fields where people put pages of theirs. The recordings do not say how the websites answered, so what the plugin goes by in the answers is not tried here.

What went wrong in this set we have put right, so it is no longer one that the plugin has never seen. Two older collections are: nothing went wrong in them, and so nothing was changed because of them. The plugin would refuse none of the 72,000 ordinary requests that [Spain's research council](https://www.tic.itefi.csic.es/dataset/) made up for a shop, and none of 19,304 [ordinary values of form fields](https://github.com/Morzeux/HttpParamsDataset).
