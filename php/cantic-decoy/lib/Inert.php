<?php
// Whether a page from the maze can do nothing but be looked at. The same as inert.ts of the JavaScript
// plugin, and php/test checks that both come to the same.
//
// The maze's answers stand at addresses of the website, and the plugin does not trust the service they
// come from: none may run script in the website's name, or send anybody anywhere. A browser is told so by
// a header (Content-Security-Policy). But hardly any website says that of a plain page, and never in the
// very same words as all others with this plugin: one search would find them all. A program that goes by
// no browser's ways runs nothing. So it gets a page as any website would send it, as long as the page is
// made of nothing but what is listed here. The list is read strictly: whatever is not written exactly so
// is in doubt, and a page in doubt has the header, whoever asks for it.

namespace Cantic\Decoy;

final class Inert
{
    /** Elements that only show something, or that somebody writes into. */
    private const ELEMENTS = 'html|head|title|meta|body|main|header|footer|nav|section|article|div|span|p|br|hr|h[1-6]|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|th|td|caption|pre|code|small|strong|em|b|i|a|form|fieldset|legend|label|input|button|select|option|textarea|link|style';
    /** What they may say of themselves. Nothing here runs, loads anything from elsewhere, or decides where something goes: what does is looked at by itself. */
    private const ATTRIBUTES = 'lang|dir|charset|name|content|class|id|type|value|method|for|placeholder|autocomplete|required|autofocus|disabled|checked|selected|readonly|minlength|maxlength|rows|cols|colspan|rowspan|scope|role|title|media|rel|aria-[a-z]+';
    private const LEADS = 'href|action';
    private const PIECE = '~<!DOCTYPE html>|<!--[^<>]{0,2000}-->|</(?:' . self::ELEMENTS . ')>|<(?:' . self::ELEMENTS . ')((?:\s+(?:' . self::ATTRIBUTES . '|' . self::LEADS . ')(?:="[^"<>]{0,2000}")?)*+)\s*/?>~i';
    private const LEAD = '~\s(' . self::LEADS . '|rel)(?:="([^"]*)")?~i';
    /** What a link may be to a page, or to what it is linked to. */
    private const RELATION = '/^(?:stylesheet|(?:shortcut )?icon|canonical|nofollow|noopener|noreferrer|help)$/iD';
    /** An address of this same website, from its first slash. */
    private const HERE = '~^/(?!/)[\x21-\x7e]*$~D';
    private const STYLE = '~<style[^<>]*>([^<]*)</style>~i';
    /** What of a style loads something, or could be more than it looks like. */
    private const NO_PLAIN_STYLE = '/[\\\\@]|url\s*\(|expression|behavio/i';

    /**
     * Whether all that an element says of itself leads to where it may. A form is only sent to an address of the maze's own.
     *
     * @param callable(string): bool $isMazes
     */
    private static function leadsWell(string $attributes, callable $isMazes): bool
    {
        if (preg_match_all(self::LEAD, $attributes, $leads, PREG_SET_ORDER) === false) {
            return false;
        }
        foreach ($leads as $lead) {
            [$kind, $to] = [strtolower($lead[1]), $lead[2] ?? ''];
            $address = str_replace('&amp;', '&', $to);
            if ($kind === 'rel') {
                $isWell = preg_match(self::RELATION, $to) === 1;
            } else {
                $isWell = preg_match(self::HERE, $address) === 1 && strpos($address, '\\') === false && ($kind !== 'action' || $isMazes((string) preg_replace('/[?#].*$/sD', '', $address)));
            }
            if (!$isWell) {
                return false;
            }
        }
        return true;
    }

    /**
     * Whether an answer of the maze's is a page, or a record in XML, that can do nothing by itself. isMazes
     * says whether an address is one of the maze's by this website's own mark.
     *
     * @param callable(string): bool $isMazes
     */
    public static function isPage(string $type, string $text, callable $isMazes): bool
    {
        // As a browser reads it: what is no text in these letters could be anything.
        if (preg_match('//u', $text) !== 1) {
            return false;
        }
        if (preg_match('~^(?:application|text)/xml(?:;\s*charset=utf-8)?$~iD', trim($type)) === 1) {
            // Only the names of a few well-known languages make a browser do more than show it. By its number only a quotation mark may be written.
            return preg_match('/w3\.org|<!|<\?(?!xml\s)|&#(?!3[49];)/i', $text) !== 1;
        }
        if (preg_match('~^text/html;\s*charset=utf-8$~iD', trim($type)) !== 1) {
            return false;
        }
        $isWell = preg_match_all(self::STYLE, $text, $styles) !== false && preg_grep(self::NO_PLAIN_STYLE, $styles[1]) === [];
        $rest = preg_replace_callback(self::PIECE, static function (array $piece) use (&$isWell, $isMazes): string {
            $isWell = $isWell && self::leadsWell($piece[1] ?? '', $isMazes);
            return '';
        }, $text);
        // PHP gives up on what takes it too long, and says so: that is in doubt as well.
        return $isWell && is_string($rest) && strpos($rest, '<') === false;
    }
}
