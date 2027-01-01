import { describe, expect, it } from "vitest";

import { createScales, ROAMING } from "../src/weigh.js";
import { createWorth, type Passing } from "../src/worth.js";

// On a platform that does not show the plugin how the website answered, every answer it sees costs a second
// pass through the website's proxy, and some hosts are paid by the request. So these say what ordinary use
// of a website costs, and that whoever hunts is seen all the same.

/** A website on such a platform: what it answers, and how many of the requests to it went through the plugin. */
function website(statusOf: (pathname: string, one: Passing) => number = () => 200) {
    let clock = 1_800_000_000_000;
    const scales = createScales(() => clock);
    const worth = createWorth(() => clock, (visitor) => scales.unproven(visitor), (visitor, pathname) => scales.roams(visitor, pathname, ROAMING));
    const all = { asked: 0, seen: 0 };
    const ask = (pathname: string, who: Partial<Passing> & { from: string }): boolean => {
        const { from, ...rest } = who;
        const one: Passing = { pathname, isProgram: true, bare: true, signsIn: false, visitor: `${from} itself`, crowd: `${from} browsers`, network: from, shared: false, ...rest };
        clock += 200;
        all.asked++;
        const isSeen = worth.seeing(one);
        if (isSeen) {
            all.seen++;
            const status = statusOf(pathname, one);
            worth.seen(one, status);
            if (one.isProgram) {
                scales.answered(one.visitor, { method: "GET", pathname, bare: one.bare }, status, one.network);
            }
        }
        return isSeen;
    };
    return { ask, all, worth, pass: (ms: number) => (clock += ms) };
}

const letters = "abcdefghijklmnopqrstuvwxyz".split("");
const names = letters.flatMap((one) => letters.map((other) => `${one}${other}-item`));

describe("what ordinary use costs", () => {
    it("next to nothing for an app with many users, each signed in and here for a moment", () => {
        const { ask, all } = website();
        for (let user = 0; user < 300; user++) {
            const from = `198.51.${user >> 8}.${user & 255}`;
            for (const address of ["/api/me", "/api/feed", "/api/orders", `/api/orders/${5000 + user}`, "/api/settings", "/api/feed"]) {
                ask(address, { from, bare: false });
            }
        }
        expect(all.asked).toBe(1800);
        expect(all.seen).toBeLessThan(20);
    });

    it("little for something that reads every page there is", () => {
        const { ask, all } = website();
        for (const name of names.slice(0, 600)) {
            ask(`/blog/${name}`, { from: "203.0.113.5" });
        }
        // Side by side, five of them are enough to know the rest by.
        expect(all.seen).toBeLessThan(30);
        for (const name of names.slice(0, 400)) {
            ask(`/${name}`, { from: "203.0.113.5" });
        }
        // At the top each stands for itself. Of one that is given them all, one in eight is looked at.
        expect(all.asked).toBe(1000);
        expect(all.seen).toBeLessThan(90);
    });

    it("little for the people in a back office, who open one order after another all day", () => {
        const { ask, all, pass } = website();
        const staff = { from: "203.0.113.9", isProgram: false, bare: false };
        for (let hour = 0; hour < 8; hour++) {
            for (let number = 0; number < 100; number++) {
                ask(`/api/orders/${hour * 100 + number}`, staff);
            }
            for (const name of names.slice(0, 25)) {
                ask(`/api/${name}`, staff);
            }
            pass(55 * 60_000);
        }
        expect(all.asked).toBe(1000);
        expect(all.seen).toBeLessThan(200);
    });

    it("little for a tool that reads all that there is with a login, though what it is told is compared with what it is told with the next one", () => {
        const [compared, alone] = [true, false].map((isCompared) => {
            const { ask } = website();
            return (kind: string, many: number) => Array.from({ length: many }, (_, nth) => ask(`/api/${kind}/${nth}`, { from: "198.51.100.7", bare: false, walker: "a login", isCompared }));
        });
        const timesSeen = (all: boolean[]) => all.filter(Boolean).length;
        const products = compared("products", 1000);
        // The first ones are each seen, and so are as many of every kind.
        expect([products.slice(0, 30), compared("letters", 30)]).toEqual([Array(30).fill(true), Array(30).fill(true)]);
        expect(timesSeen(products) - timesSeen(alone("products", 1000))).toBeLessThanOrEqual(30);
        expect(timesSeen(products)).toBeLessThan(200);
    });

    it("nothing for a monitor, once it was given the same a few times, and nothing for visitors in a browser", () => {
        const { ask, all } = website();
        for (let minute = 0; minute < 500; minute++) {
            ask("/api/health", { from: "203.0.113.20" });
        }
        expect(all.seen).toBeLessThan(30);
        const before = all.seen;
        for (let visitor = 0; visitor < 100; visitor++) {
            const from = `198.51.100.${visitor}`;
            for (const address of ["/", "/pricing", "/api/me", "/api/products", "/api/cart", "/api/cart/items", "/about"]) {
                ask(address, { from, isProgram: false, bare: visitor % 2 === 0 });
            }
        }
        expect(all.seen).toBe(before);
    });
});

