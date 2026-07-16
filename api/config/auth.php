<?php
/**
 * Autenticacao por sessao
 */

function start_app_session() {
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        // Cookie só via HTTPS quando o site roda em HTTPS
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    session_start();
}

function current_user_id() {
    return $_SESSION['user_id'] ?? null;
}

function require_auth() {
    if (!current_user_id()) {
        http_response_code(401);
        echo json_encode(['error' => 'Não autenticado']);
        exit();
    }
}

function hash_password($plainPassword) {
    return password_hash($plainPassword, PASSWORD_DEFAULT);
}

function verify_password($plainPassword, $hash) {
    return password_verify($plainPassword, $hash);
}
?>
