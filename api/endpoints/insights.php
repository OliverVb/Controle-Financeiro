<?php
/**
 * Endpoint: Insights — inteligência sobre os dados existentes (sem schema novo).
 *
 * GET /insights/cashflow?days=60            → fluxo de caixa projetado dia a dia
 * GET /insights/recurring-suggestions       → despesas repetidas que podem virar Conta Fixa
 * GET /insights/suggest-category?q=&type=   → categoria sugerida pela descrição (histórico)
 */

/** Trava um dia de vencimento dentro do mês (28 evita estouro em fevereiro). */
function insights_clamp_day($day) {
    return max(1, min(28, (int) $day));
}

/**
 * Datas futuras das próximas parcelas de uma prestação, a partir de hoje.
 * Retorna no máximo $maxDates datas 'Y-m-d' (uma por mês, no due_day).
 */
function insights_installment_dates($dueDay, $remaining, $todayStr, $maxDates = 12) {
    $dates = [];
    $day = insights_clamp_day($dueDay ?: 1);
    $cursor = new DateTime($todayStr);
    $first = new DateTime($cursor->format('Y-m-') . sprintf('%02d', $day));
    if ($first < $cursor) {
        $first->modify('first day of next month');
        $first = new DateTime($first->format('Y-m-') . sprintf('%02d', $day));
    }
    $n = min((int) $remaining, $maxDates);
    $y = (int) $first->format('Y');
    $m = (int) $first->format('n');
    for ($i = 0; $i < $n; $i++) {
        $dates[] = sprintf('%04d-%02d-%02d', $y, $m, $day);
        $m++;
        if ($m > 12) { $m = 1; $y++; }
    }
    return $dates;
}

/**
 * Acumula uma série diária de saldo a partir de um saldo inicial e um mapa
 * de eventos data => delta. Função pura — coberta por teste automatizado.
 * Retorna ['days' => [...], 'min_balance', 'min_date', 'first_negative_date'].
 */
function insights_accumulate_series($startBalance, $events, $startDate, $numDays, $dailyDrift = 0.0) {
    $days = [];
    $balance = (float) $startBalance;
    $minBalance = $balance;
    $minDate = $startDate;
    $firstNegative = null;

    $cursor = new DateTime($startDate);
    for ($i = 0; $i < $numDays; $i++) {
        $dateStr = $cursor->format('Y-m-d');
        $delta = ($events[$dateStr] ?? 0.0) + ($i > 0 ? $dailyDrift : 0.0);
        $balance = round($balance + $delta, 2);

        $days[] = ['date' => $dateStr, 'balance' => $balance, 'delta' => round($delta, 2)];

        if ($balance < $minBalance) {
            $minBalance = $balance;
            $minDate = $dateStr;
        }
        if ($firstNegative === null && $balance < 0) {
            $firstNegative = $dateStr;
        }
        $cursor->modify('+1 day');
    }

    return [
        'days' => $days,
        'min_balance' => round($minBalance, 2),
        'min_date' => $minDate,
        'first_negative_date' => $firstNegative,
    ];
}

