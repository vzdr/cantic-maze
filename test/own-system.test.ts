import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Whoever connects a system of their own copies these lines from our page. They have to work as they stand there.
it("shows lines that know our messages from anybody else's", async () => {
    const page = readFileSync(new URL("../docs/your-own-system.md", import.meta.url), "utf8");
    const code = /```js\n([\s\S]*?)```/.exec(page)?.[1] ?? "";
    const { isFromCantic } = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(code)}`)) as { isFromCantic(body: string | Buffer, header: string | undefined, secret: string): boolean };
    const [secret, body] = ["cw_0123456789abcdef", '{"event":"caught","text":"Ein Überfall"}'];
    const header = `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
    expect(isFromCantic(body, header, secret)).toBe(true);
    expect(isFromCantic(Buffer.from(body), header, secret)).toBe(true);
    expect(isFromCantic(`${body} `, header, secret)).toBe(false);
    expect(isFromCantic(body, header, "cw_another")).toBe(false);
    expect(isFromCantic(body, header.slice(0, -1), secret)).toBe(false);
    expect(isFromCantic(body, undefined, secret)).toBe(false);
    expect(isFromCantic(body, "", secret)).toBe(false);
});
