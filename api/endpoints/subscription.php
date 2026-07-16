<?php
/**
 * Endpoint: Assinatura (trial, planos, checkout Pix/cartão, confirmação de pagamento)
 *
 * GET  /subscription/status       → status atual do usuário + planos disponíveis
 * POST /subscription/checkout     → gera o QR/"Copia e Cola" Pix para um plano (não grava nada ainda)
 * POST /subscription/checkout-card → cria o link de pagamento com cartão (Mercado Pago Checkout Pro)
 * POST /subscription/confirm      → usuário confirma que pagou o Pix (com comprovante opcional);
 *                                     cria pendência que só libera acesso após aprovação do admin
 *
 * O webhook do Mercado Pago (POST /mercadopago-webhook) fica em handle_mercadopago_webhook()
 * abaixo, mas é roteado separadamente em index.php — é público, sem sessão.
 */

/** Salva o comprovante enviado; retorna o nome do arquivo salvo ou false se inválido. */
function save_receipt_upload($file, $userId) {
    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'application/pdf' => 'pdf'];
    $maxSize = 5 * 1024 * 1024; // 5MB

    if (!isset($file['size']) || $file['size'] <= 0 || $file['size'] > $maxSize) return false;

    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);

    if (!isset($allowed[$mime])) return false;

    $dir = __DIR__ . '/../../uploads/receipts';
    if (!is_dir($dir)) mkdir($dir, 0755, true);

    $filename = 'u' . $userId . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $allowed[$mime];
    if (!move_uploaded_file($file['tmp_name'], $dir . '/' . $filename)) return false;

    return $filename;
}

function subscription_checkout($db, $userId, $input) {
    $plans = subscription_plans();
    $plan = $input['plan'] ?? '';

    if (!isset($plans[$plan])) {
        http_response_code(400);
        echo json_encode(['error' => 'Plano inválido. Use "mensal" ou "anual".']);
        return;
    }

    $pixConfig = load_pix_config();
    if (!$pixConfig) {
        http_response_code(503);
        echo json_encode(['error' => 'O pagamento por Pix ainda não foi configurado. Peça ao administrador para preencher api/config/pix.local.php.']);
        return;
    }

    $planInfo = $plans[$plan];
    $txid = generate_pix_txid($userId);
    $payload = build_pix_payload(
        $pixConfig['key'],
        $pixConfig['receiver_name'],
        $pixConfig['city'],
        $planInfo['amount'],
        $txid,
        'Assinatura ' . $planInfo['label']
    );

    echo json_encode([
        'plan'   => $plan,
        'label'  => $planInfo['label'],
        'amount' => $planInfo['amount'],
        'txid'   => $txid,
        'pixPayload' => $payload,
    ]);
}

