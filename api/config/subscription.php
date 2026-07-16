<?php
/**
 * Guard de assinatura/trial — controla quem pode usar o sistema.
 * Depende das colunas criadas em database/add_subscriptions.sql.
 * Se a migração ainda não rodou, libera geral (não quebra instalações antigas).
 */

/** Busca a linha de status de assinatura do usuário. */
function get_subscription_row($db, $userId) {
    $stmt = $db->prepare("
        SELECT is_admin, is_active, subscription_status, trial_ends_at, subscription_expires_at, created_at
        FROM users WHERE id = ?
    ");
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

/**
 * Garante que o status refletido no banco está em dia: se o trial ou a
 * assinatura venceram, vira "expirado" nesta própria checagem (lazy).
 * Retorna a linha já com o status corrigido.
 */
function sync_subscription_status($db, $userId) {
    $u = get_subscription_row($db, $userId);
    if (!$u) return null;

    $now = new DateTime();
    $status = $u['subscription_status'];

    if ($status === 'trial' && !empty($u['trial_ends_at']) && new DateTime($u['trial_ends_at']) < $now) {
        $status = 'expirado';
    } elseif ($status === 'ativo' && !empty($u['subscription_expires_at']) && new DateTime($u['subscription_expires_at']) < $now) {
        $status = 'expirado';
    }

    if ($status !== $u['subscription_status']) {
        $db->prepare("UPDATE users SET subscription_status = ? WHERE id = ?")->execute([$status, $userId]);
        $u['subscription_status'] = $status;
    }

    return $u;
}

/** Exige que o usuário logado seja administrador; encerra a requisição se não for. */
function require_admin($db) {
    $userId = current_user_id();
    if (!$userId) {
        http_response_code(401);
        echo json_encode(['error' => 'Não autenticado']);
        exit();
    }
    if (!column_exists($db, 'users', 'is_admin')) {
        http_response_code(409);
        echo json_encode(['error' => 'Estrutura de administração ainda não foi criada.', 'schemaMissing' => true]);
        exit();
    }
    $stmt = $db->prepare("SELECT is_admin FROM users WHERE id = ?");
    $stmt->execute([$userId]);
    if ((int) $stmt->fetchColumn() !== 1) {
        http_response_code(403);
        echo json_encode(['error' => 'Acesso restrito ao administrador']);
        exit();
    }
}

/**
 * Bloqueia rotas protegidas quando a conta foi desativada ou o trial/
 * assinatura expirou. Administrador nunca é bloqueado (senão ninguém
 * conseguiria entrar para aprovar as próprias assinaturas).
 * Chamado logo após require_auth() no roteador principal.
 */
function require_active_access($db) {
    if (!column_exists($db, 'users', 'subscription_status')) return; // migração ainda não rodou

    $userId = current_user_id();
    $u = sync_subscription_status($db, $userId);
    if (!$u) return;

    if ((int) $u['is_admin'] === 1) return;

    if ((int) $u['is_active'] === 0) {
        http_response_code(403);
        echo json_encode([
            'error' => 'Sua conta foi desativada pelo administrador.',
            'accessBlocked' => true,
            'reason' => 'disabled',
        ]);
        exit();
    }

    if (in_array($u['subscription_status'], ['expirado', 'recusado'], true)) {
        http_response_code(402);
        echo json_encode([
            'error' => 'Seu período de teste ou assinatura expirou.',
            'accessBlocked' => true,
            'reason' => 'expired',
            'subscriptionStatus' => $u['subscription_status'],
        ]);
        exit();
    }
}

/**
 * Resumo do status de assinatura para o frontend decidir qual modal mostrar.
 * Não interrompe a requisição — usado em /auth/me e no login/registro.
 */
function subscription_summary($db, $userId) {
    if (!column_exists($db, 'users', 'subscription_status')) return null;

    $u = sync_subscription_status($db, $userId);
    if (!$u) return null;

    $daysLeft = null;
    if ($u['subscription_status'] === 'trial' && !empty($u['trial_ends_at'])) {
        $diff = (new DateTime())->diff(new DateTime($u['trial_ends_at']));
        $daysLeft = $diff->invert ? 0 : (int) $diff->days + 1;
    }

    return [
        'isAdmin'   => (bool) $u['is_admin'],
        'isActive'  => (bool) $u['is_active'],
        'status'    => $u['subscription_status'],
        'trialEndsAt' => $u['trial_ends_at'],
        'expiresAt' => $u['subscription_expires_at'],
        'trialDaysLeft' => $daysLeft,
    ];
}

/** Registra uma ação do administrador no log de auditoria. */
function log_admin_action($db, $adminUserId, $action, $targetType = null, $targetId = null, $details = null) {
    if (!table_exists($db, 'admin_audit_log')) return;
    $stmt = $db->prepare("
        INSERT INTO admin_audit_log (admin_user_id, action, target_type, target_id, details, created_at)
        VALUES (?, ?, ?, ?, ?, NOW())
    ");
    $stmt->execute([$adminUserId, $action, $targetType, $targetId, $details]);
}
?>
