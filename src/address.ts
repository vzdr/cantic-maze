// Addresses as they are compared: whose is one, and is it one of the open internet's.

/** An address as it is compared: lower-cased, without brackets, and an IPv4 address written as IPv6 as the IPv4 address it is. */
export function bare(address: string): string {
    return address
        .trim()
        .toLowerCase()
        .replace(/^\[|\]$/g, "")
        .replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, "");
}

/** Whether an address is one of the open internet's: not this machine, and not a private network. */
export function isPublicAddress(address: string): boolean {
    const ip = bare(address);
    if (ip === "") {
        return false;
    }
    const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
    if (parts !== null) {
        const [a, b] = [Number(parts[1]), Number(parts[2])];
        if ([a, b, Number(parts[3]), Number(parts[4])].some((part) => part > 255)) {
            return false;
        }
        return !(
            a === 0 ||
            a === 10 ||
            a === 127 ||
            (a === 100 && b >= 64 && b <= 127) ||
            (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            a >= 224
        );
    }
    if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(":")) {
        return false;
    }
    // This machine, link-local, and the private ranges.
    return !(ip === "::1" || ip === "::" || /^fe[89ab]/.test(ip) || /^f[cd]/.test(ip));
}

/** Whether whoever connects by an address does so from this very machine. */
export const isHere = (address: string): boolean => /^(?:127\.|::1$)/.test(bare(address));
