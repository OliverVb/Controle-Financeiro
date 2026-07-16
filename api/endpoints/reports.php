<?php
/**
 * Endpoint: Relatórios
 *
 * GET /api/reports/monthly?year=Y&month=M   → detalhes do mês (pizza por categoria)
 * GET /api/reports/trend?year=Y&month=M&months=6 → tendência dos últimos N meses
 */

function handleReports($db, $method, $id, $params) {
    if ($method !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'Método não permitido']);
        return;
    }

    $userId = current_user_id();

    switch ($id) {
        case 'monthly':
            _rpt_monthly($db, $userId, $params);
            break;
        case 'trend':
            _rpt_trend($db, $userId, $params);
            break;
        default:
            http_response_code(404);
            echo json_encode(['error' => 'Use /reports/monthly ou /reports/trend']);
    }
}

/* ── Relatório do mês ────────────────────────────────────────── */
function _rpt_monthly($db, $userId, $params) {
    $year  = (int) ($params['year']  ?? date('Y'));
    $month = (int) ($params['month'] ?? date('n'));

    $hasTx  = table_exists($db, 'transactions');
    $hasCat = table_exists($db, 'categories');

    $income = $expenses = 0.0;
    $expByCat = $incByCat = $topExpenses = [];

    if ($hasTx) {
        // Resumo geral do mês
        $stmt = $db->prepare("
            SELECT
                COALESCE(SUM(CASE WHEN type='income'  THEN amount ELSE 0 END),0) AS total_income,
                COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS total_expenses
            FROM transactions
            WHERE user_id=? AND YEAR(date)=? AND MONTH(date)=?
        ");
        $stmt->execute([$userId, $year, $month]);
        $row      = $stmt->fetch();
        $income   = (float) $row['total_income'];
        $expenses = (float) $row['total_expenses'];

        if ($hasCat) {
            // Despesas por categoria
            $stmt = $db->prepare("
                SELECT
                    COALESCE(c.name,'Sem categoria') AS name,
                    COALESCE(c.icon,'📦')             AS icon,
                    COALESCE(c.color,'#6366f1')       AS color,
                    SUM(t.amount)                     AS total
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.type='expense' AND YEAR(t.date)=? AND MONTH(t.date)=? AND t.user_id=?
                GROUP BY t.category_id, c.name, c.icon, c.color
                ORDER BY total DESC
                LIMIT 10
            ");
            $stmt->execute([$year, $month, $userId]);
            foreach ($stmt->fetchAll() as $r) {
                $expByCat[] = [
                    'name'  => $r['name'],
                    'icon'  => $r['icon'],
                    'color' => $r['color'],
                    'total' => (float) $r['total'],
                    'pct'   => $expenses > 0
                        ? round((float) $r['total'] / $expenses * 100, 1)
                        : 0,
                ];
            }

            // Receitas por categoria
            $stmt = $db->prepare("
                SELECT
                    COALESCE(c.name,'Sem categoria') AS name,
                    COALESCE(c.icon,'📦')             AS icon,
                    COALESCE(c.color,'#6366f1')       AS color,
                    SUM(t.amount)                     AS total
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.type='income' AND YEAR(t.date)=? AND MONTH(t.date)=? AND t.user_id=?
                GROUP BY t.category_id, c.name, c.icon, c.color
                ORDER BY total DESC
                LIMIT 10
            ");
            $stmt->execute([$year, $month, $userId]);
            foreach ($stmt->fetchAll() as $r) {
                $incByCat[] = [
                    'name'  => $r['name'],
                    'icon'  => $r['icon'],
                    'color' => $r['color'],
                    'total' => (float) $r['total'],
                    'pct'   => $income > 0
                        ? round((float) $r['total'] / $income * 100, 1)
                        : 0,
                ];
            }
        }

        // Top 5 maiores gastos individuais
        $catJoin = $hasCat ? "LEFT JOIN categories c ON t.category_id=c.id" : "";
        $catSel  = $hasCat
            ? "COALESCE(c.name,'Sem categoria') AS category_name, COALESCE(c.color,'#6366f1') AS category_color,"
            : "'Sem categoria' AS category_name, '#6366f1' AS category_color,";
        $stmt = $db->prepare("
            SELECT t.description, t.amount, t.date, {$catSel} t.type
            FROM transactions t {$catJoin}
            WHERE t.type='expense' AND YEAR(t.date)=? AND MONTH(t.date)=? AND t.user_id=?
            ORDER BY t.amount DESC
            LIMIT 5
        ");
        $stmt->execute([$year, $month, $userId]);
        $topExpenses = $stmt->fetchAll();
    }

    echo json_encode([
        'year'    => $year,
        'month'   => $month,
        'summary' => [
            'income'   => $income,
            'expenses' => $expenses,
            'balance'  => round($income - $expenses, 2),
            'savings_rate' => $income > 0 ? round(($income - $expenses) / $income * 100, 1) : 0,
        ],
        'expensesByCategory' => $expByCat,
        'incomeByCategory'   => $incByCat,
        'topExpenses'        => $topExpenses,
        'budgetVsActual'     => _rpt_budget_vs_actual($db, $userId, $year, $month),
        'projection'         => _rpt_projection($db, $userId, $year, $month),
    ]);
}

/* ── Orçamento × Realizado ───────────────────────────────────── */
function _rpt_budget_vs_actual($db, $userId, $year, $month) {
    if (!table_exists($db, 'budgets') || !table_exists($db, 'transactions')) return [];

    $hasCat = table_exists($db, 'categories');
    $catSel  = $hasCat ? "COALESCE(c.name,'Sem categoria') AS name, COALESCE(c.icon,'📦') AS icon, COALESCE(c.color,'#6366f1') AS color"
                       : "'Categoria' AS name, '📦' AS icon, '#6366f1' AS color";
    $catJoin = $hasCat ? "LEFT JOIN categories c ON b.category_id = c.id" : "";

    $stmt = $db->prepare("
        SELECT b.category_id, b.amount AS budget, {$catSel}
        FROM budgets b {$catJoin}
        WHERE b.user_id = ? AND b.year = ? AND b.month = ?
        ORDER BY b.amount DESC
    ");
    $stmt->execute([$userId, $year, $month]);
    $rows = $stmt->fetchAll();

    $out = [];
    foreach ($rows as $r) {
        $act = $db->prepare("
            SELECT COALESCE(SUM(amount),0)
            FROM transactions
            WHERE user_id = ? AND type = 'expense' AND category_id = ?
              AND YEAR(date) = ? AND MONTH(date) = ?
        ");
        $act->execute([$userId, $r['category_id'], $year, $month]);
        $spent  = (float) $act->fetchColumn();
        $budget = (float) $r['budget'];
        $out[] = [
            'name'   => $r['name'],
            'icon'   => $r['icon'],
            'color'  => $r['color'],
            'budget' => $budget,
            'spent'  => round($spent, 2),
            'pct'    => $budget > 0 ? round($spent / $budget * 100, 1) : 0,
            'over'   => $spent > $budget,
        ];
    }
    return $out;
}

/* ── Projeção de saldo do mês ────────────────────────────────── */
function _rpt_projection($db, $userId, $year, $month) {
    $currentBalance = 0.0;
    if (table_exists($db, 'bank_accounts')) {
        $stmt = $db->prepare("SELECT COALESCE(SUM(current_balance),0) FROM bank_accounts WHERE user_id = ? AND account_type <> 'credit_card' AND is_active = 1");
        $stmt->execute([$userId]);
        $currentBalance = (float) $stmt->fetchColumn();
    }

    $toReceive = 0.0;
    if (table_exists($db, 'accounts_receivable')) {
        $stmt = $db->prepare("SELECT COALESCE(SUM(amount),0) FROM accounts_receivable WHERE user_id = ? AND status = 'pending'");
        $stmt->execute([$userId]);
        $toReceive = (float) $stmt->fetchColumn();
    }

    $toPay = 0.0;
    if (table_exists($db, 'accounts_payable')) {
        $stmt = $db->prepare("SELECT COALESCE(SUM(amount),0) FROM accounts_payable WHERE user_id = ? AND status = 'pending'");
        $stmt->execute([$userId]);
        $toPay = (float) $stmt->fetchColumn();
    }

    return [
        'current_balance' => round($currentBalance, 2),
        'to_receive'      => round($toReceive, 2),
        'to_pay'          => round($toPay, 2),
        'projected'       => round($currentBalance + $toReceive - $toPay, 2),
    ];
}

/* ── Tendência N meses ───────────────────────────────────────── */
function _rpt_trend($db, $userId, $params) {
    $total    = min(max((int) ($params['months'] ?? 6), 1), 12);
    $endYear  = (int) ($params['year']  ?? date('Y'));
    $endMonth = (int) ($params['month'] ?? date('n'));

    $result = [];
    $y = $endYear;
    $m = $endMonth;

    for ($i = 0; $i < $total; $i++) {
        $income = $expenses = 0.0;

        if (table_exists($db, 'transactions')) {
            $stmt = $db->prepare("
                SELECT
                    COALESCE(SUM(CASE WHEN type='income'  THEN amount ELSE 0 END),0) AS income,
                    COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS expenses
                FROM transactions
                WHERE user_id=? AND YEAR(date)=? AND MONTH(date)=?
            ");
            $stmt->execute([$userId, $y, $m]);
            $row      = $stmt->fetch();
            $income   = (float) $row['income'];
            $expenses = (float) $row['expenses'];
        }

        array_unshift($result, [
            'year'     => $y,
            'month'    => $m,
            'income'   => $income,
            'expenses' => $expenses,
            'balance'  => round($income - $expenses, 2),
        ]);

        $m--;
        if ($m < 1) { $m = 12; $y--; }
    }

    echo json_encode($result);
}
?>
