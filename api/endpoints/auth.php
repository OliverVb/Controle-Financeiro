<?php
/**
 * Endpoint: Autenticação (cadastro, login, logout, sessão atual)
 */

const AUTH_OWNED_TABLES = [
    'categories',
    'bank_accounts',
    'transactions',
    'fixed_expenses',
    'installments',
    'accounts_payable',
    'accounts_receivable',
    'budgets',
    'financial_goals',
];

function claim_legacy_data($db, $userId) {
    foreach (AUTH_OWNED_TABLES as $table) {
        if (!table_exists($db, $table) || !column_exists($db, $table, 'user_id')) {
            continue;
        }
        $stmt = $db->prepare("UPDATE {$table} SET user_id = ? WHERE user_id IS NULL");
        $stmt->execute([$userId]);
    }
}

function handleAuth($db, $method, $id, $input) {
    if (!table_exists($db, 'users')) {
        http_response_code(409);
        echo json_encode([
            'error' => 'A estrutura de autenticação ainda não foi criada no banco.',
            'schemaMissing' => true,
        ]);
        return;
    }

    if ($method !== 'POST' && !($method === 'GET' && $id === 'me')) {
        http_response_code(405);
        echo json_encode(['error' => 'Método não permitido']);
        return;
    }

    switch ($id) {
        case 'register':
            $email = trim(strtolower($input['email'] ?? ''));
            $password = $input['password'] ?? '';
            $name = trim($input['name'] ?? '');

            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                http_response_code(400);
                echo json_encode(['error' => 'Informe um e-mail válido']);
                return;
            }
            if (strlen($password) < 6) {
                http_response_code(400);
                echo json_encode(['error' => 'A senha deve ter pelo menos 6 caracteres']);
                return;
            }
            if ($name === '') {
                http_response_code(400);
                echo json_encode(['error' => 'Informe seu nome']);
                return;
            }

            $checkStmt = $db->prepare("SELECT id FROM users WHERE email = ?");
            $checkStmt->execute([$email]);
            if ($checkStmt->fetch()) {
                http_response_code(409);
                echo json_encode(['error' => 'Já existe uma conta com este e-mail']);
                return;
            }

            $isFirstUser = (int) $db->query("SELECT COUNT(*) FROM users")->fetchColumn() === 0;

            // Se a estrutura de assinaturas já existe, todo cadastro novo começa
            // com 3 dias de trial (ver database/add_subscriptions.sql)
            if (column_exists($db, 'users', 'trial_ends_at')) {
                $trialEndsAt = (new DateTime())->modify('+3 days')->format('Y-m-d H:i:s');
                $insertStmt = $db->prepare("INSERT INTO users (email, password_hash, name, trial_ends_at) VALUES (?, ?, ?, ?)");
                $insertStmt->execute([$email, hash_password($password), $name, $trialEndsAt]);
            } else {
                $insertStmt = $db->prepare("INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)");
                $insertStmt->execute([$email, hash_password($password), $name]);
            }
            $userId = (int) $db->lastInsertId();

            if ($isFirstUser) {
                claim_legacy_data($db, $userId);
            }

            $_SESSION['user_id'] = $userId;
            $_SESSION['user_name'] = $name;

            http_response_code(201);
            echo json_encode([
                'id' => $userId, 'name' => $name, 'email' => $email,
                'subscription' => subscription_summary($db, $userId),
            ]);
            break;

        case 'login':
            $email = trim(strtolower($input['email'] ?? ''));
            $password = $input['password'] ?? '';

            $stmt = $db->prepare("SELECT id, email, name, password_hash FROM users WHERE email = ?");
            $stmt->execute([$email]);
            $user = $stmt->fetch();

            if (!$user || !verify_password($password, $user['password_hash'])) {
                http_response_code(401);
                echo json_encode(['error' => 'E-mail ou senha inválidos']);
                return;
            }

            $_SESSION['user_id'] = (int) $user['id'];
            $_SESSION['user_name'] = $user['name'];

            echo json_encode([
                'id' => $user['id'], 'name' => $user['name'], 'email' => $user['email'],
                'subscription' => subscription_summary($db, (int) $user['id']),
            ]);
            break;

        case 'logout':
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                // Expira o cookie de sessão no navegador
                setcookie(session_name(), '', time() - 42000, '/');
            }
            session_destroy();
            echo json_encode(['message' => 'Sessão encerrada']);
            break;

        case 'me':
            if (!current_user_id()) {
                http_response_code(401);
                echo json_encode(['error' => 'Não autenticado']);
                return;
            }
            echo json_encode([
                'id' => current_user_id(), 'name' => $_SESSION['user_name'] ?? '',
                'subscription' => subscription_summary($db, current_user_id()),
            ]);
            break;

        default:
            http_response_code(404);
            echo json_encode(['error' => 'Ação de autenticação não encontrada']);
    }
}
?>
