// Files of Docker Compose: they are read as everybody writes them, and what stands in front of a website goes before the words that start it there. Everything else stays to the letter.

import { describe, expect, it } from "vitest";

import { placedBefore, type Service, servicesIn, wordsOf } from "../src/compose.js";
import { takenOut } from "../src/dockerfile.js";
import type { Folder } from "../src/starts.js";
import { textOf, textsOf, under, type Yaml, yamlOf } from "../src/yaml.js";

const NUMBER = `cs_${"ab".repeat(16)}`;
const folder: Folder = { kind: "in Python, on Django", read: () => null, code: () => [] };

/** What a file says, without where. */
const plain = (yaml: Yaml): unknown => (yaml.kind === "map" ? Object.fromEntries(yaml.entries.map(([name, its]) => [name, plain(its)])) : yaml.kind === "list" ? yaml.items.map(plain) : yaml.text);

describe("a file in YAML", () => {
    it("is read in every way that people write such files", () => {
        const text = `---
# The shop.
x-app: &app
  image: "shop:1.0" # ours
  environment: { DEBUG: '0', "A B": it''s, LIST: [1, two, "th,ree"] }
services:
    web:
        <<: *app
        command: >-
            gunicorn shop.wsgi
            -b 0.0.0.0:8000

        ports: ["80:8000",
          '443:8443']
        labels:
        - a=b#c
        - "x: y"
        healthcheck: {test: [CMD, curl, -f, http://localhost:8000/up]}
    db:
        image:   postgres:17
        command: |
            one
              two
        volumes:
          - type: bind
            source: ./data   # here
            target: /data
          -
            type: volume
        empty:
        tilde: ~
        long: a text that
          goes on
last: "a \\"quoted\\" \\u00fc"
...
`;
        const yaml = yamlOf(text);
        expect(yaml === null ? null : plain(yaml)).toEqual({
            "x-app": { image: "shop:1.0", environment: { DEBUG: "0", "A B": "it''s", LIST: ["1", "two", "th,ree"] } },
            services: {
                web: {
                    "<<": { image: "shop:1.0", environment: { DEBUG: "0", "A B": "it''s", LIST: ["1", "two", "th,ree"] } },
                    command: "gunicorn shop.wsgi -b 0.0.0.0:8000",
                    ports: ["80:8000", "443:8443"],
                    labels: ["a=b#c", "x: y"],
                    healthcheck: { test: ["CMD", "curl", "-f", "http://localhost:8000/up"] },
                },
                db: { image: "postgres:17", command: "one\n  two\n", volumes: [{ type: "bind", source: "./data", target: "/data" }, { type: "volume" }], empty: "", tilde: "~", long: "a text that goes on" },
            },
            last: 'a "quoted" ü',
        });
        // What was taken over from another place is there under its own name.
        expect(textOf(under(yaml ?? undefined, "services", "web", "image"))).toBe("shop:1.0");
        expect(textsOf(under(yaml ?? undefined, "services", "web", "ports"))).toEqual(["80:8000", "443:8443"]);
        expect(under(yaml ?? undefined, "services", "web", "nothing", "at all")).toBeUndefined();
        // Each text is known by where it stands.
        const command = under(yaml ?? undefined, "services", "web", "command");
        expect(command?.kind === "text" && text.slice(command.from).startsWith("gunicorn shop.wsgi")).toBe(true);
    });

    it("is not read at all where something in it is not known: nobody is told what was only guessed", () => {
        for (const text of ["a: b: c", "a:\n\tb: c", "? a\n: b", "a: *nobody", "a: [1, 2", 'a: "b" c', "a: |2\n   b", "a: b\n c: d", "- a\nb: c", "a: 1\n---\nb: 2", 'a: "never ends']) {
            expect(yamlOf(text), text).toBeNull();
        }
        // Whatever is put in there, it comes to an end.
        const signs = ["a", ":", " ", "\n", "-", "[", "]", "{", "}", '"', "'", "#", "&", "*", "|", ">", "!", ",", "  ", "x: ", "- "];
        let seed = 7;
        for (let nth = 0; nth < 4000; nth++) {
            const text = Array.from({ length: 12 }, () => signs[(seed = (seed * 48271) % 2147483647) % signs.length]).join("");
            expect(() => yamlOf(text), JSON.stringify(text)).not.toThrow();
        }
    });
});

