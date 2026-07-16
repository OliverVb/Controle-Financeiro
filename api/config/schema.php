<?php

function table_exists($db, $tableName) {
    static $cache = [];

    if (array_key_exists($tableName, $cache)) {
        return $cache[$tableName];
    }

    $stmt = $db->prepare("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
    $stmt->execute([$tableName]);
    $cache[$tableName] = (int) $stmt->fetchColumn() > 0;

    return $cache[$tableName];
}

function column_exists($db, $tableName, $columnName) {
    static $cache = [];
    $key = $tableName . '.' . $columnName;

    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }

    $stmt = $db->prepare("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $stmt->execute([$tableName, $columnName]);
    $cache[$key] = (int) $stmt->fetchColumn() > 0;

    return $cache[$key];
}

function column_data_type($db, $tableName, $columnName) {
    static $cache = [];
    $key = $tableName . '.' . $columnName . '.type';

    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }

    $stmt = $db->prepare("SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $stmt->execute([$tableName, $columnName]);
    $cache[$key] = $stmt->fetchColumn() ?: null;

    return $cache[$key];
}

function table_uses_uuid_primary_key($db, $tableName) {
    $dataType = column_data_type($db, $tableName, 'id');
    return in_array($dataType, ['char', 'varchar'], true);
}

function generate_uuid_v4() {
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function schema_missing_response($method, $entity, $emptyPayload = []) {
    if ($method === 'GET') {
        echo json_encode($emptyPayload);
        return true;
    }

    http_response_code(409);
    echo json_encode([
        'error' => "A estrutura de banco para {$entity} ainda não foi criada.",
        'schemaMissing' => true
    ]);
    return true;
}

function fetch_optional_category_columns($alias = 'c') {
    return "{$alias}.name as category_name, {$alias}.icon as category_icon, {$alias}.color as category_color";
}
?>