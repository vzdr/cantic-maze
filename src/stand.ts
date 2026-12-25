// What the container starts to stand in front of a website (../launcher/main.go), and nothing besides: the installer (cli.ts) stays unread. On a small machine that is worth it.

import { standAs } from "./keep.js";

void standAs(process.argv.slice(2));
