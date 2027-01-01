<?php
/**
 * Cantic Maze for PrestaShop.
 *
 * A module only hears of what PrestaShop asks it about. The plugin has to stand in front of the whole shop. So this module does no more than
 * put in the one line that loads it, and take that out again (maze/lib/Setup.php): it stands in config/defines_custom.inc.php, which is
 * the owner's own file, and the first thing that a shop loads.
 *
 * Nothing in here is newer than PHP 5.3, so that a shop on an old PHP can say what is in the way.
 *
 * @author Cantic Ltd <team@cantic.ai>
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class CanticMaze extends Module
{
    /** What the shop's owner reads, in the language of their back office. */
    private static $words = array(
        'en' => array(
            'about' => 'Shows attackers out of your shop and leads them into a made-up one.',
            'leave' => 'Take Cantic Maze out? Your shop stays as it is.',
            'works' => 'Cantic Maze is at work.',
            'where' => 'Your private page shows what it sees. It is the page where you got this module.',
            'out' => 'To take it out, uninstall the module. Your shop is as it was before then.',
        ),
        'es' => array(
            'about' => 'Saca a los atacantes de tu tienda y los lleva a una inventada.',
            'leave' => '¿Quitar Cantic Maze? Tu tienda se queda como está.',
            'works' => 'Cantic Maze está en marcha.',
            'where' => 'En tu página privada ves lo que detecta. Es la página donde descargaste este módulo.',
            'out' => 'Para quitarlo, desinstala el módulo. Tu tienda queda como estaba antes.',
        ),
        'ca' => array(
            'about' => 'Treu els atacants de la teva botiga i els porta a una d\'inventada.',
            'leave' => 'Vols treure Cantic Maze? La teva botiga es queda com està.',
            'works' => 'Cantic Maze està en marxa.',
            'where' => 'A la teva pàgina privada veus què detecta. És la pàgina on vas descarregar aquest mòdul.',
            'out' => 'Per treure\'l, desinstal·la el mòdul. La teva botiga queda com estava abans.',
        ),
    );

    public function __construct()
    {
        $this->name = 'canticmaze';
        $this->tab = 'administration';
        $this->version = '0.16.0';
        $this->author = 'Cantic';
        $this->need_instance = 0;
        $this->bootstrap = true;
        $this->ps_versions_compliancy = array('min' => '1.6.1.0', 'max' => _PS_VERSION_);
        parent::__construct();
        $this->displayName = 'Cantic Maze';
        $this->description = $this->say('about');
        $this->confirmUninstall = $this->say('leave');
    }

    public function install()
    {
        // First of all: a module that PrestaShop has half put in is hard to get rid of.
        if (!$this->putIn()) {
            return false;
        }
        if (parent::install()) {
            return true;
        }
        $this->takeOut();
        return false;
    }

    public function uninstall()
    {
        $this->takeOut();
        return parent::uninstall();
    }

    public function enable($force_all = false)
    {
        return $this->putIn() && parent::enable($force_all);
    }

    public function disable($force_all = false)
    {
        $this->takeOut();
        return parent::disable($force_all);
    }

    /** The page behind "Configure". Whoever opens it has the line put in again, should something have taken it out. */
    public function getContent()
    {
        if (!$this->putIn()) {
            return $this->displayError(htmlspecialchars(implode(' ', $this->_errors), ENT_QUOTES, 'UTF-8'));
        }
        return $this->displayConfirmation($this->say('works')) . '<div class="panel"><p>' . $this->say('where') . '</p><p>' . $this->say('out') . '</p></div>';
    }

    private function say($what)
    {
        $language = isset($this->context->language->iso_code) ? Tools::strtolower($this->context->language->iso_code) : '';
        // Some countries have a language of their own in PrestaShop that is Spanish.
        $language = in_array($language, array('mx', 'ar', 'co', 'cl', 'pe', 'ag'), true) ? 'es' : $language;
        $words = isset(self::$words[$language]) ? self::$words[$language] : self::$words['en'];
        return $words[$what];
    }

    /** Has the shop load the plugin. Where that cannot be, _errors says why, and nothing has changed. */
    private function putIn()
    {
        if (PHP_VERSION_ID < 70400) {
            $this->_errors[] = 'Your shop runs on PHP ' . PHP_VERSION . ', and Cantic Maze needs 7.4 or newer. At most hosts you choose the version in their control panel. See first whether your PrestaShop is made for a newer one.';
            return false;
        }
        $folder = dirname(__FILE__) . '/maze';
        if (is_file("$folder/standalone.off.php")) {
            rename("$folder/standalone.off.php", "$folder/standalone.php");
        }
        try {
            $this->setup($folder)->put();
        } catch (Exception $stuck) {
            $this->_errors[] = $stuck->getMessage();
            return false;
        }
        return true;
    }

    /** Has the shop load it no more. Nobody has to keep a module because a file cannot be written: without the plugin's first file the line does nothing. */
    private function takeOut()
    {
        $folder = dirname(__FILE__) . '/maze';
        if (PHP_VERSION_ID < 70400) {
            return;
        }
        try {
            $this->setup($folder)->take();
        } catch (Exception $stuck) {
            rename("$folder/standalone.php", "$folder/standalone.off.php");
        }
    }

    private function setup($folder)
    {
        require_once "$folder/lib/Setup.php";
        $class = 'Cantic\\Maze\\Setup';
        return new $class(_PS_ROOT_DIR_, $folder);
    }
}
