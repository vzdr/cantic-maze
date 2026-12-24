// Ordinary words. People write all kinds of things into the fields of a website, in every language and every trade, and
// some of it looks like something else: "Dog & Cat / Food", "jus d'orange = 2 €", "(UK) order by 2pm". None of that may ever be
// taken for a hunt. Whoever finds something that is: please add it here.

import { describe, expect, it } from "vitest";

import { isSure, signsOf } from "../src/hunt.js";
import { signsInSent } from "../src/sent.js";

const ORDINARY = [
    "L'or & l'argent = 2 métaux", "jus d'orange = 2 €", "bague d'or 18k = 750 €", "aujourd'hui > demain", "l'été -- soldes", "C'est l'an 2026 = nouveau", "Pa amb tomàquet & pernil",
    "l'hora d'anar = 9h", "d'Andorra = AD", "dell'orto = verdure", "un po' or tanto = ok", "l'amor & l'odi", "Peças & Acessórios; retirar na loja", "São João -- 2 noites", "não sei; select a opção",
    "¿Cuánto es 2+2 = 4?", "1 or 2 people", "2 and 3 = 5 pieces", "10 = ten or more", "Black & Decker 500W", "AT&T; Verizon", "Procter & Gamble", "Marks & Spencer -- outlet",
    "Dolce & Gabbana 'Light Blue'", "H&M; Zara", "B&B (2 nights) and 1 breakfast", "R&B / Soul", "Cats & Dogs", "Dogs; cats; birds", "Cat 6 cable; 5m", "cat 5e / cat 6", "CAT /D6 bulldozer",
    "Cat / Dog flap", "Type / Model", "type /c charger", "USB type /C", "Head & Shoulders 400ml", "Tail / fin", "More / less", "less -5 kg", "rm 12 / Building 4", "Rm. 204; ls 3", "LS -1500 truck",
    "ls-3 engine", "Touch / feel", "ping pong table; 2 bats", "Ping -- golf clubs", "nail curl & perm", "Curl -Up Salon", "curl cream; wget nothing", "sleep 8 hours", "Sleep; 10 pillows",
    "Deep Sleep 60", "Relax & Sleep 60 caps", "bash the bishop", "Bash & Sons", "sh -- quiet please", "NC -17 rating", "nc-tech", "Env / nature", "ID / passport", "id & selfie", "ID; DNI; passport",
    "Passport (copy) & ID", "Passport (copy); ID", "PS 5; PS 4", "ps -- thank you", "P.S. -- call me", "pwd = password?", "dir. = director", "Dir -- Christopher Nolan", "O'Brien",
    "D'Angelo's \"Pizza\" & more", "5'11\" or 6'0\"", "5' or 6'", "6' x 4' and 1 lamp", "TV 55\" -- wall mount", "24\" monitor; 27\" monitor", "3/4\" pipe & 1/2\" elbow", "\"Best\" -- NYT",
    "'Tis the season -- 20% off", "rock 'n' roll & 'n' more", "Kids' & adults'", "ladies' or gents' = both", "the '90s -- hits", "'74 Jazz Bass; '79 Strat", "it's 'fine' -- really",
    "it's \"ok\"; I think", "/* TODO */ later", "a /* note */ b", "#1 rated; #2 rated", "C# or F# = both", "C#; .NET", "Room #5", "5 # 23-40", "'#5'", "union square", "Union Select Board",
    "credit union -- select branch", "western union; send money", "select count of items", "Select case", "Select case size when ordering", "case when it rains", "in case when needed 1 = one",
    "Select one from the list", "select size from list", "Select all from Amazon", "choose from users guide", "from users to admins", "order by 5 pm", "Next day (UK) order by 2pm",
    "order by 1 December", "group by 2", "sort by 1", "having 2 = double", "HAVING 3 kids", "insert coin into slot", "insert into box A", "or else drop it", "Drop Table Tennis",
    "alter ego; create user story", "create view on nature", "update your set", "exec summary", "execute order 66", "exec (board)", "cast (2 weeks)", "like (select few)",
    "left(over) and right(side)", "and upper(arm)", "or left(hand)", "where version(2) applies", "and length(cm)", "or char(coal) grill", "if (true) and 1", "(vegan) and 1", "(gluten free) or true",
    "true or false", "1 or true", "null and void", "is null and void", "not in (stock)", "in (stock) and out", "price < 50 and > 10", "a < b or b > c", "x = y or z", "x=x", "a=a", "1=1 table",
    "A or A = blood type", "2 x 4 = 8 & 3 x 3 = 9", "=SUM(A1:A3)", "=HYPERLINK(\"a\",\"b\")", "+49 (0)30 1234-5", "-10°C or -20°C = cold", "{{contact.name}}", "{{ first_name }}", "{% if x %}",
    "${price}", "${7} each", "${a}", "Hello ${name}", "%{count} items", "#{id}", "<3 you", "<- back", "-> next", "a <b> c", "i <3 u -- xx", "<br>", "<b>Hi</b>",
    "<a href=\"https://shop.example.com\">shop</a>", "<img src=\"https://a.example/b.png\">", "<p onclick>", "on = off", "onion = cebolla", "onset = 5 days", "once = 1", "only = 2", "online = yes",
    "confirm (2)", "Alert (3)", "prompt (reply)", "javascript:void(0)", "JavaScript: The Good Parts", "expression (gene)", "Gene expression (RNA-seq)", "freedom of expression (EU)", "eval (uation)",
    "system(s) admin", "system (HVAC)", "exec(utive)", "assert(ive)", "C:/photos/2026", "C:\\Users\\ana\\cv.docx", "D:\\backup\\2026", "\\\\server\\share", "/home/ana/photos", "/usr/local/share",
    "/etc", "etc/other", "friends etc/group bookings", "clients, etc/ partners", "../img/a.png", "../../assets/a.svg", "../../thanks.html", "../index.php", "../../../docs/setup.md", "./a/./b",
    "a/../b", "http://localhost:3000/", "http://127.0.0.1:8080/a", "http://192.168.1.10/", "https://example.com/?a=1&b=2#c", "https://shop.example.com/search?q=select+shoes+from+italy",
    "https://www.google.com/url?q=https://a.example/?id=5&sa=U", "ftp://files.example.com/a.zip", "file:///C:/Users/me/a.html", "file:///android_asset/www/index.html",
    "file:///private/var/containers/Bundle/a/index.html", "file:///var/mobile/Containers/Data/a", "tel:+34600111222", "mailto:ana@example.com", "data:image/png;base64,iVBORw0", "php 8.4 hosting",
    "phpMyAdmin", "index.php?id=5", "web.config help", ".htaccess tutorial", "jdbc:mysql://db/app", "ldap login", "rmi printing", "dict of terms", "zip: 28001", "jar: 500ml", "phar macy",
    "gopher tortoise", "0x1F", "0x2e0x2e", "%C3%A9", "100% cotton", "50%25 off", "%F0%9F%98%80", "50 % 2", "a%20b", "日本語 or 英語", "우유 & 빵; 치즈", "中文 -- 测试", "Привет; как дела -- хорошо",
    "شكرا؛ select", "ελληνικά & αγγλικά", "đường = sugar", "O:12 is oxygen", "a:2 ratio", "s:4 seats", "rO0m 5", "Sun Aug 10 2025 10:00:00 GMT+0200 (CEST)", "2026-12-23T10:00:00+01:00",
    "10:00; 11:00; 12:00", "1;2;3", "a;b;c", "name;id", "id;name", "name;id", ",name", "-price", "-price;name", "price:asc", "price desc", "created_at desc, id asc", "status:open or status:closed",
    "\"exact phrase\" or other = yes", "(a or b) and (c or d)", "(a and 1)", "not (a or b)", "NOT 1", "~5 days", "`code`", "`npm install`", "git log ", " head", "npm i && npm start", "a && b", "a ",
    " b", "true && false", "yes ", " no", "x ? y : z", "foo(bar)", "foo('bar')", "f(1); g(2);", "return a != 'b';", "if (a == \"b\") { c(); }", "SELECT is a SQL word", "what is a union select?",
    "how to drop table in mysql", "<?xml version=\"1.0\"?>", "<?mso-application?>", "<!-- comment -->", "<!DOCTYPE html>", "benchmark(2026)", "version(3)", "user(name)", "database(s)",
    "concat(enate)", "ascii(art)", "mid(week)", "hex(agon)", "rand(om)", "exists(?)", "Kids' and 1 adult", "2 adults' or 1", "L-shaped; #2 & #3", "A&E; ICU", "Q&A -- part 2", "M&A; IPO",
    "P&L; balance", "S&P 500 = 6000", "T&Cs apply -- see site", "J&J's; Band-Aid", "D&D (5e) & 1 book", "50' hose; 1/2\" tap", "4'x8' sheet -- 1/2\" thick", "'Forever' -- Ana & Luis",
    "\"Always\" -- Mum", "Ben & Jerry's -- 'Phish Food'", "\"a\" or \"b\" = c", "'a' or 'b' = c", "'yes' or 'no' = answer",
];

