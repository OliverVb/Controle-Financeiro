<?php
/**
 * Endpoint: Pessoas (responsáveis)
 * Substitui o ENUM fixo de paid_by/owner por uma lista editável.
 * O valor armazenado em paid_by/owner é o "slug" da pessoa.
 */

function people_make_slug($name) {
    $map = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a','é'=>'e','ê'=>'e','è'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ó'=>'o','ô'=>'o','õ'=>'o','ò'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u','ç'=>'c','ñ'=>'n',
    ];
    $s = function_exists('mb_strtolower') ? mb_strtolower(trim($name), 'UTF-8') : strtolower(trim($name));
    $s = strtr($s, $map);
    $s = preg_replace('/[^a-z0-9]+/', '_', $s);
    $s = trim($s, '_');
    return $s !== '' ? $s : 'pessoa';
}

function people_unique_slug($db, $userId, $base, $ignoreId = null) {
    $slug = $base;
    $i = 1;
    while (true) {
        $sql = "SELECT id FROM people WHERE user_id = ? AND slug = ?";
        $params = [$userId, $slug];
        if ($ignoreId !== null) { $sql .= " AND id <> ?"; $params[] = $ignoreId; }
        $stmt = $db->prepare($sql . " LIMIT 1");
        $stmt->execute($params);
        if (!$stmt->fetch()) return $slug;
        $i++;
        $slug = $base . $i;
    }
}

function people_seed_defaults($db, $userId) {
    $defaults = [
        ['fabricio', 'Fabrício', '👨', '#f59e0b'],
        ['raquel',   'Raquel',   '👩', '#ec4899'],
        ['simone',   'Simone',   '🙋‍♀️', '#8b5cf6'],
        ['milena',   'Milena',   '💁‍♀️', '#14b8a6'],
    ];
    $stmt = $db->prepare("INSERT INTO people (user_id, slug, name, icon, color, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, NOW())");
    foreach ($defaults as $d) {
        $stmt->execute([$userId, $d[0], $d[1], $d[2], $d[3]]);
    }
}

function handlePeople($db, $method, $id, $input) {
    if (!table_exists($db, 'people')) {
        return schema_missing_response($method, 'pessoas', []);
    }

    $userId = current_user_id();

    switch ($method) {
        case 'GET':
            if ($id) {
                $stmt = $db->prepare("SELECT * FROM people WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $person = $stmt->fetch();
                if ($person) {
                    echo json_encode($person);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Pessoa não encontrada']);
                }
                break;
            }

            // Auto-cria os padrões no primeiro acesso (lista vazia)
            $count = $db->prepare("SELECT COUNT(*) FROM people WHERE user_id = ?");
            $count->execute([$userId]);
            if ((int) $count->fetchColumn() === 0) {
                people_seed_defaults($db, $userId);
            }

            $stmt = $db->prepare("SELECT * FROM people WHERE user_id = ? AND is_active = 1 ORDER BY name");
            $stmt->execute([$userId]);
            echo json_encode($stmt->fetchAll());
            break;

        case 'POST':
            $name = trim($input['name'] ?? '');
            if ($name === '') {
                http_response_code(400);
                echo json_encode(['error' => 'Nome é obrigatório']);
                break;
            }
            $slug = people_unique_slug($db, $userId, people_make_slug($name));
            $stmt = $db->prepare("INSERT INTO people (user_id, slug, name, icon, color, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, NOW())");
            $stmt->execute([
                $userId,
                $slug,
                $name,
                !empty($input['icon']) ? $input['icon'] : '👤',
                !empty($input['color']) ? $input['color'] : '#6366f1',
            ]);
            $newId = $db->lastInsertId();
            http_response_code(201);
            echo json_encode(['id' => $newId, 'slug' => $slug, 'message' => 'Pessoa criada']);
            break;

        case 'PUT':
            $name = trim($input['name'] ?? '');
            if ($name === '') {
                http_response_code(400);
                echo json_encode(['error' => 'Nome é obrigatório']);
                break;
            }
            // mantém o slug estável (não quebra dados já lançados); só atualiza visual
            $stmt = $db->prepare("UPDATE people SET name = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?");
            $stmt->execute([
                $name,
                !empty($input['icon']) ? $input['icon'] : '👤',
                !empty($input['color']) ? $input['color'] : '#6366f1',
                $input['id'],
                $userId,
            ]);
            echo json_encode(['message' => 'Pessoa atualizada']);
            break;

        case 'DELETE':
            if ($id) {
                // Soft delete: preserva o histórico de lançamentos com essa pessoa
                $stmt = $db->prepare("UPDATE people SET is_active = 0 WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Pessoa removida']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;
    }
}
?>
