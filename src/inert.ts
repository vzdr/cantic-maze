// Whether a page from the maze can do nothing but be looked at.
//
// The maze's answers stand at addresses of the website, and the plugin does not trust the service they
// come from: none may run script in the website's name, or send anybody anywhere. A browser is told so by
// a header (Content-Security-Policy). But hardly any website says that of a plain page, and never in the
// very same words as all others with this plugin: one search would find them all. A program that goes by
// no browser's ways runs nothing. So it gets a page as any website would send it, as long as the page is
// made of nothing but what is listed here. The list is read strictly: whatever is not written exactly so
// is in doubt, and a page in doubt has the header, whoever asks for it.
//
// The same is in php/cantic-decoy/lib/Inert.php.

/** Elements that only show something, or that somebody writes into. */
const ELEMENTS = "html|head|title|meta|body|main|header|footer|nav|section|article|div|span|p|br|hr|h[1-6]|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|th|td|caption|pre|code|small|strong|em|b|i|a|form|fieldset|legend|label|input|button|select|option|textarea|link|style";
/** What they may say of themselves. Nothing here runs, loads anything from elsewhere, or decides where something goes: what does is looked at by itself. */
const ATTRIBUTES = "lang|dir|charset|name|content|class|id|type|value|method|for|placeholder|autocomplete|required|autofocus|disabled|checked|selected|readonly|minlength|maxlength|rows|cols|colspan|rowspan|scope|role|title|media|rel|aria-[a-z]+";
const LEADS = "href|action";
const PIECE = new RegExp(`<!DOCTYPE html>|<!--[^<>]{0,2000}-->|</(?:${ELEMENTS})>|<(?:${ELEMENTS})((?:\\s+(?:${ATTRIBUTES}|${LEADS})(?:="[^"<>]{0,2000}")?)*)\\s*/?>`, "gi");
const LEAD = new RegExp(`\\s(${LEADS}|rel)(?:="([^"]*)")?`, "gi");
/** What a link may be to a page, or to what it is linked to. */
const RELATION = /^(?:stylesheet|(?:shortcut )?icon|canonical|nofollow|noopener|noreferrer|help)$/i;
/** An address of this same website, from its first slash. */
const HERE = /^\/(?!\/)[\x21-\x7e]*$/;
const STYLE = /<style[^<>]*>([^<]*)<\/style>/gi;
/** What of a style loads something, or could be more than it looks like. */
const NO_PLAIN_STYLE = /[\\@]|url\s*\(|expression|behavio/i;

/** Whether all that an element says of itself leads to where it may. A form is only sent to an address of the maze's own. */
function leadsWell(attributes: string, isMazes: (address: string) => boolean): boolean {
    return [...attributes.matchAll(LEAD)].every(([, kind, to = ""]) => {
        const address = to.replace(/&amp;/g, "&");
        switch (kind.toLowerCase()) {
            case "rel":
                return RELATION.test(to);
            case "action":
                return HERE.test(address) && !address.includes("\\") && isMazes(address.split(/[?#]/)[0]);
            default:
                return HERE.test(address) && !address.includes("\\");
        }
    });
}

/**
 * Whether an answer of the maze's is a page, or a record in XML, that can do nothing by itself. isMazes
 * says whether an address is one of the maze's by this website's own mark.
 */
export function isInertPage(type: string, text: string, isMazes: (address: string) => boolean): boolean {
    if (/^(?:application|text)\/xml(?:;\s*charset=utf-8)?$/i.test(type.trim())) {
        // Only the names of a few well-known languages make a browser do more than show it. By its number only a quotation mark may be written.
        return !/w3\.org|<!|<\?(?!xml\s)|&#(?!3[49];)/i.test(text);
    }
    if (!/^text\/html;\s*charset=utf-8$/i.test(type.trim())) {
        return false;
    }
    let isWell = [...text.matchAll(STYLE)].every(([, said]) => !NO_PLAIN_STYLE.test(said));
    const rest = text.replace(PIECE, (_, attributes = "") => {
        isWell &&= leadsWell(attributes, isMazes);
        return "";
    });
    return isWell && !rest.includes("<");
}
