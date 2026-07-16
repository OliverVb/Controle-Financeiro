<?php
/**
 * Endpoint: Prestações/Parcelamentos
 */

/** Valida os campos de uma prestação. Retorna mensagem de erro ou null. */
function installment_validate_input($input) {
    if (!isset($input['name']) || trim((string) $input['name']) === '') {
        return 'Informe o nome da prestação';
    }
    if (!isset($input['total_amount']) || !is_numeric($input['total_amount']) || (float) $input['total_amount'] <= 0) {
        return 'Informe um valor total maior que zero';
    }
    if (!isset($input['total_installments']) || (int) $input['total_installments'] < 1) {
        return 'O total de parcelas deve ser no mínimo 1';
    }
    return null;
}

/** Valor de uma parcela; a última absorve a diferença de arredondamento. */
function installment_value($totalAmount, $totalInstallments, $installmentNumber = null) {
    $total = max(1, (int) $totalInstallments);
    $per = round((float) $totalAmount / $total, 2);
    if ($installmentNumber !== null && (int) $installmentNumber === $total) {
        return round((float) $totalAmount - $per * ($total - 1), 2);
    }
    return $per;
}

function handleInstallments($db, $method, $id, $input, $action = null) {
    if (!table_exists($db, 'installments')) {
        return schema_missing_response($method, 'prestacoes', []);
    }

    $hasCategories = table_exists($db, 'categories');
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id) {
                $select = 'SELECT i.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON i.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM installments i{$join} WHERE i.id = ? AND i.user_id = ?");
                $stmt->execute([$id, $userId]);
                $installment = $stmt->fetch();

                if ($installment) {
                    // Calcula progresso
                    $total = max(1, (int) $installment['total_installments']);
                    $installment['progress'] = round(($installment['paid_installments'] / $total) * 100, 1);
                    $installment['remaining'] = $installment['total_installments'] - $installment['paid_installments'];
                    echo json_encode($installment);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Prestação não encontrada']);
                }
            } else {
                // Listar todas ativas
                $select = 'SELECT i.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON i.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM installments i{$join} WHERE i.paid_installments < i.total_installments AND i.user_id = ? ORDER BY i.created_at DESC");
                $stmt->execute([$userId]);

                $installments = $stmt->fetchAll();
                
                // Adiciona cálculos
                foreach ($installments as &$inst) {
                    $total = max(1, (int) $inst['total_installments']);
                    $inst['progress'] = round(($inst['paid_installments'] / $total) * 100, 1);
                    $inst['remaining'] = $inst['total_installments'] - $inst['paid_installments'];
                    $inst['installment_value'] = installment_value($inst['total_amount'], $total);
                }
                
                echo json_encode($installments);
            }
            break;
            
        case 'POST':
            // Verificar se é ação de pagar parcela
            if ($action === 'pay') {
                $stmt = $db->prepare("SELECT * FROM installments WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $installment = $stmt->fetch();

                if ($installment && $installment['paid_installments'] < $installment['total_installments']) {
                    $newPaid = $installment['paid_installments'] + 1;
                    $paidDate = !empty($input['paid_date']) ? $input['paid_date'] : date('Y-m-d');
                    // A última parcela absorve a diferença de arredondamento (soma fecha com o total)
                    $parcelaValue = installment_value($installment['total_amount'], $installment['total_installments'], $newPaid);
                    $bankAccountId = !empty($input['bank_account_id'])
                        ? $input['bank_account_id']
                        : ($installment['bank_account_id'] ?? null);

                    // Gera o lançamento de despesa da parcela + baixa o saldo
                    $txId = create_ledger_transaction($db, $userId, [
                        'description'     => "Parcela {$newPaid}/{$installment['total_installments']}: {$installment['name']}",
                        'amount'          => $parcelaValue,
                        'type'            => 'expense',
                        'date'            => $paidDate,
                        'category_id'     => $installment['category_id'] ?? null,
                        'bank_account_id' => $bankAccountId,
                        'paid_by'         => $installment['paid_by'] ?? 'ambos',
                        'source_type'     => 'installment',
                        'source_id'       => $installment['id'],
                    ]);

                    $updateStmt = $db->prepare("
                        UPDATE installments SET paid_installments = ?, last_payment_date = ? WHERE id = ? AND user_id = ?
                    ");
                    $updateStmt->execute([$newPaid, $paidDate, $id, $userId]);

                    // Registra o pagamento da parcela
                    if (table_exists($db, 'installment_payments')) {
                        $payStmt = $db->prepare("
                            INSERT INTO installment_payments
                            (user_id, installment_id, installment_number, transaction_id, amount, paid_date, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, NOW())
                        ");
                        $payStmt->execute([$userId, $id, $newPaid, $txId, $parcelaValue, $paidDate]);
                    }

                    echo json_encode([
                        'message' => 'Parcela paga',
                        'paid_installments' => $newPaid,
                        'remaining' => $installment['total_installments'] - $newPaid,
                        'transaction_id' => $txId
                    ]);
                } else {
                    http_response_code(400);
                    echo json_encode(['error' => 'Não há parcelas pendentes']);
                }
            } else {
                // Criar nova prestação
                if ($error = installment_validate_input($input)) {
                    http_response_code(400);
                    echo json_encode(['error' => $error]);
                    break;
                }
                $fields = ['user_id', 'name', 'description', 'total_amount', 'total_installments',
                           'paid_installments', 'category_id', 'paid_by', 'due_day', 'created_at'];
                $placeholders = ['?', '?', '?', '?', '?', '0', '?', '?', '?', 'NOW()'];
                $values = [
                    $userId,
                    $input['name'],
                    !empty($input['description']) ? $input['description'] : null,
                    $input['total_amount'],
                    $input['total_installments'],
                    !empty($input['category_id']) ? $input['category_id'] : null,
                    !empty($input['paid_by']) ? $input['paid_by'] : 'ambos',
                    !empty($input['due_day']) ? $input['due_day'] : 1
                ];
                if (column_exists($db, 'installments', 'bank_account_id')) {
                    array_splice($fields, 9, 0, 'bank_account_id');       // antes de created_at
                    array_splice($placeholders, 9, 0, '?');
                    $values[] = !empty($input['bank_account_id']) ? $input['bank_account_id'] : null;
                }
                $stmt = $db->prepare("INSERT INTO installments (" . implode(', ', $fields) . ") VALUES (" . implode(', ', $placeholders) . ")");
                $stmt->execute($values);

                $id = $db->lastInsertId();
                http_response_code(201);
                echo json_encode(['id' => $id, 'message' => 'Prestação criada']);
            }
            break;
            
        case 'PUT':
            if ($error = installment_validate_input($input)) {
                http_response_code(400);
                echo json_encode(['error' => $error]);
                break;
            }
            $stmt = $db->prepare("
                UPDATE installments
                SET name = ?, description = ?, total_amount = ?, total_installments = ?,
                    paid_installments = ?, category_id = ?, paid_by = ?, due_day = ?
                WHERE id = ? AND user_id = ?
            ");
            $stmt->execute([
                $input['name'],
                !empty($input['description']) ? $input['description'] : null,
                $input['total_amount'],
                $input['total_installments'],
                $input['paid_installments'] ?? 0,
                !empty($input['category_id']) ? $input['category_id'] : null,
                !empty($input['paid_by']) ? $input['paid_by'] : 'ambos',
                !empty($input['due_day']) ? $input['due_day'] : 1,
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Prestação atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                // Estorna os lançamentos das parcelas já pagas
                if (table_exists($db, 'installment_payments')) {
                    $payStmt = $db->prepare("SELECT transaction_id FROM installment_payments WHERE installment_id = ? AND user_id = ?");
                    $payStmt->execute([$id, $userId]);
                    foreach ($payStmt->fetchAll() as $p) {
                        if (!empty($p['transaction_id'])) reverse_ledger_transaction($db, $userId, $p['transaction_id']);
                    }
                    $db->prepare("DELETE FROM installment_payments WHERE installment_id = ? AND user_id = ?")
                       ->execute([$id, $userId]);
                }
                $stmt = $db->prepare("DELETE FROM installments WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Prestação excluída']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
