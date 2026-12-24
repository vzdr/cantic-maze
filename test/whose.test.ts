// Whose a telephone in an answer is (whose.ts): a customer's, that is for nobody who is not signed in, or a shop's, that is there for everybody.

import { describe, expect, it } from "vitest";

import { lootIn } from "../src/leaks.js";
import { rules } from "../src/rules.js";
import { withoutPlaces } from "../src/whose.js";

const FOUR = [1, 2, 3, 4];
const person = (id: number) => ({ id, name: `Ana ${id}`, phone: `+34 600 000 10${id}` });
const shop = (id: number) => ({ id, name: `Hall ${id}`, street: `Calle Real ${id}`, phone: `+52 951 000 00${id}` });
const [PEOPLE, SHOPS] = [FOUR.map(person), FOUR.map(shop)];
const loot = (address: string, said: unknown) => lootIn(address, "application/json", JSON.stringify(said), "shop.example.com", "", false);

describe("a telephone in an answer", () => {
    it.each<[string, string, unknown]>([
        ["who works in a shop", "/api/x", PEOPLE.map((one) => ({ ...one, office: shop(one.id) }))],
        ["the people of an office", "/api/x", { office: { ...shop(1), people: PEOPLE } }],
        ["the people of each shop", "/api/x", { stores: [{ ...shop(1), crew: PEOPLE }] }],
        ["who has booked a table", "/api/x", { data: { restaurant: { ...shop(1), tables: [{ number: 7, bookings: PEOPLE }] } } }],
        ["who comes to a party", "/api/events", [{ title: "Party", venue: shop(1), guests: PEOPLE }]],
        ["who lives there", "/api/x", FOUR.map((id) => ({ last_name: `Ruiz ${id}`, location: { street: `Calle Real ${id}` } }))],
        ["who works when", "/api/shifts", PEOPLE.map((one) => ({ ...one, hours: "9:00-17:00" }))],
        ["a customer, in a shop's own part of a website", "/api/shop/klanten", { data: { items: PEOPLE } }],
        ["a customer who has not said where they live", "/api/shop/klanten", PEOPLE.map((one) => ({ ...one, address: null, city: "", location: {} }))],
        ["a customer who comes from somewhere, and by some way", "/api/shop/klanten", PEOPLE.map((one) => ({ ...one, country: "ES", via: "the website" }))],
        ["who gets the news, where an address is a mail address", "/api/shop/klanten", FOUR.map((id) => ({ name: `Ana ${id}`, address: `ana.${id}@mail${id}.net` }))],
        ["a customer who has, and has a surname", "/api/shop/klanten", PEOPLE.map((one) => ({ ...one, last_name: "Ruiz", address: { street: "Calle Real 1", phone: one.phone } }))],
        ["a customer at an address that says so", "/wp-json/shop/v1/customers/search", PEOPLE.map((one) => ({ ...one, street: "Calle Real 1" }))],
        ["who visits a shop", "/api/shops/12/visitors", PEOPLE],
        ["who gets the news of a shop", "/api/stores/12/newsletter.json", PEOPLE],
        ["whose child goes to a school", "/api/schools/7/parents", PEOPLE],
    ])("is somebody's: %s", (_whose, address, said) => {
        expect(loot(address, said)).toBe("people");
    });

    it.each<[string, string, unknown]>([
        ["in a list of them, which need not say where they are", "/api/stores", { data: { items: PEOPLE } }],
        ["in a list that is called so", "/api/x", { nearby: { stores: PEOPLE } }],
        ["in a list as GraphQL has it", "/graphql", { data: { shops: { edges: SHOPS.map((node) => ({ cursor: "a", node })) } } }],
        ["with a telephone for each thing", "/api/shop/info", { name: "Acme", support: person(1), sales: person(2), press: person(3) }],
        ["with one for each thing, below its city", "/api/shop/oaxaca", { ...shop(1), support: person(1), sales: person(2), press: person(3) }],
        ["in a shop's own part of a website, on a map", "/api/shop/oaxaca", PEOPLE.map((one) => ({ ...one, lat: 17.06, lng: -96.7 }))],
        ["there, as maps write it", "/api/shop/oaxaca", { type: "FeatureCollection", features: PEOPLE.map((properties) => ({ type: "Feature", geometry: { type: "Point", coordinates: [1, 2] }, properties })) }],
        ["there, with how to reach it on its own", "/api/shop/oaxaca", PEOPLE.map((contact) => ({ contact, address: { city: "Oaxaca" } }))],
        ["for those who run it", "/api/admin/stores", SHOPS],
        ["where somebody booked a table", "/api/bookings", FOUR.map((id) => ({ id, restaurant: shop(id) }))],
        ["where a flat is let", "/api/x", FOUR.map((id) => ({ title: "Flat", agency: person(id) }))],
        ["where a class is", "/api/x", FOUR.map((id) => ({ name: "Yoga", location: shop(id) }))],
    ])("is a shop's: %s", (_whose, address, said) => {
        expect(loot(address, said)).toBeNull();
    });

    it("is told apart in an answer that ends in the middle, wherever that is", () => {
        const text = JSON.stringify({ stores: SHOPS, results: SHOPS.map(({ street, ...one }) => ({ ...one, street })) });
        for (let end = 0; end <= text.length; end++) {
            // The last of them may not have said yet where it is.
            expect((withoutPlaces(text.slice(0, end), "/api/shop/x").match(/\+52 951 000 00\d/g) ?? []).length, text.slice(0, end)).toBeLessThanOrEqual(1);
        }
        const theirs = JSON.stringify({ stores: SHOPS, customers: PEOPLE });
        expect(withoutPlaces(theirs.slice(0, -3), "/api/x").match(/\+34 600 000 10\d/g)).toHaveLength(4);
    });

    it("is told apart in whatever is no JSON by the address alone", () => {
        const table = "name,phone\nHall,+52 951 000 001\nPark,+52 951 000 002\n";
        expect(["/files/stores.csv", "/files/customers.csv", "/shop/export.csv", "/shop/all-of-them.csv"].map((address) => withoutPlaces(table, address))).toEqual(["", table, table, table]);
        for (const text of ["", "}", "]]]}", '"', '"\\', '{"a', "{]", '"a":}', "[[[[", '{"a":"\\\\"}']) {
            expect(withoutPlaces(text, "/api/x").replaceAll(" ", ""), text).toBe(text);
        }
    });
});

