<?php

function handleDiagnostics($db, $method, $id = null) {
    if ($method !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'Metodo nao permitido']);
        return;
    }

    $tables = [
        'categories',
        'transactions',
        'fixed_expenses',
        'installments',
        'bank_accounts',
        'accounts_payable',
        'accounts_receivable',
        'budgets',
        'financial_goals'
    ];

    $tableStatus = [];
    foreach ($tables as $table) {
        $tableStatus[$table] = table_exists($db, $table);
    }

    $transactionColumns = [];
    if (table_exists($db, 'transactions')) {
        $stmt = $db->query("SELECT COLUMN_NAME, DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'transactions' ORDER BY ORDINAL_POSITION");
        $transactionColumns = $stmt->fetchAll();
    }

    echo json_encode([
        'database' => $db->query('SELECT DATABASE()')->fetchColumn(),
        'tables' => $tableStatus,
        'transactions' => [
            'uses_uuid_id' => table_exists($db, 'transactions') ? table_uses_uuid_primary_key($db, 'transactions') : false,
            'category_column' => table_exists($db, 'transactions') ? (column_exists($db, 'transactions', 'category_id') ? 'category_id' : (column_exists($db, 'transactions', 'category') ? 'category' : null)) : null,
            'bank_account_column' => table_exists($db, 'transactions') ? (column_exists($db, 'transactions', 'bank_account_id') ? 'bank_account_id' : (column_exists($db, 'transactions', 'bank_account') ? 'bank_account' : null)) : null,
            'columns' => $transactionColumns
        ]
    ]);
}
?>