function subscription_confirm($db, $userId) {
    $plans = subscription_plans();

    // Aceita multipart/form-data (com comprovante) ou JSON puro (sem arquivo)
    if (!empty($_POST)) {
        $plan = $_POST['plan'] ?? '';
        $txid = $_POST['txid'] ?? null;
    } else {
        $json = json_decode(file_get_contents('php://input'), true) ?? [];
        $plan = $json['plan'] ?? '';
        $txid = $json['txid'] ?? null;
    }

    if (!isset($plans[$plan])) {
        http_response_code(400);
        echo json_encode(['error' => 'Plano inválido.']);
        return;
    }

    $receiptPath = null;
    if (!empty($_FILES['receipt']) && $_FILES['receipt']['error'] === UPLOAD_ERR_OK) {
        $receiptPath = save_receipt_upload($_FILES['receipt'], $userId);
        if ($receiptPath === false) {
            http_response_code(400);
            echo json_encode(['error' => 'Arquivo de comprovante inválido. Use JPG, PNG ou PDF de até 5MB.']);
            return;
        }
    }

    $planInfo = $plans[$plan];
    $stmt = $db->prepare("
        INSERT INTO subscriptions (user_id, plan, amount, status, pix_txid, receipt_path, created_at)
        VALUES (?, ?, ?, 'aguardando_confirmacao', ?, ?, NOW())
    ");
    $stmt->execute([$userId, $plan, $planInfo['amount'], $txid, $receiptPath]);

    http_response_code(201);
    echo json_encode([
        'id' => (int) $db->lastInsertId(),
        'message' => 'Pagamento registrado! Assim que o administrador confirmar o recebimento, seu acesso será liberado.',
    ]);
}

/**
 * Inicia o pagamento com cartão via Mercado Pago (Checkout Pro). Diferente do
 * Pix, este fluxo é aprovado automaticamente pelo webhook — sem revisão manual.
 */
function subscription_checkout_card($db, $userId, $input) {
    if (!column_exists($db, 'subscriptions', 'payment_method')) {
        http_response_code(409);
        echo json_encode(['error' => 'Pagamento com cartão ainda não foi habilitado. Rode database/add_card_payments.sql.', 'schemaMissing' => true]);
        return;
    }

    $plans = subscription_plans();
    $plan = $input['plan'] ?? '';
    if (!isset($plans[$plan])) {
        http_response_code(400);
        echo json_encode(['error' => 'Plano inválido. Use "mensal" ou "anual".']);
        return;
    }

    $mpConfig = load_mercadopago_config();
    if (!$mpConfig) {
        http_response_code(503);
        echo json_encode(['error' => 'O pagamento por cartão ainda não foi configurado. Peça ao administrador para preencher api/config/mercadopago.local.php.']);
        return;
    }

    $planInfo = $plans[$plan];

    // Cria a assinatura pendente ANTES de chamar o Mercado Pago: o id dela vira
    // o external_reference que o webhook usa depois para saber o que aprovar.
    $stmt = $db->prepare("
        INSERT INTO subscriptions (user_id, plan, amount, status, payment_method, created_at)
        VALUES (?, ?, ?, 'aguardando_confirmacao', 'cartao', NOW())
    ");
    $stmt->execute([$userId, $plan, $planInfo['amount']]);
    $subscriptionId = (int) $db->lastInsertId();

    $baseUrl = site_base_url();
    $returnUrl = $baseUrl . '/index.html?payment=return';

    try {
        $preference = mp_create_preference(
            $mpConfig['access_token'],
            'Assinatura ' . $planInfo['label'] . ' - Controle de Financas',
            $planInfo['amount'],
            $subscriptionId,
            ['success' => $returnUrl, 'failure' => $returnUrl, 'pending' => $returnUrl],
            $baseUrl . '/api/mercadopago-webhook'
        );
    } catch (Exception $e) {
        http_response_code(502);
        echo json_encode(['error' => 'Erro ao iniciar pagamento com cartão: ' . $e->getMessage()]);
        return;
    }

    $initPoint = $preference['init_point'] ?? $preference['sandbox_init_point'] ?? null;
    if (!$initPoint) {
        http_response_code(502);
        echo json_encode(['error' => 'O Mercado Pago não retornou o link de pagamento. Tente novamente.']);
        return;
    }

    $db->prepare("UPDATE subscriptions SET mp_preference_id = ? WHERE id = ?")
       ->execute([$preference['id'] ?? null, $subscriptionId]);

    echo json_encode(['subscriptionId' => $subscriptionId, 'initPoint' => $initPoint]);
}

/**
 * Webhook público do Mercado Pago (sem sessão/autenticação — chamado
 * servidor-a-servidor). Nunca confia no status vindo no corpo da notificação:
 * sempre busca de novo na API, autenticado com nosso próprio token, antes de
 * aprovar qualquer coisa.
 */
function handle_mercadopago_webhook($db) {
    header('Content-Type: application/json; charset=utf-8');

    $json = json_decode(file_get_contents('php://input'), true) ?? [];
    $topic = $json['type'] ?? $_GET['type'] ?? $_GET['topic'] ?? null;
    $paymentId = $json['data']['id'] ?? $_GET['data_id'] ?? $_GET['id'] ?? null;

    // Responde 200 mesmo para notificações que não nos interessam — assim o
    // Mercado Pago não fica retentando um tipo de evento que nunca vamos tratar.
    if ($topic !== 'payment' || !$paymentId || !ctype_digit((string) $paymentId)) {
        http_response_code(200);
        echo json_encode(['ignored' => true]);
        return;
    }

    if (!table_exists($db, 'subscriptions') || !column_exists($db, 'subscriptions', 'payment_method')) {
        http_response_code(200);
        echo json_encode(['ignored' => true, 'reason' => 'schema não migrado']);
        return;
    }

    $mpConfig = load_mercadopago_config();
    if (!$mpConfig) {
        http_response_code(200);
        echo json_encode(['ignored' => true, 'reason' => 'não configurado']);
        return;
    }

    try {
        $payment = mp_get_payment($mpConfig['access_token'], $paymentId);
    } catch (Exception $e) {
        // 200 também no erro de rede: evita que o Mercado Pago fique martelando
        // retentativas por uma falha nossa passageira; a próxima notificação tenta de novo.
        http_response_code(200);
        echo json_encode(['error' => $e->getMessage()]);
        return;
    }

    $subscriptionId = (int) ($payment['external_reference'] ?? 0);
    $status = $payment['status'] ?? null;
    if (!$subscriptionId || !$status) {
        http_response_code(200);
        echo json_encode(['ignored' => true]);
        return;
    }

    $stmt = $db->prepare("SELECT * FROM subscriptions WHERE id = ? AND payment_method = 'cartao'");
    $stmt->execute([$subscriptionId]);
    $sub = $stmt->fetch();
    if (!$sub) {
        http_response_code(200);
        echo json_encode(['ignored' => true]);
        return;
    }

    // Idempotência: notificação repetida de um pagamento já resolvido não refaz nada
    if (in_array($sub['status'], ['ativo', 'recusado'], true) && $sub['mp_payment_id'] === (string) $paymentId) {
        http_response_code(200);
        echo json_encode(['message' => 'já processado']);
        return;
    }

    if ($status === 'approved') {
        $plans = subscription_plans();
        $days = $plans[$sub['plan']]['days'] ?? 30;
        $expiresAt = (new DateTime())->modify("+{$days} days")->format('Y-m-d H:i:s');

        $db->prepare("
            UPDATE subscriptions SET status = 'ativo', started_at = NOW(), expires_at = ?, mp_payment_id = ?, approved_at = NOW()
            WHERE id = ?
        ")->execute([$expiresAt, (string) $paymentId, $subscriptionId]);

        $db->prepare("UPDATE users SET subscription_status = 'ativo', subscription_expires_at = ?, is_active = 1 WHERE id = ?")
           ->execute([$expiresAt, $sub['user_id']]);
    } elseif (in_array($status, ['rejected', 'cancelled'], true)) {
        $db->prepare("
            UPDATE subscriptions SET status = 'recusado', mp_payment_id = ?, rejection_reason = ?, approved_at = NOW()
            WHERE id = ?
        ")->execute([(string) $paymentId, 'Pagamento ' . $status . ' pelo Mercado Pago', $subscriptionId]);

        $userStmt = $db->prepare("SELECT subscription_status FROM users WHERE id = ?");
        $userStmt->execute([$sub['user_id']]);
        if (in_array($userStmt->fetchColumn(), ['expirado', 'aguardando_confirmacao'], true)) {
            $db->prepare("UPDATE users SET subscription_status = 'recusado' WHERE id = ?")->execute([$sub['user_id']]);
        }
    } else {
        // pending/in_process/authorized etc.: só guarda a referência e aguarda a próxima notificação
        $db->prepare("UPDATE subscriptions SET mp_payment_id = ? WHERE id = ?")->execute([(string) $paymentId, $subscriptionId]);
    }

    http_response_code(200);
    echo json_encode(['message' => 'processado', 'status' => $status]);
}

function handleSubscription($db, $method, $id, $input) {
    if (!table_exists($db, 'subscriptions')) {
        http_response_code(409);
        echo json_encode(['error' => 'A estrutura de assinaturas ainda não foi criada.', 'schemaMissing' => true]);
        return;
    }

    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'status') {
                echo json_encode([
                    'subscription' => subscription_summary($db, $userId),
                    'plans' => subscription_plans(),
                ]);
                return;
            }
            http_response_code(404);
            echo json_encode(['error' => 'Use /subscription/status']);
            return;

        case 'POST':
            if ($id === 'checkout') {
                subscription_checkout($db, $userId, $input);
                return;
            }
            if ($id === 'checkout-card') {
                subscription_checkout_card($db, $userId, $input);
                return;
            }
            if ($id === 'confirm') {
                subscription_confirm($db, $userId);
                return;
            }
            http_response_code(404);
            echo json_encode(['error' => 'Use /subscription/checkout, /subscription/checkout-card ou /subscription/confirm']);
            return;

        default:
            http_response_code(405);
            echo json_encode(['error' => 'Método não permitido']);
    }
}
?>