describe("whose a telephone is", () => {
    // Every number up to two milliards comes up once before one comes up again, in an order that looks like none.
    let seed = 7;
    const any = (most: number) => (seed = (seed * 48_271) % 2_147_483_647) % most;
    const oneOf = <One>(all: One[]): One => all[any(all.length)];
    const OTHERS = ["people", "crew", "bookings", "data", "items", "contact", "address", "geometry", "x", "", "stre\\et", 'a"b', "{", "año"];
    const PLACES = ["venue", "store", "stores", "office", "agencies", "location", "Location", "locations"];
    const SAID: [string, unknown][] = [
        ["street", "Calle Real 1"], ["street", ""], ["city", null], ["lat", -96.7], ["lng", true], ["coordinates", [-1, 2]], ["address", {}], ["address", []], ["dirección", "Calle Real 1"],
        ["last_name", "Ruiz"], ["last_name", ""], ["nickname", "Ana"], ["note", 'a "quoted" } and { \\'], ["note", "\\"], ["note", "]["], ["note", '"phone":"+99 999 999 999"'],
    ];
    let phones = 0;
    const made = (names: string[], depth = 0): unknown => {
        const all: [string, unknown][] = [];
        for (let left = any(5); left > 0; left--) {
            const what = any(10);
            all.push(
                what < 3 ? ["phone", `+34 ${String(100_000_000 + phones++)}`] : what < 6 || depth > 5 ? oneOf(SAID) : [oneOf(names), what < 8 ? made(names, depth + 1) : Array.from({ length: any(3) }, () => made(names, depth + 1))],
            );
        }
        return Object.fromEntries(all);
    };
    const written = (said: unknown) => JSON.stringify(said, null, any(2) * 2);
    const phonesIn = (text: string) => [...text.matchAll(/"phone"\s*:\s*"(\+34 \d+)"/g)].map(([, phone]) => phone).sort();

    /** The same worked out in another way: from what the text says once it is read, from the outside in. */
    function theirPhones(address: string, said: unknown): string[] {
        const { addresses, leaks } = rules();
        const { places, peoples, whose } = leaks;
        const last = address.replace(whose.follows, "").split("/").filter((part) => !addresses.record.test(part)).pop();
        const isAboutThem = places.test(`/${last}`);
        const isEmpty = (value: unknown) => value === null || value === true || value === "" || (typeof value === "object" && Object.keys(value).length === 0);
        const has = (one: RegExp, thing: unknown) => typeof thing === "object" && thing !== null && !Array.isArray(thing) && Object.entries(thing).some(([name, value]) => one.test(name) && !isEmpty(value));
        const found: string[] = [];
        // inIt is whether it stands in a place, and isNear whether it is enough to say where it is.
        const look = (value: unknown, name: string, holder: unknown, inIt: boolean, isNear: boolean): void => {
            if (value === null || typeof value !== "object") {
                if (name === "phone" && !inIt) {
                    found.push(value as string);
                }
                return;
            }
            const isCalled = places.test(`/${name}`) && !(/^location$/i.test(name) && has(whose.person, holder));
            if (Array.isArray(value)) {
                value.forEach((one) => look(one, "", null, isCalled, inIt || isNear));
                return;
            }
            const isPerson = !inIt && !isCalled && has(whose.person, value);
            const isOne = inIt || isCalled || (isNear && !isPerson && has(whose.at, value));
            Object.entries(value).forEach(([key, inner]) => look(inner, key, value, isOne, isNear && !isPerson && !isOne));
        };
        look(said, "", null, isAboutThem && !peoples.test(address), !peoples.test(address) ? places.test(address) : isAboutThem);
        return isAboutThem && !peoples.test(address) ? [] : found.sort();
    }

    it.each(["/api/x", "/api/stores", "/api/shop/oaxaca", "/api/orders", "/api/admin/stores", "/api/stores/7/guests", "/api/stores/7/details", "/api/shop/customers"])("is the same in two ways of working it out, at %s", (address) => {
        for (let time = 0; time < 3000; time++) {
            const said = any(3) === 0 ? Array.from({ length: any(4) }, () => made([...PLACES, ...OTHERS])) : made([...PLACES, ...OTHERS]);
            const text = written(said);
            expect(phonesIn(withoutPlaces(text, address)), text).toEqual(theirPhones(address, said));
        }
    });

    it("is somebody's wherever nothing is called a shop", () => {
        for (let time = 0; time < 3000; time++) {
            const text = written(made(OTHERS));
            expect(phonesIn(withoutPlaces(text, "/api/x")), text).toEqual(phonesIn(text));
        }
    });
});
