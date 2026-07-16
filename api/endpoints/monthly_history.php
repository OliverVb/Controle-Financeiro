<?php
/**
 * Endpoint: Histórico Mensal
 * GET    /monthly-history            → lista todos os snapshots do usuário
 * GET    /monthly-history/:year/:month → snapshot específico
 * POST   /monthly-history/snapshot   → cria/atualiza snapshot (body: year, month)
 * POST   /monthly-history/:id/notes  → atualiza notas de um snapshot
 * DELETE /monthly-history/:id        → remove um snapshot
 */

/**
 * Núcleo puro da reconstrução: desfaz o efeito de uma lista de lançamentos
 * posteriores ao corte, partindo do saldo atual da conta. Extraído à parte
 * para ser testável sem banco de dados (ver tests/run_tests.php).
 * $laterTransactions: lista de ['type' => 'income'|'expense', 'amount' => float]
 */
function undo_later_transactions($currentBalance, array $laterTransactions) {
    $balance = (float) $currentBalance;
    foreach ($laterTransactions as $tx) {
        $balance -= tx_signed_amount($tx['type'], $tx['amount']);
    }
    return round($balance, 2);
}

/**
 * Reconstrói o saldo bancário como ele estava no FIM daquele mês, em vez de
 * usar o saldo atual (que muda todo dia). Parte do saldo atual de cada conta
 * e desfaz o efeito de todo lançamento que aconteceu DEPOIS do fim do mês.
 *
 * Limitação conhecida: só considera lançamentos (transactions). Se o saldo
 * de uma conta foi editado manualmente (sem passar por um lançamento), essa
 * edição não entra na reconstrução — é a mesma limitação de qualquer sistema
 * sem um livro-razão completo de auditoria de saldo.
 */
function historical_bank_balance($db, $userId, $year, $month) {
    if (!table_exists($db, 'bank_accounts')) return 0.0;

    $activeCol = column_exists($db, 'bank_accounts', 'is_active')
        ? 'is_active'
        : (column_exists($db, 'bank_accounts', 'active') ? 'active' : null);
    $hasUserCol   = column_exists($db, 'bank_accounts', 'user_id');
    $hasCreatedAt = column_exists($db, 'bank_accounts', 'created_at');
    $hasType      = column_exists($db, 'bank_accounts', 'account_type');

    // Fim do mês do snapshot — nunca no futuro (mês corrente ainda em andamento usa hoje)
    $endOfMonth = (new DateTime(sprintf('%04d-%02d-01', $year, $month)))->modify('last day of this month')->format('Y-m-d');
    $today = date('Y-m-d');
    if ($endOfMonth > $today) $endOfMonth = $today;

    $cols = 'id, current_balance' . ($hasCreatedAt ? ', created_at' : '') . ($hasType ? ', account_type' : '');
    $sql = "SELECT {$cols} FROM bank_accounts WHERE 1=1";
    $params = [];
    if ($hasUserCol) { $sql .= ' AND user_id = ?'; $params[] = $userId; }
    if ($activeCol)  { $sql .= " AND {$activeCol} = 1"; }
    if ($hasType)    { $sql .= " AND account_type <> 'credit_card'"; } // cartão é dívida, não saldo (mesma regra do dashboard)

    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $accounts = $stmt->fetchAll();
    if (!$accounts) return 0.0;

    $bankCol = tx_bank_account_column($db);
    $hasTx   = $bankCol && table_exists($db, 'transactions');
    $total = 0.0;

    foreach ($accounts as $acc) {
        // Conta criada depois do fim daquele mês: ainda não existia, não entra na soma
        if ($hasCreatedAt && !empty($acc['created_at']) && substr($acc['created_at'], 0, 10) > $endOfMonth) {
            continue;
        }

        $balance = (float) $acc['current_balance'];

        if ($hasTx) {
            $txStmt = $db->prepare("SELECT type, amount FROM transactions WHERE {$bankCol} = ? AND date > ?");
            $txStmt->execute([$acc['id'], $endOfMonth]);
            $balance = undo_later_transactions($balance, $txStmt->fetchAll());
        }

        $total += $balance;
    }

    return round($total, 2);
}

