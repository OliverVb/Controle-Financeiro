<?php
/**
 * Endpoint: Contas Bancárias
 */

/**
 * Enriquece uma conta de cartão de crédito com fatura, limite usado/disponível
 * e datas de fechamento/vencimento. Não altera contas de outros tipos.
 */
function cc_enrich_account($db, $userId, &$acc) {
    if (($acc['account_type'] ?? '') !== 'credit_card') return;

    $limit      = (float) ($acc['credit_limit'] ?? 0);
    $closingDay = (int) ($acc['closing_day'] ?? 0);
    $dueDay     = (int) ($acc['due_day'] ?? 0);
    $balance    = (float) ($acc['current_balance'] ?? 0);

    // Saldo negativo = valor devido (compras reduzem o saldo)
    $used = $balance < 0 ? -$balance : 0;
    $acc['cc_used']      = round($used, 2);
    $acc['cc_available'] = round(max(0, $limit - $used), 2);
    $acc['cc_usage_pct'] = $limit > 0 ? round($used / $limit * 100, 1) : 0;

    // Fatura do ciclo atual (a partir do dia de fechamento)
    if ($closingDay >= 1 && table_exists($db, 'transactions') && column_exists($db, 'transactions', 'bank_account_id')) {
        $cd = min($closingDay, 28);
        $today = new DateTime();
        $y = (int) $today->format('Y');
        $m = (int) $today->format('n');
        $d = (int) $today->format('j');

        $lastClosing = new DateTime(sprintf('%04d-%02d-%02d', $y, $m, $cd));
        if ($d <= $cd) {
            $lastClosing->modify('-1 month');
        }
        $start = (clone $lastClosing)->modify('+1 day');
        $end   = (clone $lastClosing)->modify('+1 month');

        $stmt = $db->prepare("
            SELECT COALESCE(SUM(amount), 0)
            FROM transactions
            WHERE bank_account_id = ? AND user_id = ? AND type = 'expense'
              AND date > ? AND date <= ?
        ");
        $stmt->execute([$acc['id'], $userId, $lastClosing->format('Y-m-d'), $end->format('Y-m-d')]);
        $acc['cc_invoice'] = round((float) $stmt->fetchColumn(), 2);

        $acc['cc_cycle_start'] = $start->format('Y-m-d');
        $acc['cc_cycle_end']   = $end->format('Y-m-d');

        // Vencimento: dueDay no mês do fechamento (ou no mês seguinte se já passou)
        if ($dueDay >= 1) {
            $dd = min($dueDay, 28);
            $due = new DateTime($end->format('Y-m-') . sprintf('%02d', $dd));
            if ($dueDay <= $cd) $due->modify('+1 month');
            $acc['cc_due_date'] = $due->format('Y-m-d');
        }
    }
}

function handleBankAccounts($db, $method, $id, $input) {
    if (!table_exists($db, 'bank_accounts')) {
        return schema_missing_response($method, 'contas bancarias', []);
    }

    $activeColumn = column_exists($db, 'bank_accounts', 'is_active')
        ? 'is_active'
        : (column_exists($db, 'bank_accounts', 'active') ? 'active' : null);

    $activeFilter = $activeColumn ? " AND {$activeColumn} = 1" : '';
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'total') {
                // Saldo em contas (exclui cartões de crédito — que são dívida, não saldo)
                $stmt = $db->prepare("SELECT COALESCE(SUM(current_balance), 0) as total FROM bank_accounts WHERE user_id = ? AND account_type <> 'credit_card'{$activeFilter}");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetch());

            } elseif ($id) {
                $stmt = $db->prepare("SELECT * FROM bank_accounts WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $account = $stmt->fetch();

                if ($account) {
                    cc_enrich_account($db, $userId, $account);
                    echo json_encode($account);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta não encontrada']);
                }
            } else {
                $stmt = $db->prepare("SELECT * FROM bank_accounts WHERE user_id = ?{$activeFilter} ORDER BY name");
                $stmt->execute([$userId]);
                $accounts = $stmt->fetchAll();
                foreach ($accounts as &$acc) {
                    cc_enrich_account($db, $userId, $acc);
                }
                echo json_encode($accounts);
            }
            break;

        case 'POST':
            $createdId = null;
            $fields = [
                'user_id', 'name', 'bank_name', 'account_type', 'initial_balance', 'current_balance',
                'credit_limit', 'closing_day', 'owner', 'color'
            ];
            $values = [
                $userId,
                $input['name'],
                !empty($input['bank_name']) ? $input['bank_name'] : null,
                !empty($input['account_type']) ? $input['account_type'] : 'checking',
                isset($input['initial_balance']) && $input['initial_balance'] !== '' ? $input['initial_balance'] : 0,
                isset($input['current_balance']) && $input['current_balance'] !== '' ? $input['current_balance'] : (isset($input['initial_balance']) && $input['initial_balance'] !== '' ? $input['initial_balance'] : 0),
                !empty($input['credit_limit']) ? $input['credit_limit'] : null,
                !empty($input['closing_day']) ? $input['closing_day'] : null,
                !empty($input['owner']) ? $input['owner'] : 'ambos',
                !empty($input['color']) ? $input['color'] : '#2563eb'
            ];

            if (column_exists($db, 'bank_accounts', 'due_day')) {
                $fields[] = 'due_day';
                $values[] = !empty($input['due_day']) ? $input['due_day'] : null;
            }

            if (table_uses_uuid_primary_key($db, 'bank_accounts')) {
                $createdId = generate_uuid_v4();
                array_unshift($fields, 'id');
                array_unshift($values, $createdId);
            }

            if ($activeColumn) {
                $fields[] = $activeColumn;
                $values[] = 1;
            }

            if (column_exists($db, 'bank_accounts', 'created_at')) {
                $fields[] = 'created_at';
            }

            $placeholders = array_fill(0, count($fields), '?');
            if (in_array('created_at', $fields, true)) {
                $createdAtIndex = array_search('created_at', $fields, true);
                $placeholders[$createdAtIndex] = 'NOW()';
            }

            $stmt = $db->prepare("INSERT INTO bank_accounts (" . implode(', ', $fields) . ") VALUES (" . implode(', ', $placeholders) . ")");
            $stmt->execute($values);

            $id = $createdId ?: $db->lastInsertId();
            http_response_code(201);
            echo json_encode(['id' => $id, 'message' => 'Conta bancária criada']);
            break;
            
        case 'PUT':
            $sets = ['name = ?', 'bank_name = ?', 'account_type = ?', 'initial_balance = ?',
                     'current_balance = ?', 'credit_limit = ?', 'closing_day = ?', 'owner = ?', 'color = ?'];
            $params = [
                $input['name'],
                $input['bank_name'] ?? null,
                $input['account_type'] ?? 'checking',
                $input['initial_balance'] ?? 0,
                $input['current_balance'] ?? 0,
                !empty($input['credit_limit']) ? $input['credit_limit'] : null,
                !empty($input['closing_day']) ? $input['closing_day'] : null,
                $input['owner'] ?? 'ambos',
                $input['color'] ?? '#4361ee',
            ];
            if (column_exists($db, 'bank_accounts', 'due_day')) {
                $sets[] = 'due_day = ?';
                $params[] = !empty($input['due_day']) ? $input['due_day'] : null;
            }
            $params[] = $input['id'];
            $params[] = $userId;
            $stmt = $db->prepare("UPDATE bank_accounts SET " . implode(', ', $sets) . " WHERE id = ? AND user_id = ?");
            $stmt->execute($params);
            echo json_encode(['message' => 'Conta bancária atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                if ($activeColumn) {
                    $stmt = $db->prepare("UPDATE bank_accounts SET {$activeColumn} = 0 WHERE id = ? AND user_id = ?");
                    $stmt->execute([$id, $userId]);
                } else {
                    $stmt = $db->prepare("DELETE FROM bank_accounts WHERE id = ? AND user_id = ?");
                    $stmt->execute([$id, $userId]);
                }
                echo json_encode(['message' => 'Conta bancária excluída']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
