<?php
/**
 * Endpoint: Transações
 */

function resolve_foreign_key_or_null($db, $tableName, $rawValue, $labelColumn = null, $userId = null) {
    if ($rawValue === null || $rawValue === '') {
        return null;
    }

    if (!table_exists($db, $tableName)) {
        return null;
    }

    $value = is_string($rawValue) ? trim($rawValue) : $rawValue;
    if ($value === '' || $value === 'null' || $value === 'undefined') {
        return null;
    }

    $idDataType = column_data_type($db, $tableName, 'id');
    if (in_array($idDataType, ['int', 'tinyint', 'smallint', 'mediumint', 'bigint'], true) && is_numeric($value)) {
        $value = (int) $value;
    }

    $ownerFilter = $userId !== null && column_exists($db, $tableName, 'user_id') ? ' AND user_id = ?' : '';
    $ownerBinding = $ownerFilter ? [$userId] : [];

    $stmt = $db->prepare("SELECT id FROM {$tableName} WHERE id = ?{$ownerFilter} LIMIT 1");
    $stmt->execute(array_merge([$value], $ownerBinding));
    $resolved = $stmt->fetchColumn();

    if ($resolved !== false) {
        return $resolved;
    }

    if ($labelColumn && column_exists($db, $tableName, $labelColumn)) {
        $stmt = $db->prepare("SELECT id FROM {$tableName} WHERE {$labelColumn} = ?{$ownerFilter} LIMIT 1");
        $stmt->execute(array_merge([$value], $ownerBinding));
        $resolvedByLabel = $stmt->fetchColumn();
        if ($resolvedByLabel !== false) {
            return $resolvedByLabel;
        }
    }

    return null;
}

/** Valida os campos obrigatórios de uma transação. Retorna mensagem de erro ou null. */
function tx_validate_input($input) {
    if (!isset($input['description']) || trim((string) $input['description']) === '') {
        return 'Informe a descrição';
    }
    if (!isset($input['amount']) || !is_numeric($input['amount']) || (float) $input['amount'] <= 0) {
        return 'Informe um valor maior que zero';
    }
    if (!in_array($input['type'] ?? null, ['income', 'expense'], true)) {
        return 'Tipo inválido (use income ou expense)';
    }
    $date = $input['date'] ?? '';
    if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        return 'Data inválida (formato AAAA-MM-DD)';
    }
    return null;
}

