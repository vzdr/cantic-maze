// Passes connections on as they are: every byte to the website, and every byte back. Nothing is read, nothing is changed, and nobody is looked at.
//
// A WebSocket goes on like this (front.ts). And so do all visitors while the plugin cannot do its work, or cannot do it at all in front of a website (keep.ts): the
// website comes before its guard. There is so little in here that next to nothing can go wrong with it.

import * as net from "node:net";
import * as os from "node:os";
import type { Duplex } from "node:stream";

import { isHere, isPublicAddress } from "./address.js";
import type { Place } from "./place.js";

/** How long whoever listens on a connection may say nothing before it is looked whether they are there at all. */
export const LOOKED_AFTER_MS = 60_000;

/** Puts two connections together, for as long as both are there. */
export function together(one: Duplex, other: Duplex) {
    for (const [from, to] of [[one, other], [other, one]] as [net.Socket, net.Socket][]) {
        from.setTimeout(0);
        from.setNoDelay(true);
        from.setKeepAlive(true, LOOKED_AFTER_MS);
        from.on("error", () => to.destroy());
        from.once("close", () => to.destroySoon());
        from.pipe(to);
    }
}

/** How a website is reached that speaks HTTPS at its place. Who answers under a private name is whom its owner put there. By a name that anybody can look up it has to be shown. */
export const shownBy = ({ host }: Place): { servername: string; rejectUnauthorized: boolean } => ({
    servername: net.isIP(host) === 0 ? host : "",
    rejectUnauthorized: isPublicAddress(host) || /\.(?!local$|internal$|lan$|home$|test$)[a-z]{2,}$/i.test(host),
});

/** The addresses that others come to this machine by. */
export const ownAddresses = (): string[] => Object.values(os.networkInterfaces()).flatMap((all) => all ?? []).filter(({ family, internal }) => family === "IPv4" && !internal).map(({ address }) => address);
/** The first of them, and "" where it has none. */
export const ownAddress = (): string => ownAddresses()[0] ?? "";

/** A machine answers itself at once. Asked from an address that is a VPN's it may never do so, and nobody is let in before this is over. */
const ASKS_ITSELF_MS = 1_000;

/**
 * From which address of this machine one of its own programs is asked for whoever comes from elsewhere: from the one that others would come to it by. Many a program lets
 * its own machine do what it lets nobody else do, and whoever comes by here must not be taken for that. The first that it answers to, and "" where it is none of them.
 */
export async function outsideOf(port: number): Promise<string> {
    const isAnswered = (address: string) =>
        new Promise<boolean>((resolve) => {
            const socket = net.connect({ host: "127.0.0.1", port, localAddress: address, timeout: ASKS_ITSELF_MS });
            const over = (isThere: boolean) => (socket.destroy(), resolve(isThere));
            socket.once("connect", () => over(true));
            socket.once("timeout", () => over(false));
            socket.once("error", () => over(false));
        });
    // All are asked at once, so that none has to wait for the one before it.
    const asked = ownAddresses().map((address) => ({ address, answer: isAnswered(address) }));
    for (const { address, answer } of asked) {
        if (await answer) {
            return address;
        }
    }
    return "";
}

/** A server that passes every connection on to the website's place. isOwn is whether the website is a program that was started from here. */
export function relayTo(place: Place, isOwn: boolean): net.Server {
    // Hardly any website speaks HTTPS behind this, and what that takes is not small.
    const secured = place.protocol === "https:" ? import("node:tls") : undefined;
    let outside = isOwn ? outsideOf(place.port) : Promise.resolve("");
    return net.createServer({ allowHalfOpen: true, pauseOnConnect: true }, (visitor) => {
        visitor.on("error", () => visitor.destroy());
        void Promise.all([outside, secured]).then(([address, tls]) => {
            const isFar = address !== "" && !isHere(visitor.remoteAddress ?? "");
            const to = place.socketPath !== undefined ? { path: place.socketPath } : isFar ? { host: "127.0.0.1", port: place.port, localAddress: address } : { host: place.host, port: place.port };
            const website = tls !== undefined ? tls.connect({ ...to, ...shownBy(place) }) : net.connect({ ...to, allowHalfOpen: true });
            together(visitor, website);
            visitor.resume();
            // This machine may go by another address now. As long as it has this one, it is the website that is not there.
            website.once("error", () => (outside = isOwn && !ownAddresses().includes(address) ? outsideOf(place.port) : outside));
        });
    });
}
