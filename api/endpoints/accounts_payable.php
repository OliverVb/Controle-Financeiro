<?php
/**
 * Endpoint: Contas a Pagar
 */

/**
 * Gera a próxima ocorrência de uma conta recorrente (status pendente).
 * Retorna true se gerou, false caso contrário (sem recorrência ou já existe).
 */
function ap_generate_recurrence($db, $userId, $bill) {
    $rec = $bill['recurrence'] ?? 'none';
    if (!$rec || $rec === 'none') return false;

    $interval = ['weekly' => '+1 week', 'monthly' => '+1 month', 'yearly' => '+1 year'][$rec] ?? null;
    if (!$interval) return false;

    try {
        $nextDate = (new DateTime($bill['due_date']))->modify($interval)->format('Y-m-d');
    } catch (Exception $e) {
        return false;
    }

    // Evita duplicar: já existe conta igual com essa nova data?
    $check = $db->prepare("SELECT id FROM accounts_payable WHERE user_id = ? AND description = ? AND due_date = ? LIMIT 1");
    $check->execute([$userId, $bill['description'], $nextDate]);
    if ($check->fetch()) return false;

    $hasBankCol = column_exists($db, 'accounts_payable', 'bank_account_id');
    if ($hasBankCol) {
        $stmt = $db->prepare("
            INSERT INTO accounts_payable
            (user_id, description, amount, due_date, supplier, category_id, paid_by,
             barcode, recurrence, notes, bank_account_id, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
        ");
        $stmt->execute([
            $userId, $bill['description'], $bill['amount'], $nextDate,
            $bill['supplier'] ?? null, $bill['category_id'] ?? null, $bill['paid_by'] ?? 'ambos',
            $bill['barcode'] ?? null, $rec, $bill['notes'] ?? null, $bill['bank_account_id'] ?? null,
        ]);
    } else {
        $stmt = $db->prepare("
            INSERT INTO accounts_payable
            (user_id, description, amount, due_date, supplier, category_id, paid_by,
             barcode, recurrence, notes, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
        ");
        $stmt->execute([
            $userId, $bill['description'], $bill['amount'], $nextDate,
            $bill['supplier'] ?? null, $bill['category_id'] ?? null, $bill['paid_by'] ?? 'ambos',
            $bill['barcode'] ?? null, $rec, $bill['notes'] ?? null,
        ]);
    }
    return true;
}

function handleAccountsPayable($db, $method, $id, $input, $action = null) {
    if (!table_exists($db, 'accounts_payable')) {
        return schema_missing_response($method, 'contas a pagar', []);
    }

    $hasCategories = table_exists($db, 'categories');
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'pending') {
                $select = 'SELECT ap.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', c.name as category_name, c.icon as category_icon';
                    $join = ' LEFT JOIN categories c ON ap.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.status = 'pending' AND ap.user_id = ? ORDER BY ap.due_date ASC");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetchAll());

            } elseif ($id === 'overdue') {
                $select = 'SELECT ap.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', c.name as category_name, c.icon as category_icon';
                    $join = ' LEFT JOIN categories c ON ap.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.status = 'pending' AND ap.due_date < CURDATE() AND ap.user_id = ? ORDER BY ap.due_date ASC");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetchAll());

            } elseif ($id) {
                $select = 'SELECT ap.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', c.name as category_name, c.icon as category_icon';
                    $join = ' LEFT JOIN categories c ON ap.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.id = ? AND ap.user_id = ?");
                $stmt->execute([$id, $userId]);
                $bill = $stmt->fetch();
                if ($bill) {
                    echo json_encode($bill);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta não encontrada']);
                }

            } else {
                $status = $_GET['status'] ?? null;
                $allowedStatuses = ['pending', 'paid', 'overdue', 'cancelled'];

                if ($status && in_array($status, $allowedStatuses)) {
                    $select = 'SELECT ap.*';
                    $join = '';
                    if ($hasCategories) {
                        $select .= ', c.name as category_name, c.icon as category_icon';
                        $join = ' LEFT JOIN categories c ON ap.category_id = c.id';
                    }
                    // "overdue" não é um status gravado no banco: são as pendentes já vencidas
                    if ($status === 'overdue') {
                        $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.status = 'pending' AND ap.due_date < CURDATE() AND ap.user_id = ? ORDER BY ap.due_date ASC");
                        $stmt->execute([$userId]);
                    } else {
                        $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.status = ? AND ap.user_id = ? ORDER BY ap.due_date ASC");
                        $stmt->execute([$status, $userId]);
                    }
                } else {
                    $select = 'SELECT ap.*';
                    $join = '';
                    if ($hasCategories) {
                        $select .= ', c.name as category_name, c.icon as category_icon';
                        $join = ' LEFT JOIN categories c ON ap.category_id = c.id';
                    }
                    $stmt = $db->prepare("{$select} FROM accounts_payable ap{$join} WHERE ap.user_id = ? ORDER BY ap.due_date ASC");
                    $stmt->execute([$userId]);
                }
                echo json_encode($stmt->fetchAll());
            }
            break;

        case 'POST':
            if ($action === 'pay') {
                // Busca a conta
                $billStmt = $db->prepare("SELECT * FROM accounts_payable WHERE id = ? AND user_id = ?");
                $billStmt->execute([$id, $userId]);
                $bill = $billStmt->fetch();

                if (!$bill) {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta não encontrada']);
                    break;
                }
                if ($bill['status'] === 'paid') {
                    echo json_encode(['message' => 'Conta já estava paga']);
                    break;
                }

                $paidDate   = !empty($input['paid_date']) ? $input['paid_date'] : date('Y-m-d');
                $paidAmount = isset($input['paid_amount']) && $input['paid_amount'] !== ''
                    ? $input['paid_amount'] : $bill['amount'];
                $bankAccountId = !empty($input['bank_account_id'])
                    ? $input['bank_account_id']
                    : (!empty($bill['bank_account_id']) ? $bill['bank_account_id'] : null);

                // Gera o lançamento de despesa + baixa o saldo da conta
                $txId = create_ledger_transaction($db, $userId, [
                    'description'     => 'Pagamento: ' . $bill['description'],
                    'amount'          => $paidAmount,
                    'type'            => 'expense',
                    'date'            => $paidDate,
                    'category_id'     => $bill['category_id'] ?? null,
                    'bank_account_id' => $bankAccountId,
                    'paid_by'         => $bill['paid_by'] ?? 'ambos',
                    'source_type'     => 'accounts_payable',
                    'source_id'       => $bill['id'],
                ]);

                // Atualiza a conta (status + referências, defensivo)
                $sets    = ["status = 'paid'", "paid_date = ?", "paid_amount = ?"];
                $params  = [$paidDate, $paidAmount];
                if (column_exists($db, 'accounts_payable', 'transaction_id')) {
                    $sets[] = "transaction_id = ?";
                    $params[] = $txId;
                }
                if (column_exists($db, 'accounts_payable', 'bank_account_id')) {
                    $sets[] = "bank_account_id = ?";
                    $params[] = $bankAccountId;
                }
                $params[] = $id;
                $params[] = $userId;
                $upd = $db->prepare("UPDATE accounts_payable SET " . implode(', ', $sets) . " WHERE id = ? AND user_id = ?");
                $upd->execute($params);

                // Recorrência: gera a próxima conta pendente
                $generated = ap_generate_recurrence($db, $userId, $bill);

                echo json_encode([
                    'message'        => 'Conta paga',
                    'transaction_id' => $txId,
                    'next_generated' => $generated,
                ]);
            } else {
                $hasBankCol = column_exists($db, 'accounts_payable', 'bank_account_id');
                $params = [
                    $userId,
                    $input['description'],
                    $input['amount'],
                    $input['due_date'],
                    !empty($input['supplier']) ? $input['supplier'] : null,
                    !empty($input['category_id']) ? $input['category_id'] : null,
                    !empty($input['paid_by']) ? $input['paid_by'] : 'ambos',
                    !empty($input['barcode']) ? $input['barcode'] : null,
                    !empty($input['recurrence']) ? $input['recurrence'] : 'none',
                    !empty($input['notes']) ? $input['notes'] : null,
                ];

                if ($hasBankCol) {
                    $stmt = $db->prepare("
                        INSERT INTO accounts_payable
                        (user_id, description, amount, due_date, supplier, category_id, paid_by,
                         barcode, recurrence, notes, bank_account_id, status, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
                    ");
                    $params[] = !empty($input['bank_account_id']) ? $input['bank_account_id'] : null;
                    $stmt->execute($params);
                } else {
                    $stmt = $db->prepare("
                        INSERT INTO accounts_payable
                        (user_id, description, amount, due_date, supplier, category_id, paid_by,
                         barcode, recurrence, notes, status, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
                    ");
                    $stmt->execute($params);
                }

                $id = $db->lastInsertId();
                http_response_code(201);
                echo json_encode(['id' => $id, 'message' => 'Conta a pagar criada']);
            }
            break;
            
        case 'PUT':
            $sets = ['description = ?', 'amount = ?', 'due_date = ?', 'supplier = ?',
                     'category_id = ?', 'paid_by = ?', 'barcode = ?', 'recurrence = ?', 'notes = ?'];
            $params = [
                $input['description'],
                $input['amount'],
                $input['due_date'],
                !empty($input['supplier']) ? $input['supplier'] : null,
                !empty($input['category_id']) ? $input['category_id'] : null,
                !empty($input['paid_by']) ? $input['paid_by'] : 'ambos',
                !empty($input['barcode']) ? $input['barcode'] : null,
                !empty($input['recurrence']) ? $input['recurrence'] : 'none',
                !empty($input['notes']) ? $input['notes'] : null,
            ];
            if (column_exists($db, 'accounts_payable', 'bank_account_id')) {
                $sets[] = 'bank_account_id = ?';
                $params[] = !empty($input['bank_account_id']) ? $input['bank_account_id'] : null;
            }
            $params[] = $input['id'];
            $params[] = $userId;
            $stmt = $db->prepare("UPDATE accounts_payable SET " . implode(', ', $sets) . " WHERE id = ? AND user_id = ?");
            $stmt->execute($params);
            echo json_encode(['message' => 'Conta atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                // Se a conta tinha um lançamento vinculado, estorna o saldo
                if (column_exists($db, 'accounts_payable', 'transaction_id')) {
                    $txStmt = $db->prepare("SELECT transaction_id FROM accounts_payable WHERE id = ? AND user_id = ?");
                    $txStmt->execute([$id, $userId]);
                    $txId = $txStmt->fetchColumn();
                    if ($txId) reverse_ledger_transaction($db, $userId, $txId);
                }
                $stmt = $db->prepare("DELETE FROM accounts_payable WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Conta excluída']);
            }
            break;
    }
}
?>
