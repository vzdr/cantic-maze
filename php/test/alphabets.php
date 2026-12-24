<?php
// How long the look at an ordinary text takes, in whatever alphabet somebody writes it. A letter has one byte in some of them and two or three in
// others: a pattern that may read it either way tries every word in every combination there is, and an ordinary post in Greek keeps PHP busy for seconds.
//
// test/run.php runs this twice, with the machine code that PHP makes of patterns and without: some hosts leave it out. By itself it says what took
// too long, and nothing where nothing did: php -d pcre.jit=0 test/alphabets.php

namespace Cantic\Decoy;

$texts = [
    'Greek' => 'Την Κυριακή επισκεφθήκαμε τα αξιοθέατα της παλιάς πόλης και γευματίσαμε υπέροχα δίπλα στο ποτάμι. Το προσωπικό ήταν εξυπηρετικότατο. ',
    'Ukrainian' => "У неділю ми відвідали визначні пам'ятки старого міста та чудово пообідали біля річки. Працівники були доброзичливими, а номер чистим. ",
    'Russian' => 'В воскресенье мы посетили достопримечательности старого города и прекрасно пообедали у реки. Сотрудники были доброжелательными. ',
    'Hindi' => 'रविवार को हमने पुराने शहर का दौरा किया और नदी के किनारे शानदार दोपहर का भोजन किया। कर्मचारी मिलनसार थे और कमरा साफ और शांत था। ',
    'Thai' => 'วันอาทิตย์เราไปเที่ยวเมืองเก่าและทานอาหารกลางวันที่ยอดเยี่ยมริมแม่น้ำ พนักงานเป็นมิตรและห้องพักสะอาดเงียบสงบ ',
    'Chinese' => "星期天我们参观了老城区，在河边吃了一顿美妙的午餐。工作人员很友好，房间干净又安静。我们一定会再来的！\n",
    'Korean' => '일요일에 우리는 구시가지를 방문했고 강가에서 멋진 점심을 먹었습니다. 직원들은 친절했고 방은 깨끗하고 조용했습니다. ',
    'Georgian' => 'კვირას ვეწვიეთ ძველი ქალაქის ღირსშესანიშნაობებს და მდინარის პირას შესანიშნავად ვისადილეთ. თანამშრომლები მეგობრულები იყვნენ. ',
];
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) !== __FILE__) {
    // Asked for by another test, for what stands in it.
    return $texts;
}

error_reporting(E_ALL);
foreach (['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks'] as $part) {
    require dirname(__DIR__) . "/cantic-decoy/lib/$part.php";
}
$hasMachineCode = ini_get('pcre.jit') && !function_exists(__NAMESPACE__ . '\preg_match');
$looks = [
    'a comment' => static function (string $text): void {
        (new Sent('application/x-www-form-urlencoded', true, false))->form(['author' => 'Ana', 'email' => 'ana@mail.net', 'comment' => $text], []);
    },
    'a post, as an editor sends it' => static function (string $text): void {
        Sent::signs('application/json', (string) json_encode(['title' => 'Hello', 'content' => $text], JSON_UNESCAPED_UNICODE), false, false, false);
    },
    'a form of a program' => static function (string $text): void {
        Sent::signs('application/x-www-form-urlencoded', 'message=' . urlencode($text) . '&id=' . urlencode($text), false, true, true);
    },
    'a form in parts' => static function (string $text): void {
        Sent::signs('multipart/form-data; boundary=x', "--x\r\nContent-Disposition: form-data; name=\"message\"\r\n\r\n$text\r\n--x--\r\n", false, true, true);
    },
    'an address' => static function (string $text): void {
        $said = rawurlencode($text);
        Signs::of('GET', "/$said?s=$said", ['user-agent' => 'curl/8.7']);
        Signs::pathWithoutSecrets("/$said");
        Signs::withoutSecrets("s=$said");
    },
    'an answer' => static function (string $text): void {
        $said = (string) json_encode([['title' => 'Hello', 'text' => $text]], JSON_UNESCAPED_UNICODE);
        Leaks::lootIn('/api/posts', 'application/json', $said, 'shop.example.com', '', false);
        Leaks::givesAway('/api/posts', 'application/json', $said, 'shop.example.com');
    },
];
foreach ($texts as $alphabet => $piece) {
    foreach ([1000, 32000, 128000] as $letters) {
        $count = preg_match_all('/./su', $piece);
        $text = str_repeat($piece, intdiv($letters, $count)) . implode('', array_slice(preg_split('//u', $piece, -1, PREG_SPLIT_NO_EMPTY) ?: [], 0, $letters % $count));
        // It takes twice as long for twice as much, and no longer. The machine may be busy with something else.
        $most = 20 + $letters * ($hasMachineCode ? 0.003 : 0.02);
        foreach ($looks as $what => $look) {
            if ($what === 'an address' && $letters > 1000) {
                // No server takes a longer one.
                continue;
            }
            $least = INF;
            for ($time = 0; $time < 4 && $least > $most; $time++) {
                $started = microtime(true);
                $look($text);
                $least = min($least, (microtime(true) - $started) * 1000);
            }
            if ($least > $most) {
                echo "$what of $letters letters in $alphabet: ", round($least), ' ms, and not ', round($most), "\n";
            }
        }
    }
}