/** These have a piece of a program in them, and nothing around it that says so. Somebody who writes one of them is told once that something is wrong with it. */
const LIKE_A_PROGRAM = ["drop off; drop table reservation", "x or x = x", "alert('hi') is JavaScript", "`ls` command", "sleep(8) hours"];

const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const WHO: Record<string, Record<string, string>> = {
    "somebody in a browser": BROWSER,
    "somebody who is signed in": { ...BROWSER, cookie: "session=1" },
    "a partner's program with a key": { "user-agent": "axios/1.7.2", "x-api-key": "k" },
};
/** Names of fields that say nothing, or little, of what stands in them. */
const NAMES = ["category", "item", "ref", "utm_campaign", "sort", "field_7"];

function taken(said: string): string[] {
    const found: string[] = [];
    for (const [who, headers] of Object.entries(WHO)) {
        for (const name of NAMES) {
            const field = `${name}=${encodeURIComponent(said)}`;
            const inAddress = signsOf({ method: "GET", target: `/shop?${field}`, headers: new Headers(headers) }).filter(isSure);
            const inForm = signsInSent("application/x-www-form-urlencoded", field, false, { isBare: headers === BROWSER, isTool: "x-api-key" in headers });
            found.push(...inAddress.map(({ sign }) => `${sign}, in an address of ${who}, as ${name}`), ...inForm.map(({ sign }) => `${sign}, in a form of ${who}, as ${name}`));
        }
    }
    return found;
}

describe("what people ordinarily write", () => {
    it("is never taken for a hunt, whoever writes it, and wherever it stands", () => {
        expect(ORDINARY.length).toBeGreaterThan(300);
        const wrong = ORDINARY.map((said) => [said, taken(said)] as const).filter(([, found]) => found.length > 0);
        expect(wrong.map(([said, found]) => `${said}: ${found[0]}`)).toEqual([]);
    });

    it("but for these", () => {
        for (const said of LIKE_A_PROGRAM) {
            expect(taken(said), said).not.toEqual([]);
        }
    });
});