function handleTransactions($db, $method, $id, $input, $params = []) {
    if (!table_exists($db, 'transactions')) {
        return schema_missing_response($method, 'transacoes', []);
    }

    $hasCategories = table_exists($db, 'categories');
    $hasBankAccounts = table_exists($db, 'bank_accounts');
    $transactionCategoryColumn = column_exists($db, 'transactions', 'category_id') ? 'category_id' : (column_exists($db, 'transactions', 'category') ? 'category' : null);
    $transactionBankAccountColumn = column_exists($db, 'transactions', 'bank_account_id') ? 'bank_account_id' : (column_exists($db, 'transactions', 'bank_account') ? 'bank_account' : null);
    $categoryJoin = $hasCategories && $transactionCategoryColumn ? " LEFT JOIN categories c ON t.{$transactionCategoryColumn} = c.id" : '';
    $bankAccountJoin = $hasBankAccounts && $transactionBankAccountColumn ? " LEFT JOIN bank_accounts ba ON t.{$transactionBankAccountColumn} = ba.id" : '';
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'summary') {
                // Resumo mensal
                $month = $params['month'] ?? date('m');
                $year = $params['year'] ?? date('Y');

                $stmt = $db->prepare("
                    SELECT
                        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income,
                        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expenses
                    FROM transactions
                    WHERE MONTH(date) = ? AND YEAR(date) = ? AND user_id = ?
                ");
                $stmt->execute([$month, $year, $userId]);
                $result = $stmt->fetch();

                $result['balance'] = $result['total_income'] - $result['total_expenses'];
                echo json_encode($result);

            } elseif ($id) {
                $select = 'SELECT t.*';
                if ($hasCategories) {
                    $select .= ', c.name as category_name, c.icon as category_icon, c.color as category_color';
                }
                if ($hasBankAccounts) {
                    $select .= ', ba.name as bank_account_name';
                }
                $stmt = $db->prepare("{$select} FROM transactions t{$categoryJoin}{$bankAccountJoin} WHERE t.id = ? AND t.user_id = ?");
                $stmt->execute([$id, $userId]);
                $transaction = $stmt->fetch();

                if ($transaction) {
                    echo json_encode($transaction);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Transação não encontrada']);
                }
            } else {
                // Listar com filtros
                $where = ['t.user_id = ?'];
                $bindings = [$userId];

                if (!empty($params['type'])) {
                    $where[] = "t.type = ?";
                    $bindings[] = $params['type'];
                }
                
                if (!empty($params['category'])) {
                    if ($transactionCategoryColumn) {
                        $where[] = "t.{$transactionCategoryColumn} = ?";
                        $bindings[] = $params['category'];
                    }
                }
                
                if (!empty($params['startDate'])) {
                    $where[] = "t.date >= ?";
                    $bindings[] = $params['startDate'];
                }
                
                if (!empty($params['endDate'])) {
                    $where[] = "t.date <= ?";
                    $bindings[] = $params['endDate'];
                }

                if (!empty($params['search'])) {
                    $term = '%' . $params['search'] . '%';
                    if (column_exists($db, 'transactions', 'notes')) {
                        $where[] = "(t.description LIKE ? OR t.notes LIKE ?)";
                        $bindings[] = $term;
                        $bindings[] = $term;
                    } else {
                        $where[] = "t.description LIKE ?";
                        $bindings[] = $term;
                    }
                }
                
                $whereClause = count($where) > 0 ? 'WHERE ' . implode(' AND ', $where) : '';
                
                $select = 'SELECT t.*';
                if ($hasCategories) {
                    $select .= ', c.name as category_name, c.icon as category_icon, c.color as category_color';
                }
                if ($hasBankAccounts) {
                    $select .= ', ba.name as bank_account_name';
                }
                // Limite configurável (?limit=N), padrão 500, teto 2000
                $limit = min(max((int) ($params['limit'] ?? 500), 1), 2000);
                $stmt = $db->prepare("{$select} FROM transactions t{$categoryJoin}{$bankAccountJoin} {$whereClause} ORDER BY t.date DESC, t.id DESC LIMIT {$limit}");
                $stmt->execute($bindings);
                echo json_encode($stmt->fetchAll());
            }
            break;
            
        case 'POST':
            if ($error = tx_validate_input($input)) {
                http_response_code(400);
                echo json_encode(['error' => $error]);
                break;
            }
            $createdId = null;
            $rawCategory = $input['category_id'] ?? $input['category'] ?? $input['category_name'] ?? null;
            $rawBankAccount = $input['bank_account_id'] ?? $input['bank_account'] ?? null;
            $categoryValue = resolve_foreign_key_or_null($db, 'categories', $rawCategory, 'name', $userId);
            $bankAccountValue = resolve_foreign_key_or_null($db, 'bank_accounts', $rawBankAccount, 'name', $userId);
            $fields = ['user_id', 'description', 'amount', 'type', 'date'];
            $values = [
                $userId,
                $input['description'],
                $input['amount'],
                $input['type'],
                $input['date']
            ];

            if (table_uses_uuid_primary_key($db, 'transactions')) {
                $createdId = generate_uuid_v4();
                array_unshift($fields, 'id');
                array_unshift($values, $createdId);
            }

            if ($transactionCategoryColumn) {
                $fields[] = $transactionCategoryColumn;
                $values[] = $categoryValue;
            }

            if ($transactionBankAccountColumn) {
                $fields[] = $transactionBankAccountColumn;
                $values[] = $bankAccountValue;
            }

            if (column_exists($db, 'transactions', 'paid_by')) {
                $fields[] = 'paid_by';
                $values[] = !empty($input['paid_by']) ? $input['paid_by'] : 'ambos';
            }

            if (column_exists($db, 'transactions', 'notes')) {
                $fields[] = 'notes';
                $values[] = !empty($input['notes']) ? $input['notes'] : null;
            }

            if (column_exists($db, 'transactions', 'created_at')) {
                $fields[] = 'created_at';
            }

            $placeholders = array_fill(0, count($fields), '?');
            if (in_array('created_at', $fields, true)) {
                $createdAtIndex = array_search('created_at', $fields, true);
                $placeholders[$createdAtIndex] = 'NOW()';
            }

            $stmt = $db->prepare("INSERT INTO transactions (" . implode(', ', $fields) . ") VALUES (" . implode(', ', $placeholders) . ")");
            $stmt->execute($values);

            $id = $createdId ?: $db->lastInsertId();

            // Atualiza o saldo da conta bancária vinculada
            if ($transactionBankAccountColumn && $bankAccountValue) {
                adjust_account_balance($db, $bankAccountValue, $userId,
                    tx_signed_amount($input['type'], $input['amount']));
            }

            http_response_code(201);
            echo json_encode(['id' => $id, 'message' => 'Transação criada']);
            break;
            
        case 'PUT':
            if ($error = tx_validate_input($input)) {
                http_response_code(400);
                echo json_encode(['error' => $error]);
                break;
            }
            if (empty($input['id'])) {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
                break;
            }
            $rawCategory = $input['category_id'] ?? $input['category'] ?? $input['category_name'] ?? null;
            $rawBankAccount = $input['bank_account_id'] ?? $input['bank_account'] ?? null;
            $categoryValue = resolve_foreign_key_or_null($db, 'categories', $rawCategory, 'name', $userId);
            $bankAccountValue = resolve_foreign_key_or_null($db, 'bank_accounts', $rawBankAccount, 'name', $userId);

            // Estado anterior (para reverter o saldo antes de aplicar o novo).
            // Se a transação não existe, aborta antes de mexer em qualquer saldo.
            $oldCols = $transactionBankAccountColumn
                ? "type, amount, {$transactionBankAccountColumn} AS bank_account_id"
                : 'type, amount';
            $oldStmt = $db->prepare("SELECT {$oldCols} FROM transactions WHERE id = ? AND user_id = ?");
            $oldStmt->execute([$input['id'], $userId]);
            $oldTx = $oldStmt->fetch();
            if (!$oldTx) {
                http_response_code(404);
                echo json_encode(['error' => 'Transação não encontrada']);
                break;
            }
            $assignments = [
                'description = ?',
                'amount = ?',
                'type = ?',
                'date = ?'
            ];
            $values = [
                $input['description'],
                $input['amount'],
                $input['type'],
                $input['date']
            ];

            if ($transactionCategoryColumn) {
                $assignments[] = "{$transactionCategoryColumn} = ?";
                $values[] = $categoryValue;
            }

            if ($transactionBankAccountColumn) {
                $assignments[] = "{$transactionBankAccountColumn} = ?";
                $values[] = $bankAccountValue;
            }

            if (column_exists($db, 'transactions', 'paid_by')) {
                $assignments[] = 'paid_by = ?';
                $values[] = !empty($input['paid_by']) ? $input['paid_by'] : 'ambos';
            }

            if (column_exists($db, 'transactions', 'notes')) {
                $assignments[] = 'notes = ?';
                $values[] = !empty($input['notes']) ? $input['notes'] : null;
            }

            $values[] = $input['id'];
            $values[] = $userId;
            $stmt = $db->prepare("UPDATE transactions SET " . implode(', ', $assignments) . " WHERE id = ? AND user_id = ?");
            $stmt->execute($values);

            // Reverte o efeito antigo no saldo e aplica o novo
            if ($transactionBankAccountColumn) {
                if ($oldTx && !empty($oldTx['bank_account_id'])) {
                    adjust_account_balance($db, $oldTx['bank_account_id'], $userId,
                        -tx_signed_amount($oldTx['type'], $oldTx['amount']));
                }
                if ($bankAccountValue) {
                    adjust_account_balance($db, $bankAccountValue, $userId,
                        tx_signed_amount($input['type'], $input['amount']));
                }
            }

            echo json_encode(['message' => 'Transação atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                // Reverte o saldo e remove o lançamento
                reverse_ledger_transaction($db, $userId, $id);
                echo json_encode(['message' => 'Transação excluída']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
