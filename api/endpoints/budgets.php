<?php
/**
 * Endpoint: Orçamentos
 */

function handleBudgets($db, $method, $id, $input, $params = []) {
    if (!table_exists($db, 'budgets')) {
        return schema_missing_response($method, 'orcamentos', []);
    }

    $hasCategories = table_exists($db, 'categories');
    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id) {
                $select = 'SELECT b.*';
                $join = '';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON b.category_id = c.id';
                }
                $stmt = $db->prepare("{$select} FROM budgets b{$join} WHERE b.id = ? AND b.user_id = ?");
                $stmt->execute([$id, $userId]);
                $budget = $stmt->fetch();
                if ($budget) {
                    echo json_encode($budget);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Orçamento não encontrado']);
                }

            } else {
                $year = $params['year'] ?? date('Y');
                $month = $params['month'] ?? date('m');

                $select = 'SELECT b.*, COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.category_id = b.category_id AND t.type = \'expense\' AND MONTH(t.date) = b.month AND YEAR(t.date) = b.year AND t.user_id = b.user_id), 0) as spent';
                $join = '';
                $orderBy = 'b.id';
                if ($hasCategories) {
                    $select .= ', ' . fetch_optional_category_columns();
                    $join = ' LEFT JOIN categories c ON b.category_id = c.id';
                    $orderBy = 'c.name';
                }
                $stmt = $db->prepare("{$select} FROM budgets b{$join} WHERE b.year = ? AND b.month = ? AND b.user_id = ? ORDER BY {$orderBy}");
                $stmt->execute([$year, $month, $userId]);

                $budgets = $stmt->fetchAll();
                
                // Calcula percentuais
                foreach ($budgets as &$budget) {
                    $budget['percentage'] = $budget['amount'] > 0 
                        ? round(($budget['spent'] / $budget['amount']) * 100, 1) 
                        : 0;
                    $budget['remaining'] = $budget['amount'] - $budget['spent'];
                }
                
                echo json_encode($budgets);
            }
            break;
            
        case 'POST':
            $stmt = $db->prepare("
                INSERT INTO budgets (user_id, category_id, amount, year, month, owner, created_at)
                VALUES (?, ?, ?, ?, ?, ?, NOW())
            ");
            $stmt->execute([
                $userId,
                $input['category_id'],
                $input['amount'],
                $input['year'],
                $input['month'],
                $input['owner'] ?? 'ambos'
            ]);

            $id = $db->lastInsertId();
            http_response_code(201);
            echo json_encode(['id' => $id, 'message' => 'Orçamento criado']);
            break;

        case 'PUT':
            $stmt = $db->prepare("
                UPDATE budgets SET category_id = ?, amount = ?, year = ?, month = ?, owner = ?
                WHERE id = ? AND user_id = ?
            ");
            $stmt->execute([
                $input['category_id'],
                $input['amount'],
                $input['year'],
                $input['month'],
                $input['owner'] ?? 'ambos',
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Orçamento atualizado']);
            break;

        case 'DELETE':
            if ($id) {
                $stmt = $db->prepare("DELETE FROM budgets WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Orçamento excluído']);
            }
            break;
    }
}
?>
