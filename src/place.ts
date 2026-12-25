// Where a website listens that has something stand in front of it (front.ts, keep.ts).

/** Where a website listens. */
export interface Place {
    protocol: "http:" | "https:";
    host: string;
    port: number;
    /** The file that it listens at, in the place of a port. */
    socketPath?: string;
}

/** Where a website listens, as somebody types it: 3000, app:3000, http://app:3000 or unix:/run/app.sock. Null where it is no such thing. */
export function placeFrom(typed: string): Place | null {
    const said = typed.trim();
    const file = /^(?:http:\/\/)?unix:(\/[^?#:]+):?\/?$/.exec(said)?.[1];
    if (file !== undefined) {
        return { protocol: "http:", host: "localhost", port: 80, socketPath: file };
    }
    try {
        const { protocol, hostname, port, pathname, search, username } = new URL(/^:?\d{1,5}$/.test(said) ? `http://localhost:${said.replace(":", "")}` : /^[a-z][a-z0-9+.-]*:\/\//i.test(said) ? said : `http://${said}`);
        if ((protocol !== "http:" && protocol !== "https:") || pathname !== "/" || search !== "" || username !== "" || port === "0") {
            return null;
        }
        return { protocol, host: hostname.replace(/^\[|\]$/g, ""), port: Number(port) || (protocol === "https:" ? 443 : 80) };
    } catch {
        return null;
    }
}

export const placeSaid = ({ protocol, host, port, socketPath }: Place): string => (socketPath === undefined ? `${protocol}//${host.includes(":") ? `[${host}]` : host}:${port}` : `unix:${socketPath}`);
