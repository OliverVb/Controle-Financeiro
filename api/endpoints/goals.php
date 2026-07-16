<?php
/**
 * Endpoint: Metas Financeiras
 */

function handleGoals($db, $method, $id, $input, $action = null) {
    if (!table_exists($db, 'financial_goals')) {
        return schema_missing_response($method, 'metas financeiras', []);
    }

    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id === 'active') {
                $stmt = $db->prepare("
                    SELECT * FROM financial_goals
                    WHERE status = 'active' AND user_id = ?
                    ORDER BY deadline ASC
                ");
                $stmt->execute([$userId]);
                $goals = $stmt->fetchAll();

            } elseif ($id) {
                $stmt = $db->prepare("SELECT * FROM financial_goals WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $goal = $stmt->fetch();
                if ($goal) {
                    echo json_encode($goal);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Meta não encontrada']);
                }
                return;

            } else {
                $status = $_GET['status'] ?? null;
                $allowedStatuses = ['active', 'completed', 'cancelled'];

                if ($status && $status !== 'all' && in_array($status, $allowedStatuses)) {
                    $stmt = $db->prepare("
                        SELECT * FROM financial_goals
                        WHERE status = ? AND user_id = ?
                        ORDER BY deadline ASC
                    ");
                    $stmt->execute([$status, $userId]);
                } else {
                    $stmt = $db->prepare("
                        SELECT * FROM financial_goals
                        WHERE user_id = ?
                        ORDER BY deadline ASC
                    ");
                    $stmt->execute([$userId]);
                }
                $goals = $stmt->fetchAll();
            }
            
            // Calcula progresso
            foreach ($goals as &$goal) {
                $goal['progress'] = $goal['target_amount'] > 0 
                    ? round(($goal['current_amount'] / $goal['target_amount']) * 100, 1) 
                    : 0;
                $goal['remaining'] = $goal['target_amount'] - $goal['current_amount'];
            }
            
            echo json_encode($goals);
            break;
            
        case 'POST':
            if ($action === 'add') {
                // Adicionar valor à meta
                $stmt = $db->prepare("SELECT * FROM financial_goals WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $goal = $stmt->fetch();

                if ($goal) {
                    $newAmount = $goal['current_amount'] + $input['amount'];
                    $status = $newAmount >= $goal['target_amount'] ? 'completed' : 'active';

                    $updateStmt = $db->prepare("
                        UPDATE financial_goals SET current_amount = ?, status = ? WHERE id = ? AND user_id = ?
                    ");
                    $updateStmt->execute([$newAmount, $status, $id, $userId]);

                    echo json_encode([
                        'message' => 'Valor adicionado',
                        'current_amount' => $newAmount,
                        'status' => $status
                    ]);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Meta não encontrada']);
                }
            } else {
                $stmt = $db->prepare("
                    INSERT INTO financial_goals
                    (user_id, name, description, target_amount, current_amount, deadline, priority, owner, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
                ");
                $stmt->execute([
                    $userId,
                    $input['name'],
                    $input['description'] ?? null,
                    $input['target_amount'],
                    $input['current_amount'] ?? 0,
                    $input['deadline'],
                    $input['priority'] ?? 'medium',
                    $input['owner'] ?? 'ambos'
                ]);
                
                $id = $db->lastInsertId();
                http_response_code(201);
                echo json_encode(['id' => $id, 'message' => 'Meta criada']);
            }
            break;
            
        case 'PUT':
            $stmt = $db->prepare("
                UPDATE financial_goals
                SET name = ?, description = ?, target_amount = ?, current_amount = ?,
                    deadline = ?, priority = ?, owner = ?, status = ?
                WHERE id = ? AND user_id = ?
            ");

            $status = $input['current_amount'] >= $input['target_amount'] ? 'completed' : ($input['status'] ?? 'active');

            $stmt->execute([
                $input['name'],
                $input['description'] ?? null,
                $input['target_amount'],
                $input['current_amount'] ?? 0,
                $input['deadline'],
                $input['priority'] ?? 'medium',
                $input['owner'] ?? 'ambos',
                $status,
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Meta atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                $stmt = $db->prepare("DELETE FROM financial_goals WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Meta excluída']);
            }
            break;
    }
}
?>
