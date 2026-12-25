// Plays the same scenes against the demo shop with something else in front of it, such as a firewall:
//
//   docker network create beside
//   for shop in alone behind; do docker run -d --name $shop --network beside -e PORT=3000 -e HOST=0.0.0.0 -v "$PWD/demo:/demo:ro" -p $((3000 + ${#shop})):3000 python:3.13-slim python /demo/python-shop.py; done
//   docker run -d --name firewall --network beside -p 3010:8080 -e BACKEND=http://behind:3000 -e REAL_IP_HEADER=X-Forwarded-For -e SET_REAL_IP_FROM=0.0.0.0/0 owasp/modsecurity-crs:nginx-alpine
//   node demo/beside.mjs 3005 3010 "ModSecurity with the OWASP Core Rule Set"
//
// The first port is the shop by itself, and the second the shop behind it. Two scenes are left out, because they ask for something that only the plugin
// has: a button for the owner, and a search engine that is answered as if nobody were there.
import { FIRST, HUNTERS, NAME, play, VISITORS } from "./scenes.mjs";

const [alone, behind, what = "what stands in front"] = process.argv.slice(2);
const isOurs = ([does]) => /the owner pressed|^a search engine/.test(does);
const [without, withIt] = [await play(Number(alone)), await play(Number(behind))];
const said = (list, of, isWrong) => list.map((one, at) => ({ does: one[0], isLeftOut: isOurs(one), ...of[at] })).filter(({ isLeftOut }) => !isLeftOut).map((one) => ({ ...one, isWrong: isWrong(one) }));
const parts = { "go straight for a hole": said(FIRST, withIt.first, ({ got }) => got), "hunt for one": said(HUNTERS, withIt.hunters, ({ got }) => got), "just use the shop": said(VISITORS, withIt.visitors, ({ got }) => !got) };
const plain = { "go straight for a hole": said(FIRST, without.first, ({ got }) => !got), "hunt for one": said(HUNTERS, without.hunters, ({ got }) => !got), "just use the shop": said(VISITORS, without.visitors, ({ got }) => !got) };
if (Object.values(plain).flat().some(({ isWrong }) => isWrong)) {
    throw new Error("The shop does not answer by itself as it should, so there is nothing to compare.");
}
console.log(`${what}, in front of the shop (${NAME}):`);
for (const [part, all] of Object.entries(parts)) {
    const wrong = all.filter(({ isWrong }) => isWrong);
    console.log(`\n${wrong.length} of ${all.length} that ${part} ${part === "just use the shop" ? "were refused something" : "got what they came for"}`);
    wrong.forEach(({ does }) => console.log(`  ${does}`));
}
