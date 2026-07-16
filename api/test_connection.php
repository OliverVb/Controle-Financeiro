<?php
/**
 * Teste de Conexão com o Banco de Dados (diagnóstico)
 *
 * Usa as credenciais centralizadas (config.local.php / variáveis de ambiente)
 * e exige login — NÃO expõe host, usuário ou senha publicamente.
 */

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/schema.php';
require_once __DIR__ . '/config/auth.php';

start_app_session();
require_auth();

$result = ['status' => 'testing', 'tests' => []];

try {
    $pdo = getDB();
    $result['tests']['pdo_connection'] = 'OK - Conectado com sucesso!';
    $result['status'] = 'success';

    $stmt = $pdo->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);
    $result['tests']['tables_count'] = count($tables);

    $counts = [];
    foreach (['transactions', 'categories', 'bank_accounts', 'fixed_expenses'] as $table) {
        if (in_array($table, $tables, true)) {
            $countStmt = $pdo->query("SELECT COUNT(*) as total FROM {$table}");
            $counts[$table] = (int) $countStmt->fetch()['total'];
        }
    }
    $result['tests']['record_counts'] = $counts;

} catch (Exception $e) {
    $result['status'] = 'error';
    $result['tests']['pdo_connection'] = 'FALHOU';
    $result['error_message'] = $e->getMessage();
}

echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
