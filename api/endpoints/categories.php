<?php
/**
 * Endpoint: Categorias
 */

function handleCategories($db, $method, $id, $input) {
    if (!table_exists($db, 'categories')) {
        return schema_missing_response($method, 'categorias', []);
    }

    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id) {
                // Buscar por ID
                $stmt = $db->prepare("SELECT * FROM categories WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $category = $stmt->fetch();

                if ($category) {
                    echo json_encode($category);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Categoria não encontrada']);
                }
            } else {
                // Listar todas
                $stmt = $db->prepare("SELECT * FROM categories WHERE user_id = ? ORDER BY name");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetchAll());
            }
            break;

        case 'POST':
            $stmt = $db->prepare("INSERT INTO categories (user_id, name, icon, color) VALUES (?, ?, ?, ?)");
            $stmt->execute([
                $userId,
                $input['name'],
                $input['icon'] ?? '📦',
                $input['color'] ?? '#4361ee'
            ]);

            $id = $db->lastInsertId();
            http_response_code(201);
            echo json_encode(['id' => $id, 'message' => 'Categoria criada']);
            break;

        case 'PUT':
            $stmt = $db->prepare("UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?");
            $stmt->execute([
                $input['name'],
                !empty($input['icon']) ? $input['icon'] : '📦',
                $input['color'],
                $input['id'],
                $userId
            ]);
            echo json_encode(['message' => 'Categoria atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                $stmt = $db->prepare("DELETE FROM categories WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Categoria excluída']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
