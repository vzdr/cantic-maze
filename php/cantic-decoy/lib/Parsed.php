<?php
// What Symfony asks PHP for, and with it whatever is built on Symfony: to take a form apart that was not posted. PHP can do that
// since version 8.4, and only once for each request. It looks for a function in the place where it is asked for first: here the
// plugin stands in that place, asks PHP in its turn, and looks at the form before it hands it on (Input::hands).

namespace Symfony\Component\HttpFoundation;

if (!\function_exists(__NAMESPACE__ . '\request_parse_body')) {
    function request_parse_body(?array $options = null): array
    {
        return \Cantic\Decoy\Input::parsed($options);
    }
}
