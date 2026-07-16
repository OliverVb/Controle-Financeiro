<?php
/**
 * Integração com Mercado Pago (Checkout Pro) — pagamento com cartão de
 * crédito, aprovação automática via webhook. Sem SDK/Composer: chamadas
 * diretas à API REST via cURL (já disponível em qualquer hospedagem PHP).
 *
 * O access token NUNCA fica no código: vem de variável de ambiente
 * (MP_ACCESS_TOKEN) ou de api/config/mercadopago.local.php (fora do
 * versionamento — copie de mercadopago.local.example.php).
 */

/** Monta o corpo da preferência de pagamento (função pura — testável sem rede). */
function mp_build_preference_payload($title, $amount, $externalReference, $backUrls, $notificationUrl) {
    return [
        'items' => [[
            'title' => (string) $title,
            'quantity' => 1,
            'unit_price' => round((float) $amount, 2),
            'currency_id' => 'BRL',
        ]],
        'external_reference' => (string) $externalReference,
        'back_urls' => $backUrls,
        'auto_return' => 'approved',
        'notification_url' => $notificationUrl,
        'payment_methods' => [
            'excluded_payment_types' => [['id' => 'ticket'], ['id' => 'atm']], // só cartão, sem boleto/lotérica
            'installments' => 1,
        ],
    ];
}

/** POST autenticado (Bearer) com corpo JSON. Lança Exception em falha de conexão. */
function mp_http_post($url, $accessToken, array $body) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $accessToken],
        CURLOPT_POSTFIELDS => json_encode($body),
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        throw new Exception('Erro de conexão com o Mercado Pago: ' . $error);
    }
    return ['code' => $httpCode, 'body' => json_decode($response, true)];
}

/** GET autenticado (Bearer). Lança Exception em falha de conexão. */
function mp_http_get($url, $accessToken) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $accessToken],
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        throw new Exception('Erro de conexão com o Mercado Pago: ' . $error);
    }
    return ['code' => $httpCode, 'body' => json_decode($response, true)];
}

/** Cria a preferência de pagamento; retorna o array decodificado (contém "id" e "init_point"). */
function mp_create_preference($accessToken, $title, $amount, $externalReference, $backUrls, $notificationUrl) {
    $payload = mp_build_preference_payload($title, $amount, $externalReference, $backUrls, $notificationUrl);
    $result = mp_http_post('https://api.mercadopago.com/checkout/preferences', $accessToken, $payload);

    if ($result['code'] >= 400) {
        $msg = $result['body']['message'] ?? 'Erro ao criar preferência de pagamento no Mercado Pago';
        throw new Exception($msg);
    }
    return $result['body'];
}

/**
 * Busca os dados autoritativos de um pagamento pelo id. Usado no webhook —
 * NUNCA confiamos no status que vem no corpo da notificação em si (poderia
 * ser forjado); sempre buscamos de novo direto na API com nosso token.
 */
function mp_get_payment($accessToken, $paymentId) {
    $result = mp_http_get('https://api.mercadopago.com/v1/payments/' . urlencode($paymentId), $accessToken);
    if ($result['code'] >= 400) {
        throw new Exception('Erro ao consultar pagamento no Mercado Pago (id ' . $paymentId . ')');
    }
    return $result['body'];
}

/** Carrega o access token. Retorna null se ainda não configurado. */
function load_mercadopago_config() {
    $envToken = getenv('MP_ACCESS_TOKEN');
    if ($envToken) return ['access_token' => $envToken];

    $localFile = __DIR__ . '/mercadopago.local.php';
    if (is_file($localFile)) {
        $local = require $localFile;
        if (is_array($local) && !empty($local['access_token'])) return $local;
    }
    return null;
}

/** URL base do site (esquema + host + raiz), usada para montar back_urls e o webhook. */
function site_base_url() {
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    // api/index.php roda dentro de /api — sobe um nível para achar a raiz do site
    $apiDir = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? ''), '/');
    $root = preg_replace('#/api$#', '', $apiDir);
    return $scheme . '://' . $host . $root;
}
?>
