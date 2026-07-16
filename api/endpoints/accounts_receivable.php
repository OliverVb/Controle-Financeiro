<?php
/**
 * Endpoint: Contas a Receber
 */

function handleAccountsReceivable($db, $method, $id, $input, $action = null) {
    if (!table_exists($db, 'accounts_receivable')) {
        return schema_missing_response($method, 'contas a receber', []);
    }

    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'pending') {
                $stmt = $db->prepare("
                    SELECT * FROM accounts_receivable
                    WHERE status = 'pending' AND user_id = ?
                    ORDER BY due_date ASC
                ");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetchAll());

            } elseif ($id) {
                $stmt = $db->prepare("SELECT * FROM accounts_receivable WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $rec = $stmt->fetch();
                if ($rec) {
                    echo json_encode($rec);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta não encontrada']);
                }

            } else {
                $status = $_GET['status'] ?? null;
                $allowedStatuses = ['pending', 'received', 'overdue', 'cancelled'];

                if ($status && in_array($status, $allowedStatuses)) {
                    $stmt = $db->prepare("
                        SELECT * FROM accounts_receivable
                        WHERE status = ? AND user_id = ?
                        ORDER BY due_date ASC
                    ");
                    $stmt->execute([$status, $userId]);
                } else {
                    $stmt = $db->prepare("
                        SELECT * FROM accounts_receivable
                        WHERE user_id = ?
                        ORDER BY due_date ASC
                    ");
                    $stmt->execute([$userId]);
                }
                echo json_encode($stmt->fetchAll());
            }
            break;

        case 'POST':
            if ($action === 'receive') {
                $recStmt = $db->prepare("SELECT * FROM accounts_receivable WHERE id = ? AND user_id = ?");
                $recStmt->execute([$id, $userId]);
                $rec = $recStmt->fetch();

                if (!$rec) {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta não encontrada']);
                    break;
                }
                if ($rec['status'] === 'received') {
                    echo json_encode(['message' => 'Recebimento já registrado']);
                    break;
                }

                $receivedDate   = !empty($input['received_date']) ? $input['received_date'] : date('Y-m-d');
                $receivedAmount = isset($input['received_amount']) && $input['received_amount'] !== ''
                    ? $input['received_amount'] : $rec['amount'];
                $bankAccountId  = !empty($input['bank_account_id'])
                    ? $input['bank_account_id']
                    : (!empty($rec['bank_account_id']) ? $rec['bank_account_id'] : null);

                // Gera o lançamento de receita + soma ao saldo da conta
                $txId = create_ledger_transaction($db, $userId, [
                    'description'     => 'Recebimento: ' . $rec['description'],
                    'amount'          => $receivedAmount,
                    'type'            => 'income',
                    'date'            => $receivedDate,
                    'bank_account_id' => $bankAccountId,
                    'paid_by'         => $rec['owner'] ?? 'ambos',
                    'source_type'     => 'accounts_receivable',
                    'source_id'       => $rec['id'],
                ]);

                $sets   = ["status = 'received'", "received_date = ?", "received_amount = ?"];
                $params = [$receivedDate, $receivedAmount];
                if (column_exists($db, 'accounts_receivable', 'transaction_id')) {
                    $sets[] = "transaction_id = ?";
                    $params[] = $txId;
                }
                if (column_exists($db, 'accounts_receivable', 'bank_account_id')) {
                    $sets[] = "bank_account_id = ?";
                    $params[] = $bankAccountId;
                }
                $params[] = $id;
                $params[] = $userId;
                $upd = $db->prepare("UPDATE accounts_receivable SET " . implode(', ', $sets) . " WHERE id = ? AND user_id = ?");
                $upd->execute($params);

                echo json_encode(['message' => 'Recebimento registrado', 'transaction_id' => $txId]);
            } else {
                $stmt = $db->prepare("
                    INSERT INTO accounts_receivable
                    (user_id, description, amount, due_date, customer, owner, notes, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
                ");
                $stmt->execute([
                    $userId,
                    $input['description'],
                    $input['amount'],
                    $input['due_date'],
                    $input['customer'] ?? null,
                    $input['owner'] ?? 'ambos',
                    $input['notes'] ?? null
                ]);

                $id = $db->lastInsertId();
                http_response_code(201);
                echo json_encode(['id' => $id, 'message' => 'Conta a receber criada']);
            }
            break;

        case 'PUT':
            $stmt = $db->prepare("
                UPDATE accounts_receivable
                SET description = ?, amount = ?, due_date = ?, customer = ?, owner = ?, notes = ?
                WHERE id = ? AND user_id = ?
            ");
            $stmt->execute([
                $input['description'],
                $input['amount'],
                $input['due_date'],
                $input['customer'] ?? null,
                $input['owner'] ?? 'ambos',
                $input['notes'] ?? null,
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Conta atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                if (column_exists($db, 'accounts_receivable', 'transaction_id')) {
                    $txStmt = $db->prepare("SELECT transaction_id FROM accounts_receivable WHERE id = ? AND user_id = ?");
                    $txStmt->execute([$id, $userId]);
                    $txId = $txStmt->fetchColumn();
                    if ($txId) reverse_ledger_transaction($db, $userId, $txId);
                }
                $stmt = $db->prepare("DELETE FROM accounts_receivable WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Conta excluída']);
            }
            break;
    }
}
?>