describe("whoever hunts", () => {
    it("is seen at every address where nobody like it was given anything", () => {
        const { ask, all } = website((_, one) => (one.isProgram ? 401 : 200));
        // The website's own staff is given all of it, in their browsers, from many places.
        for (let person = 0; person < 6; person++) {
            for (const name of names.slice(0, 20)) {
                ask(`/api/${name}`, { from: `198.51.100.${person}`, isProgram: false, bare: false });
            }
        }
        for (const [bare, from] of [[true, "203.0.113.30"], [false, "203.0.113.31"]] as [boolean, string][]) {
            const before = all.seen;
            for (const name of names.slice(0, 20)) {
                ask(`/api/${name}`, { from, bare });
            }
            expect(all.seen - before).toBe(20);
        }
    });

    it("is seen at each record it is refused, from the fourth on, though others are given theirs there", () => {
        const { ask, all } = website((_, one) => (one.network === "203.0.113.40" ? 403 : 200));
        for (let user = 0; user < 10; user++) {
            ask(`/api/orders/${user}`, { from: `198.51.100.${user}`, bare: false });
        }
        const before = all.seen;
        for (let number = 0; number < 30; number++) {
            ask(`/api/orders/${900 + number}`, { from: "203.0.113.40", bare: false });
        }
        expect(all.seen - before).toBe(27);
    });

    it("is watched closely again from its first refusal, however well it behaved before", () => {
        let isThere = true;
        const { ask, all } = website(() => (isThere ? 200 : 404));
        const from = "203.0.113.50";
        for (const name of names.slice(0, 60)) {
            ask(`/${name}`, { from });
        }
        isThere = false;
        const before = all.seen;
        for (const name of names.slice(60, 120)) {
            ask(`/old/${name}`, { from });
        }
        // One in eight at first, and then every one.
        expect(all.seen - before).toBeGreaterThanOrEqual(52);
        // In a browser as well: staff that opens fifty orders of theirs is looked at now and then, and one that is refused every time.
        const other = website((pathname) => (Number(pathname.split("/").at(-1)) < 50 ? 200 : 403));
        const person = { from: "203.0.113.51", isProgram: false, bare: false };
        for (let number = 0; number < 50; number++) {
            other.ask(`/api/orders/${number}`, person);
        }
        const looked = other.all.seen;
        expect(looked).toBeLessThan(14);
        for (let number = 50; number < 110; number++) {
            other.ask(`/api/orders/${number}`, person);
        }
        expect(other.all.seen - looked).toBeGreaterThanOrEqual(52);
    });

    it("is seen at every sign-in it tries as a program, and in a browser after ten", () => {
        const { ask, all } = website(() => 401);
        for (let attempt = 0; attempt < 15; attempt++) {
            ask("/api/login", { from: "203.0.113.60", signsIn: true });
        }
        expect(all.seen).toBe(15);
        for (let attempt = 0; attempt < 15; attempt++) {
            ask("/api/login", { from: "203.0.113.61", isProgram: false, signsIn: true });
        }
        expect(all.seen).toBe(20);
    });
});