/* ── Fluxo de caixa projetado ─────────────────────────────────── */
function insights_cashflow($db, $userId, $params) {
    $numDays = min(max((int) ($params['days'] ?? 60), 7), 180);
    $today = date('Y-m-d');
    $endDate = (new DateTime($today))->modify('+' . ($numDays - 1) . ' day')->format('Y-m-d');

    // Saldo inicial: contas ativas, sem cartão de crédito (cartão é dívida)
    $startBalance = 0.0;
    if (table_exists($db, 'bank_accounts')) {
        $activeCol = column_exists($db, 'bank_accounts', 'is_active') ? 'is_active'
            : (column_exists($db, 'bank_accounts', 'active') ? 'active' : null);
        $activeFilter = $activeCol ? " AND {$activeCol} = 1" : '';
        $stmt = $db->prepare("SELECT COALESCE(SUM(current_balance), 0) FROM bank_accounts WHERE user_id = ? AND account_type <> 'credit_card'{$activeFilter}");
        $stmt->execute([$userId]);
        $startBalance = (float) $stmt->fetchColumn();
    }

    $events = [];   // 'Y-m-d' => delta acumulado do dia
    $add = function ($date, $delta) use (&$events, $today, $endDate) {
        // Compromissos atrasados entram "hoje" (precisam ser pagos já)
        if ($date < $today) $date = $today;
        if ($date > $endDate) return;
        $events[$date] = ($events[$date] ?? 0.0) + (float) $delta;
    };

    // Contas a pagar pendentes
    if (table_exists($db, 'accounts_payable')) {
        $stmt = $db->prepare("SELECT due_date, amount FROM accounts_payable WHERE user_id = ? AND status = 'pending' AND due_date <= ?");
        $stmt->execute([$userId, $endDate]);
        foreach ($stmt->fetchAll() as $r) $add($r['due_date'], -$r['amount']);
    }

    // Contas a receber pendentes
    if (table_exists($db, 'accounts_receivable')) {
        $stmt = $db->prepare("SELECT due_date, amount FROM accounts_receivable WHERE user_id = ? AND status = 'pending' AND due_date <= ?");
        $stmt->execute([$userId, $endDate]);
        foreach ($stmt->fetchAll() as $r) $add($r['due_date'], +$r['amount']);
    }

    // Contas fixas ativas: uma ocorrência por mês dentro da janela, pulando meses já pagos
    if (table_exists($db, 'fixed_expenses')) {
        $stmt = $db->prepare("SELECT id, amount, due_day FROM fixed_expenses WHERE user_id = ? AND is_active = 1");
        $stmt->execute([$userId]);
        $fixed = $stmt->fetchAll();

        $paidKeys = [];
        if ($fixed && table_exists($db, 'fixed_expense_payments')) {
            $pStmt = $db->prepare("SELECT fixed_expense_id, year, month FROM fixed_expense_payments WHERE user_id = ?");
            $pStmt->execute([$userId]);
            foreach ($pStmt->fetchAll() as $p) {
                $paidKeys[$p['fixed_expense_id'] . '-' . $p['year'] . '-' . $p['month']] = true;
            }
        }

        foreach ($fixed as $fe) {
            $day = insights_clamp_day($fe['due_day']);
            $cursor = new DateTime(date('Y-m-01'));
            for ($m = 0; $m < 7; $m++) {   // 7 meses cobre a janela máxima de 180 dias
                $y = (int) $cursor->format('Y');
                $mo = (int) $cursor->format('n');
                if (empty($paidKeys[$fe['id'] . '-' . $y . '-' . $mo])) {
                    $add(sprintf('%04d-%02d-%02d', $y, $mo, $day), -$fe['amount']);
                }
                $cursor->modify('+1 month');
            }
        }
    }

    // Prestações: parcelas restantes, uma por mês no due_day
    if (table_exists($db, 'installments')) {
        $stmt = $db->prepare("SELECT total_amount, total_installments, paid_installments, due_day FROM installments WHERE user_id = ? AND paid_installments < total_installments");
        $stmt->execute([$userId]);
        foreach ($stmt->fetchAll() as $inst) {
            $total = max(1, (int) $inst['total_installments']);
            $perValue = round($inst['total_amount'] / $total, 2);
            $remaining = $total - (int) $inst['paid_installments'];
            foreach (insights_installment_dates($inst['due_day'], $remaining, $today) as $d) {
                $add($d, -$perValue);
            }
        }
    }

    // Média diária de gastos variáveis (lançamentos manuais dos últimos 90 dias).
    // Só entra quando a coluna source_type existe — senão haveria dupla contagem
    // com as contas fixas/parcelas já projetadas acima.
    $variableDailyAvg = 0.0;
    if (table_exists($db, 'transactions') && column_exists($db, 'transactions', 'source_type')) {
        $stmt = $db->prepare("
            SELECT COALESCE(SUM(amount), 0)
            FROM transactions
            WHERE user_id = ? AND type = 'expense'
              AND (source_type IS NULL OR source_type = '')
              AND date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
        ");
        $stmt->execute([$userId]);
        $variableDailyAvg = round(((float) $stmt->fetchColumn()) / 90, 2);
    }

    $series = insights_accumulate_series($startBalance, $events, $today, $numDays, -$variableDailyAvg);

    echo json_encode([
        'start_balance' => round($startBalance, 2),
        'days' => $series['days'],
        'min_balance' => $series['min_balance'],
        'min_date' => $series['min_date'],
        'first_negative_date' => $series['first_negative_date'],
        'variable_daily_avg' => $variableDailyAvg,
        'window_days' => $numDays,
    ]);
}

/* ── Despesas recorrentes que podem virar Conta Fixa ──────────── */
function insights_recurring($db, $userId) {
    if (!table_exists($db, 'transactions')) {
        echo json_encode([]);
        return;
    }

    // Só lançamentos manuais (evita contar pagamentos gerados pelo próprio sistema)
    $sourceFilter = column_exists($db, 'transactions', 'source_type')
        ? " AND (source_type IS NULL OR source_type = '')"
        : " AND description NOT LIKE 'Pagamento: %' AND description NOT LIKE 'Parcela %' AND description NOT LIKE 'Recebimento: %'";

    $stmt = $db->prepare("
        SELECT
            LOWER(TRIM(description))                      AS dkey,
            MAX(description)                              AS name,
            COUNT(DISTINCT DATE_FORMAT(date, '%Y-%m'))    AS months_count,
            ROUND(AVG(amount), 2)                         AS avg_amount,
            MIN(amount)                                   AS min_amount,
            MAX(amount)                                   AS max_amount,
            ROUND(AVG(DAY(date)))                         AS avg_day,
            MAX(category_id)                              AS category_id
        FROM transactions
        WHERE user_id = ? AND type = 'expense'
          AND date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH){$sourceFilter}
        GROUP BY LOWER(TRIM(description))
        HAVING months_count >= 3 AND max_amount <= min_amount * 1.5
        ORDER BY months_count DESC, avg_amount DESC
        LIMIT 5
    ");
    $stmt->execute([$userId]);
    $candidates = $stmt->fetchAll();

    // Exclui o que já é conta fixa
    $existingNames = [];
    if ($candidates && table_exists($db, 'fixed_expenses')) {
        $fStmt = $db->prepare("SELECT LOWER(TRIM(name)) FROM fixed_expenses WHERE user_id = ? AND is_active = 1");
        $fStmt->execute([$userId]);
        $existingNames = $fStmt->fetchAll(PDO::FETCH_COLUMN);
    }

    $out = [];
    foreach ($candidates as $c) {
        if (in_array($c['dkey'], $existingNames, true)) continue;
        $out[] = [
            'key' => $c['dkey'],
            'name' => $c['name'],
            'months_count' => (int) $c['months_count'],
            'avg_amount' => (float) $c['avg_amount'],
            'suggested_day' => insights_clamp_day($c['avg_day']),
            'category_id' => $c['category_id'],
        ];
    }
    echo json_encode($out);
}

/* ── Categoria sugerida pela descrição (aprende com o histórico) ── */
function insights_suggest_category($db, $userId, $params) {
    $q = trim((string) ($params['q'] ?? ''));
    $type = in_array($params['type'] ?? '', ['income', 'expense'], true) ? $params['type'] : 'expense';

    if (mb_strlen($q) < 3 || !table_exists($db, 'transactions') || !table_exists($db, 'categories')) {
        echo json_encode(null);
        return;
    }

    $qLower = mb_strtolower($q);
    $firstWord = explode(' ', $qLower)[0];

    // Vota na categoria mais usada em lançamentos parecidos; correções do
    // usuário mudam os votos automaticamente nas próximas sugestões.
    $stmt = $db->prepare("
        SELECT t.category_id, c.name, c.color, COUNT(*) AS votes
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        WHERE t.user_id = ? AND t.type = ? AND t.category_id IS NOT NULL
          AND (LOWER(t.description) LIKE ? OR SUBSTRING_INDEX(LOWER(TRIM(t.description)), ' ', 1) = ?)
        GROUP BY t.category_id, c.name, c.color
        ORDER BY votes DESC
        LIMIT 1
    ");
    $stmt->execute([$userId, $type, '%' . $qLower . '%', $firstWord]);
    $best = $stmt->fetch();

    echo json_encode($best ? [
        'category_id' => $best['category_id'],
        'name' => $best['name'],
        'color' => $best['color'],
        'votes' => (int) $best['votes'],
    ] : null);
}

function handleInsights($db, $method, $id, $params) {
    if ($method !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'Método não permitido']);
        return;
    }

    $userId = current_user_id();

    switch ($id) {
        case 'cashflow':
            insights_cashflow($db, $userId, $params);
            break;
        case 'recurring-suggestions':
            insights_recurring($db, $userId);
            break;
        case 'suggest-category':
            insights_suggest_category($db, $userId, $params);
            break;
        default:
            http_response_code(404);
            echo json_encode(['error' => 'Use /insights/cashflow, /insights/recurring-suggestions ou /insights/suggest-category']);
    }
}
?>