describe("a service", () => {
    it("says what it is made from, what starts it and how it is reached", () => {
        const text = `x-web: &web
  build:
    context: .
    dockerfile: docker/Dockerfile
    target: production
services:
  web:
    <<: *web
    command: ["gunicorn", "shop"]
    ports: ["127.0.0.1:80:8000/tcp", "\${WEB_PORT:-81}:\${PORT:-8001}", 9000, { target: 8002, published: "82", protocol: tcp }]
    networks: { front: { aliases: [shop] }, back: }
    labels: { traefik.enable: "true" }
  worker:
    <<: *web
    command: celery -A shop worker
    expose: ["9001"]
    networks: [back]
  db:
    image: postgres:17
    entrypoint: /start
    build:
      dockerfile_inline: FROM postgres
`;
        const [web, worker, db] = servicesIn(text) as Service[];
        const build = { context: ".", dockerfile: "docker/Dockerfile", target: "production" };
        expect(web).toMatchObject({ name: "web", image: "", build, isOwnCommand: true, hasEntrypoint: false, expose: [], networks: ["front", "back"], labels: ["traefik.enable=true"] });
        expect(web.ports).toEqual([{ outside: "127.0.0.1:80", inside: 8000 }, { outside: "${WEB_PORT:-81}", inside: 8001 }, { outside: "", inside: 9000 }, { outside: "82", inside: 8002 }]);
        expect([web, worker].map(wordsOf)).toEqual([["gunicorn", "shop"], ["celery", "-A", "shop", "worker"]]);
        expect(worker).toMatchObject({ build, expose: [9001], networks: ["back"] });
        expect(db).toMatchObject({ image: "postgres:17", build: { context: ".", dockerfile: "" }, hasEntrypoint: true });
        for (const none of ["", "a", "services:\n", "services: [a]", "services:\n  web: *x\n"]) {
            expect(servicesIn(none), none).toBeNull();
        }
    });

    it("has it put before the words that start it, in whatever way those are written, and taken out to the letter", () => {
        const file = (command: string) => `# The shop.\nservices:\n  web:\n    build: .\n    command: ${command}\n    ports: ["80:8000"]   # as ever\n  db:\n    image: postgres\n`;
        for (const [command, anew] of [
            ["gunicorn -b :8000 app  # ours", `/maze/cantic-maze ${NUMBER} -- gunicorn -b :8000 app  # ours`],
            ['"gunicorn app"', `"/maze/cantic-maze ${NUMBER} --port PORT:8000 -- gunicorn app"`],
            [`bash -c "python manage.py migrate && gunicorn app -b :8000"`, `/maze/cantic-maze ${NUMBER} -- bash -c "python manage.py migrate && gunicorn app -b :8000"`],
            ['["gunicorn", "-b", ":8000", "app"]', `["/maze/cantic-maze", "${NUMBER}", "--", "gunicorn", "-b", ":8000", "app"]`],
            [">\n      gunicorn\n      -b :8000 app", `>\n      /maze/cantic-maze ${NUMBER} -- gunicorn\n      -b :8000 app`],
            ["\n      - gunicorn\n      - app", `\n      - /maze/cantic-maze\n      - ${NUMBER}\n      - --port\n      - PORT:8000\n      - "--"\n      - gunicorn\n      - app`],
            ["\n    - gunicorn\n    - -b\n    - :8000", `\n    - /maze/cantic-maze\n    - ${NUMBER}\n    - "--"\n    - gunicorn\n    - -b\n    - :8000`],
        ]) {
            const text = file(command);
            const placed = placedBefore(text, (servicesIn(text) as Service[])[0], NUMBER, folder);
            expect(placed, command).toEqual({ text: file(anew) });
            expect("text" in placed ? takenOut(placed.text) : "", command).toBe(text);
        }
    });

    it("is left alone where its words are not its own, or do not say enough", () => {
        const put = (text: string) => placedBefore(text, (servicesIn(text) as Service[])[0], NUMBER, folder);
        expect(put("services:\n  web:\n    <<: &x\n      command: gunicorn -b :8000 app\n    build: .\n")).toHaveProperty("text");
        expect(put("x-a: &a\n  command: gunicorn -b :8000 app\nservices:\n  web:\n    <<: *a\n    build: .\n")).toEqual({ whyNot: "its words stand in more than one place" });
        expect(put("services:\n  web:\n    build: .\n")).toEqual({ whyNot: "its words stand in more than one place" });
        expect(put("services:\n  web:\n    command: ./start\n")).toMatchObject({ whyNot: expect.stringContaining("it cannot be told whether your website can be given another port") as string });
    });
});