function build_monthly_snapshot($db, $userId, $year, $month) {
    $income = 0.0;
    $expenses = 0.0;
    $bankBalance = 0.0;
    $topCategory = null;

    // Receitas e despesas do mês
    if (table_exists($db, 'transactions')) {
        $hasUserCol = column_exists($db, 'transactions', 'user_id');
        if ($hasUserCol) {
            $stmt = $db->prepare("
                SELECT
                    COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
                    COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses
                FROM transactions
                WHERE user_id = ? AND YEAR(date) = ? AND MONTH(date) = ?
            ");
            $stmt->execute([$userId, $year, $month]);
        } else {
            $stmt = $db->prepare("
                SELECT
                    COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
                    COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses
                FROM transactions
                WHERE YEAR(date) = ? AND MONTH(date) = ?
            ");
            $stmt->execute([$year, $month]);
        }
        $row = $stmt->fetch();
        $income   = (float) ($row['total_income']   ?? 0);
        $expenses = (float) ($row['total_expenses'] ?? 0);
    }

    // Saldo bancário reconstruído para o FIM daquele mês (não o saldo de hoje)
    $bankBalance = historical_bank_balance($db, $userId, $year, $month);

    // Categoria com maior gasto no mês
    if (table_exists($db, 'transactions') && table_exists($db, 'categories')) {
        $hasUserCol = column_exists($db, 'transactions', 'user_id');
        if ($hasUserCol) {
            $stmt = $db->prepare("
                SELECT c.name, SUM(t.amount) AS total
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.user_id = ? AND t.type = 'expense'
                  AND YEAR(t.date) = ? AND MONTH(t.date) = ?
                GROUP BY t.category_id
                ORDER BY total DESC
                LIMIT 1
            ");
            $stmt->execute([$userId, $year, $month]);
        } else {
            $stmt = $db->prepare("
                SELECT c.name, SUM(t.amount) AS total
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.type = 'expense'
                  AND YEAR(t.date) = ? AND MONTH(t.date) = ?
                GROUP BY t.category_id
                ORDER BY total DESC
                LIMIT 1
            ");
            $stmt->execute([$year, $month]);
        }
        $catRow = $stmt->fetch();
        $topCategory = $catRow ? $catRow['name'] : null;
    }

    return [
        'year'                 => (int) $year,
        'month'                => (int) $month,
        'total_income'         => $income,
        'total_expenses'       => $expenses,
        'balance'              => round($income - $expenses, 2),
        'bank_balance'         => $bankBalance,
        'top_expense_category' => $topCategory,
    ];
}

function handleMonthlyHistory($db, $method, $id, $action, $input) {
    $userId = current_user_id();

    if (!table_exists($db, 'monthly_history')) {
        return schema_missing_response($method, 'histórico mensal', []);
    }

    switch ($method) {
        // ── GET ──────────────────────────────────────────────────────────────
        case 'GET':
            if ($id === 'available-months') {
                // GET /monthly-history/available-months → meses com transações lançadas
                $months = [];
                if (table_exists($db, 'transactions')) {
                    $stmt = $db->prepare("
                        SELECT DISTINCT YEAR(date) AS year, MONTH(date) AS month
                        FROM transactions
                        WHERE user_id = ?
                        ORDER BY year DESC, month DESC
                    ");
                    $stmt->execute([$userId]);
                    $months = $stmt->fetchAll();
                }
                echo json_encode($months);
            } elseif ($id && $action) {
                // GET /monthly-history/:year/:month
                $year  = (int) $id;
                $month = (int) $action;
                $stmt  = $db->prepare("SELECT * FROM monthly_history WHERE user_id = ? AND year = ? AND month = ?");
                $stmt->execute([$userId, $year, $month]);
                $row = $stmt->fetch();
                if ($row) {
                    echo json_encode($row);
                } else {
                    http_response_code(404);
                    echo json_encode(['error' => 'Histórico não encontrado']);
                }
            } else {
                // GET /monthly-history  → todos, mais recente primeiro
                $stmt = $db->prepare("SELECT * FROM monthly_history WHERE user_id = ? ORDER BY year DESC, month DESC");
                $stmt->execute([$userId]);
                echo json_encode($stmt->fetchAll());
            }
            break;

        // ── POST ─────────────────────────────────────────────────────────────
        case 'POST':
            if ($id === 'snapshot') {
                // POST /monthly-history/snapshot  → cria ou atualiza snapshot
                $year  = (int) ($input['year']  ?? date('Y'));
                $month = (int) ($input['month'] ?? date('n'));

                if ($year < 2000 || $year > 2100 || $month < 1 || $month > 12) {
                    http_response_code(400);
                    echo json_encode(['error' => 'Ano ou mês inválido']);
                    return;
                }

                $snap = build_monthly_snapshot($db, $userId, $year, $month);

                $stmt = $db->prepare("
                    INSERT INTO monthly_history
                        (user_id, year, month, total_income, total_expenses, balance, bank_balance, top_expense_category)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        total_income         = VALUES(total_income),
                        total_expenses       = VALUES(total_expenses),
                        balance              = VALUES(balance),
                        bank_balance         = VALUES(bank_balance),
                        top_expense_category = VALUES(top_expense_category),
                        updated_at           = CURRENT_TIMESTAMP
                ");
                $stmt->execute([
                    $userId,
                    $snap['year'], $snap['month'],
                    $snap['total_income'], $snap['total_expenses'],
                    $snap['balance'], $snap['bank_balance'],
                    $snap['top_expense_category'],
                ]);

                // Busca o registro salvo para retornar com id + timestamps
                $fetchStmt = $db->prepare("SELECT * FROM monthly_history WHERE user_id = ? AND year = ? AND month = ?");
                $fetchStmt->execute([$userId, $snap['year'], $snap['month']]);
                $saved = $fetchStmt->fetch();

                http_response_code(201);
                echo json_encode($saved ?: $snap);

            } elseif ($action === 'notes' && $id) {
                // POST /monthly-history/:id/notes  → atualiza notas
                $notes = trim($input['notes'] ?? '');
                $stmt  = $db->prepare("UPDATE monthly_history SET notes = ? WHERE id = ? AND user_id = ?");
                $stmt->execute([$notes === '' ? null : $notes, $id, $userId]);
                echo json_encode(['message' => 'Notas atualizadas']);

            } else {
                http_response_code(404);
                echo json_encode(['error' => 'Ação não encontrada']);
            }
            break;

        // ── DELETE ────────────────────────────────────────────────────────────
        case 'DELETE':
            if ($id) {
                $stmt = $db->prepare("DELETE FROM monthly_history WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                echo json_encode(['message' => 'Histórico removido']);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'ID não fornecido']);
            }
            break;

        default:
            http_response_code(405);
            echo json_encode(['error' => 'Método não permitido']);
    }
}
?>
