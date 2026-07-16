<?php
/**
 * Endpoint: Contas Fixas (Despesas Mensais Recorrentes)
 */

function handleFixedExpenses($db, $method, $id, $input, $action = null) {
    if (!table_exists($db, 'fixed_expenses')) {
        return schema_missing_response($method, 'contas fixas', []);
    }

    $hasCategories = table_exists($db, 'categories');
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id) {
                $select = 'SELECT fe.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON fe.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM fixed_expenses fe{$join} WHERE fe.id = ? AND fe.user_id = ?");
                $stmt->execute([$id, $userId]);
                $expense = $stmt->fetch();

                if ($expense) {
                    echo json_encode($expense);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta fixa não encontrada']);
                }
            } else {
                // Listar todas com status calculado para o mês selecionado
                $year  = (int) ($_GET['year']  ?? date('Y'));
                $month = (int) ($_GET['month'] ?? date('n'));
                $now   = new DateTime();
                $currentDay = (int) $now->format('j');
                $isCurrentMonth = ($year == (int)$now->format('Y') && $month == (int)$now->format('n'));
                $isPastMonth    = ($year < (int)$now->format('Y')) ||
                                  ($year == (int)$now->format('Y') && $month < (int)$now->format('n'));

                $hasPayments = table_exists($db, 'fixed_expense_payments');

                $select = 'SELECT fe.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON fe.category_id = c.id';
                }
                if ($hasPayments) {
                    $select .= ', fp.id AS payment_id, fp.paid_date AS paid_date, fp.amount AS paid_amount, fp.transaction_id AS transaction_id';
                    $join .= ' LEFT JOIN fixed_expense_payments fp ON fp.fixed_expense_id = fe.id AND fp.year = ' . $year . ' AND fp.month = ' . $month . ' AND fp.user_id = ' . (int)$userId;
                }
                $stmt = $db->prepare("{$select} FROM fixed_expenses fe{$join} WHERE fe.is_active = 1 AND fe.user_id = ? ORDER BY CASE WHEN fe.due_day < DAY(CURDATE()) THEN 0 ELSE 1 END ASC, fe.due_day ASC");
                $stmt->execute([$userId]);

                $expenses = $stmt->fetchAll();

                foreach ($expenses as &$expense) {
                    $dueDay = (int) $expense['due_day'];
                    $isPaid = $hasPayments && !empty($expense['payment_id']);
                    $expense['is_paid'] = $isPaid;

                    if ($isPaid) {
                        $expense['status'] = 'paid';
                        $expense['status_label'] = 'Paga';
                    } elseif ($isPastMonth) {
                        $expense['status'] = 'overdue';
                        $expense['status_label'] = 'Vencida';
                    } elseif (!$isCurrentMonth) {
                        // mês futuro
                        $expense['status'] = 'upcoming';
                        $expense['status_label'] = 'A vencer';
                    } elseif ($dueDay < $currentDay) {
                        $expense['status'] = 'overdue';
                        $expense['status_label'] = 'Vencida';
                    } elseif ($dueDay <= $currentDay + 5) {
                        $expense['status'] = 'due_soon';
                        $expense['status_label'] = 'Em breve';
                    } else {
                        $expense['status'] = 'upcoming';
                        $expense['status_label'] = 'A vencer';
                    }
                }

                echo json_encode($expenses);
            }
            break;
            
        case 'POST':
            if ($action === 'pay' || $action === 'unpay') {
                if (!table_exists($db, 'fixed_expense_payments')) {
                    http_response_code(409);
                    echo json_encode(['error' => 'Estrutura de pagamentos de contas fixas não criada. Rode add_accounting_integration.sql.']);
                    break;
                }

                $feStmt = $db->prepare("SELECT * FROM fixed_expenses WHERE id = ? AND user_id = ?");
                $feStmt->execute([$id, $userId]);
                $fe = $feStmt->fetch();
                if (!$fe) {
                    http_response_code(404);
                    echo json_encode(['error' => 'Conta fixa não encontrada']);
                    break;
                }

                $year  = (int) ($input['year']  ?? date('Y'));
                $month = (int) ($input['month'] ?? date('n'));

                if ($action === 'unpay') {
                    // Estorna o pagamento daquele mês
                    $pStmt = $db->prepare("SELECT transaction_id FROM fixed_expense_payments WHERE fixed_expense_id = ? AND year = ? AND month = ? AND user_id = ?");
                    $pStmt->execute([$id, $year, $month, $userId]);
                    $txId = $pStmt->fetchColumn();
                    if ($txId) reverse_ledger_transaction($db, $userId, $txId);
                    $db->prepare("DELETE FROM fixed_expense_payments WHERE fixed_expense_id = ? AND year = ? AND month = ? AND user_id = ?")
                       ->execute([$id, $year, $month, $userId]);
                    echo json_encode(['message' => 'Pagamento estornado']);
                    break;
                }

                // pay — checa se já não foi pago
                $chk = $db->prepare("SELECT id FROM fixed_expense_payments WHERE fixed_expense_id = ? AND year = ? AND month = ? AND user_id = ?");
                $chk->execute([$id, $year, $month, $userId]);
                if ($chk->fetch()) {
                    echo json_encode(['message' => 'Conta fixa já paga neste mês']);
                    break;
                }

                $paidAmount = isset($input['paid_amount']) && $input['paid_amount'] !== '' ? $input['paid_amount'] : $fe['amount'];
                $dueDay = max(1, min(28, (int) $fe['due_day']));
                $paidDate = !empty($input['paid_date']) ? $input['paid_date'] : sprintf('%04d-%02d-%02d', $year, $month, $dueDay);
                $bankAccountId = !empty($input['bank_account_id']) ? $input['bank_account_id'] : null;

                $txId = create_ledger_transaction($db, $userId, [
                    'description'     => $fe['name'],
                    'amount'          => $paidAmount,
                    'type'            => 'expense',
                    'date'            => $paidDate,
                    'category_id'     => $fe['category_id'] ?? null,
                    'bank_account_id' => $bankAccountId,
                    'paid_by'         => $fe['paid_by'] ?? 'ambos',
                    'source_type'     => 'fixed_expense',
                    'source_id'       => $fe['id'],
                ]);

                $ins = $db->prepare("
                    INSERT INTO fixed_expense_payments
                    (user_id, fixed_expense_id, year, month, transaction_id, amount, paid_date, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                ");
                $ins->execute([$userId, $id, $year, $month, $txId, $paidAmount, $paidDate]);

                echo json_encode(['message' => 'Conta fixa paga', 'transaction_id' => $txId]);
                break;
            }

            $stmt = $db->prepare("
                INSERT INTO fixed_expenses
                (user_id, name, description, amount, due_day, category_id, paid_by, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())
            ");
            $stmt->execute([
                $userId,
                $input['name'],
                !empty($input['description']) ? $input['description'] : null,
                $input['amount'],
                $input['due_day'],
                !empty($input['category_id']) ? $input['category_id'] : null,
                !empty($input['paid_by']) ? $input['paid_by'] : 'ambos'
            ]);

            $id = $db->lastInsertId();
            http_response_code(201);
            echo json_encode(['id' => $id, 'message' => 'Conta fixa criada']);
            break;

        case 'PUT':
            $stmt = $db->prepare("
                UPDATE fixed_expenses
                SET name = ?, description = ?, amount = ?, due_day = ?,
                    category_id = ?, paid_by = ?, is_active = ?
                WHERE id = ? AND user_id = ?
            ");
            $stmt->execute([
                $input['name'],
                !empty($input['description']) ? $input['description'] : null,
                $input['amount'],
                $input['due_day'],
                !empty($input['category_id']) ? $input['category_id'] : null,
                !empty($input['paid_by']) ? $input['paid_by'] : 'ambos',
                isset($input['is_active']) ? (int)$input['is_active'] : 1,
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Conta fixa atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                // Soft delete - apenas desativa
                $stmt = $db->prepare("UPDATE fixed_expenses SET is_active = 0 WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Conta fixa excluída']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
