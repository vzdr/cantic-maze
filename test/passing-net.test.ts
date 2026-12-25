// Something goes wrong with one request in a way that nobody has thought of yet: it is that request's alone.

import * as http from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { standBefore, type Standing } from "../src/front.js";

const broken = vi.hoisted(() => ({ is: false }));
// Node itself refuses to write a request down, once broken.is is set.
vi.mock("node:http", async (original) => {
    const real = await original<typeof http>();
    return {
        ...real,
        request: (...how: Parameters<typeof http.request>) => {
            if (broken.is) {
                broken.is = false;
                throw new TypeError("nobody has thought of this");
            }
            return real.request(...how);
        },
    };
});

const said: string[] = [];
let [site, standing] = [undefined as http.Server | undefined, undefined as Standing | undefined];
beforeAll(async () => {
    const website = http.createServer((_req, res) => setTimeout(() => res.end("ok"), 100));
    await new Promise<void>((resolve) => website.listen(0, "127.0.0.1", resolve));
    site = website;
    standing = standBefore({ place: { protocol: "http:", host: "127.0.0.1", port: (website.address() as AddressInfo).port }, port: 0, host: "127.0.0.1", maze: null, say: (line) => said.push(line) });
    await vi.waitFor(() => expect(standing?.address()).not.toBeNull(), { timeout: 5_000 });
});
afterAll(async () => {
    site?.closeAllConnections();
    site?.close();
    await standing?.close();
});

it("whoever sent it is told that it could not be passed on, and everybody else has their answer", async () => {
    const at = `http://127.0.0.1:${standing?.address()?.port}`;
    const other = fetch(`${at}/order`);
    await new Promise((resolve) => setTimeout(resolve, 40));
    broken.is = true;
    const one = await fetch(`${at}/a?token=secret`);
    expect([one.status, await one.text()]).toEqual([502, "Bad Gateway\n"]);
    expect(await (await other).text()).toBe("ok");
    expect(await (await fetch(at)).text()).toBe("ok");
    expect(said.at(-1)).toBe("GET /a could not be passed on: nobody has thought of this");
});
