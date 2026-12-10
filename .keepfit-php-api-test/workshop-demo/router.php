<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/demo') {
    if (($_SERVER['REMOTE_ADDR'] ?? '') !== '127.0.0.1' || ($_SERVER['HTTP_HOST'] ?? '') !== '127.0.0.1:18158') {
        http_response_code(404);
        exit;
    }
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params(['path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
    session_regenerate_id(true);
    $_SESSION['uid'] = 'demo';
    session_write_close();
    header('Cache-Control: no-store');
    header('Location: /anketa?edit=1', true, 303);
    exit;
}
$file = __DIR__ . '/public' . $path;
if ($path !== '/' && is_file($file)) return false;
require __DIR__ . '/public/index.php';