<?php
/**
 * Endpoints de administração — TODOS exigem require_admin($db) logo na entrada.
 * Protegido no backend (não só escondido no frontend), conforme exigido.
 *
 * Recursos (cada um mapeado como resource de 1º nível no roteador, para caber
 * no padrão resource/id/action já usado pelo resto da API):
 *   GET  /admin-overview                    → dashboard geral
 *   GET  /admin-users                       → lista de usuários
 *   GET  /admin-users/:id/history           → histórico de assinaturas de um usuário
 *   POST /admin-users/:id/toggle-active     → ativa/desativa a conta
 *   POST /admin-users/:id/extend            → estende a validade (body: {days})
 *   GET  /admin-subscriptions?status=       → lista de assinaturas (todas ou filtradas)
 *   GET  /admin-subscriptions/pending       → atalho para status=aguardando_confirmacao
 *   GET  /admin-subscriptions/:id/receipt   → baixa o comprovante anexado (arquivo protegido)
 *   POST /admin-subscriptions/:id/approve   → aprova (ativa a assinatura)
 *   POST /admin-subscriptions/:id/reject    → recusa (body opcional: {reason})
 *   GET  /admin-audit                       → log de auditoria
 */

function admin_current_id() {
    return current_user_id();
}

/* ── Dashboard geral ──────────────────────────────────────────── */
function handle_admin_overview($db) {
    $totalUsers = (int) $db->query("SELECT COUNT(*) FROM users")->fetchColumn();

    $byStatus = ['trial' => 0, 'ativo' => 0, 'expirado' => 0, 'recusado' => 0, 'aguardando_confirmacao' => 0];
    $stmt = $db->query("SELECT subscription_status, COUNT(*) AS n FROM users GROUP BY subscription_status");
    foreach ($stmt->fetchAll() as $row) {
        $byStatus[$row['subscription_status']] = (int) $row['n'];
    }

    $pendingCount = (int) $db->query("SELECT COUNT(*) FROM subscriptions WHERE status = 'aguardando_confirmacao'")->fetchColumn();

    // MRR estimado: pega a assinatura mais recente de cada usuário com acesso ativo
    $mrrStmt = $db->query("
        SELECT
            (SELECT s.plan   FROM subscriptions s WHERE s.user_id = u.id ORDER BY s.id DESC LIMIT 1) AS plan,
            (SELECT s.amount FROM subscriptions s WHERE s.user_id = u.id ORDER BY s.id DESC LIMIT 1) AS amount
        FROM users u
        WHERE u.subscription_status = 'ativo'
    ");
    $mrr = 0.0;
    foreach ($mrrStmt->fetchAll() as $row) {
        if (!$row['plan']) continue;
        $mrr += $row['plan'] === 'anual' ? ((float) $row['amount'] / 12) : (float) $row['amount'];
    }

    // Cadastros recentes (últimos 10) e novos por dia (últimos 14 dias) para o gráfico
    $recentUsers = $db->query("
        SELECT id, name, email, created_at, subscription_status
        FROM users ORDER BY created_at DESC LIMIT 10
    ")->fetchAll();

    $signupsByDay = $db->query("
        SELECT DATE(created_at) AS day, COUNT(*) AS n
        FROM users
        WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    ")->fetchAll();

    echo json_encode([
        'totalUsers'     => $totalUsers,
        'byStatus'       => $byStatus,
        'pendingReviews' => $pendingCount,
        'estimatedMrr'   => round($mrr, 2),
        'recentUsers'    => $recentUsers,
        'signupsByDay'   => $signupsByDay,
    ]);
}

/* ── Usuários ─────────────────────────────────────────────────── */
function handle_admin_users($db, $method, $id, $action, $input) {
    if ($method === 'GET' && $id === null) {
        $rows = $db->query("
            SELECT id, name, email, is_admin, is_active, subscription_status,
                   trial_ends_at, subscription_expires_at, created_at
            FROM users ORDER BY created_at DESC
        ")->fetchAll();
        echo json_encode($rows);
        return;
    }

    if ($method === 'GET' && $id && $action === 'history') {
        $stmt = $db->prepare("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC");
        $stmt->execute([(int) $id]);
        echo json_encode($stmt->fetchAll());
        return;
    }

    if ($method === 'POST' && $id && $action === 'toggle-active') {
        $stmt = $db->prepare("SELECT is_active FROM users WHERE id = ?");
        $stmt->execute([(int) $id]);
        $current = $stmt->fetchColumn();
        if ($current === false) {
            http_response_code(404);
            echo json_encode(['error' => 'Usuário não encontrado']);
            return;
        }
        $newValue = $current ? 0 : 1;
        $db->prepare("UPDATE users SET is_active = ? WHERE id = ?")->execute([$newValue, (int) $id]);
        log_admin_action($db, admin_current_id(), $newValue ? 'reactivate_user' : 'deactivate_user', 'user', (int) $id);
        echo json_encode(['message' => $newValue ? 'Usuário reativado' : 'Usuário desativado', 'isActive' => (bool) $newValue]);
        return;
    }

    if ($method === 'POST' && $id && $action === 'extend') {
        $days = (int) ($input['days'] ?? 30);
        if ($days < 1 || $days > 3650) {
            http_response_code(400);
            echo json_encode(['error' => 'Informe um número de dias válido (1 a 3650)']);
            return;
        }
        $stmt = $db->prepare("SELECT subscription_expires_at FROM users WHERE id = ?");
        $stmt->execute([(int) $id]);
        $current = $stmt->fetch();
        if (!$current) {
            http_response_code(404);
            echo json_encode(['error' => 'Usuário não encontrado']);
            return;
        }
        $base = (!empty($current['subscription_expires_at']) && new DateTime($current['subscription_expires_at']) > new DateTime())
            ? new DateTime($current['subscription_expires_at'])
            : new DateTime();
        $newExpiry = $base->modify("+{$days} days")->format('Y-m-d H:i:s');

        $db->prepare("UPDATE users SET subscription_status = 'ativo', subscription_expires_at = ?, is_active = 1 WHERE id = ?")
           ->execute([$newExpiry, (int) $id]);
        log_admin_action($db, admin_current_id(), 'extend_access', 'user', (int) $id, "{$days} dias, nova validade {$newExpiry}");
        echo json_encode(['message' => 'Validade estendida', 'expiresAt' => $newExpiry]);
        return;
    }

    http_response_code(404);
    echo json_encode(['error' => 'Ação não encontrada para /admin-users']);
}

/* ── Assinaturas pendentes / aprovação ────────────────────────── */
function handle_admin_subscriptions($db, $method, $id, $action, $input, $params) {
    if ($method === 'GET' && ($id === null || $id === 'pending')) {
        $status = $id === 'pending' ? 'aguardando_confirmacao' : ($params['status'] ?? null);
        $sql = "
            SELECT s.*, u.name AS user_name, u.email AS user_email
            FROM subscriptions s
            JOIN users u ON u.id = s.user_id
        ";
        if ($status) {
            $sql .= " WHERE s.status = ? ORDER BY s.created_at ASC";
            $stmt = $db->prepare($sql);
            $stmt->execute([$status]);
        } else {
            $sql .= " ORDER BY s.created_at DESC LIMIT 200";
            $stmt = $db->prepare($sql);
            $stmt->execute();
        }
        echo json_encode($stmt->fetchAll());
        return;
    }

    if ($method === 'GET' && $id && $action === 'receipt') {
        $stmt = $db->prepare("SELECT receipt_path FROM subscriptions WHERE id = ?");
        $stmt->execute([(int) $id]);
        $path = $stmt->fetchColumn();
        if (!$path) {
            http_response_code(404);
            echo json_encode(['error' => 'Nenhum comprovante anexado']);
            return;
        }
        $fullPath = __DIR__ . '/../../uploads/receipts/' . basename($path);
        if (!is_file($fullPath)) {
            http_response_code(404);
            echo json_encode(['error' => 'Arquivo não encontrado']);
            return;
        }
        $mime = mime_content_type($fullPath) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('Content-Disposition: inline; filename="' . basename($fullPath) . '"');
        header('Content-Length: ' . filesize($fullPath));
        readfile($fullPath);
        exit();
    }

    if ($method === 'POST' && $id && $action === 'approve') {
        $stmt = $db->prepare("SELECT * FROM subscriptions WHERE id = ?");
        $stmt->execute([(int) $id]);
        $sub = $stmt->fetch();
        if (!$sub) {
            http_response_code(404);
            echo json_encode(['error' => 'Assinatura não encontrada']);
            return;
        }
        if ($sub['status'] !== 'aguardando_confirmacao') {
            http_response_code(409);
            echo json_encode(['error' => 'Esta assinatura já foi analisada']);
            return;
        }

        $plans = subscription_plans();
        $days = $plans[$sub['plan']]['days'] ?? 30;
        $startedAt = date('Y-m-d H:i:s');
        $expiresAt = (new DateTime())->modify("+{$days} days")->format('Y-m-d H:i:s');
        $adminId = admin_current_id();

        $db->prepare("
            UPDATE subscriptions
            SET status = 'ativo', started_at = ?, expires_at = ?, approved_by = ?, approved_at = NOW()
            WHERE id = ?
        ")->execute([$startedAt, $expiresAt, $adminId, (int) $id]);

        $db->prepare("
            UPDATE users SET subscription_status = 'ativo', subscription_expires_at = ?, is_active = 1
            WHERE id = ?
        ")->execute([$expiresAt, $sub['user_id']]);

        log_admin_action($db, $adminId, 'approve_subscription', 'subscription', (int) $id, "Plano {$sub['plan']}, válido até {$expiresAt}");

        echo json_encode(['message' => 'Assinatura aprovada', 'expiresAt' => $expiresAt]);
        return;
    }

    if ($method === 'POST' && $id && $action === 'reject') {
        $stmt = $db->prepare("SELECT * FROM subscriptions WHERE id = ?");
        $stmt->execute([(int) $id]);
        $sub = $stmt->fetch();
        if (!$sub) {
            http_response_code(404);
            echo json_encode(['error' => 'Assinatura não encontrada']);
            return;
        }
        if ($sub['status'] !== 'aguardando_confirmacao') {
            http_response_code(409);
            echo json_encode(['error' => 'Esta assinatura já foi analisada']);
            return;
        }

        $reason = trim((string) ($input['reason'] ?? ''));
        $adminId = admin_current_id();

        $db->prepare("
            UPDATE subscriptions SET status = 'recusado', rejection_reason = ?, approved_by = ?, approved_at = NOW()
            WHERE id = ?
        ")->execute([$reason ?: null, $adminId, (int) $id]);

        // Só rebaixa o status de acesso do usuário se ele já estiver bloqueado
        // (trial em dia continua em trial normalmente até vencer de verdade)
        $userStmt = $db->prepare("SELECT subscription_status FROM users WHERE id = ?");
        $userStmt->execute([$sub['user_id']]);
        $currentUserStatus = $userStmt->fetchColumn();
        if (in_array($currentUserStatus, ['expirado', 'aguardando_confirmacao'], true)) {
            $db->prepare("UPDATE users SET subscription_status = 'recusado' WHERE id = ?")->execute([$sub['user_id']]);
        }

        log_admin_action($db, $adminId, 'reject_subscription', 'subscription', (int) $id, $reason);

        echo json_encode(['message' => 'Assinatura recusada']);
        return;
    }

    http_response_code(404);
    echo json_encode(['error' => 'Ação não encontrada para /admin-subscriptions']);
}

/* ── Auditoria ────────────────────────────────────────────────── */
function handle_admin_audit($db) {
    if (!table_exists($db, 'admin_audit_log')) {
        echo json_encode([]);
        return;
    }
    $rows = $db->query("
        SELECT l.*, u.name AS admin_name
        FROM admin_audit_log l
        JOIN users u ON u.id = l.admin_user_id
        ORDER BY l.created_at DESC LIMIT 200
    ")->fetchAll();
    echo json_encode($rows);
}
?>
