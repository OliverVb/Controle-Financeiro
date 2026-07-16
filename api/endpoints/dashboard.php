<?php
/**
 * Endpoint: Dashboard
 */

function handleDashboard($db, $method, $params = []) {
    if ($method !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'Método não permitido']);
        return;
    }
    
    $month = (int) ($params['month'] ?? date('m'));
    $year  = (int) ($params['year']  ?? date('Y'));
    $currentDay = (int) date('d');
    $now = new DateTime();
    $isCurrentMonth = ($year == (int)$now->format('Y') && $month == (int)$now->format('n'));
    $isPastMonth    = ($year <  (int)$now->format('Y')) ||
                      ($year == (int)$now->format('Y') && $month < (int)$now->format('n'));
    $userId = current_user_id();
    $hasTransactions = table_exists($db, 'transactions');
    $hasBankAccounts = table_exists($db, 'bank_accounts');
    $hasFixedExpenses = table_exists($db, 'fixed_expenses');
    $hasInstallments = table_exists($db, 'installments');
    $hasGoals = table_exists($db, 'financial_goals');
    $hasCategories = table_exists($db, 'categories');
    $hasAccountsPayable    = table_exists($db, 'accounts_payable');
    $hasAccountsReceivable = table_exists($db, 'accounts_receivable');
    
    // Resumo mensal
    $summary = [
        'total_income' => 0,
        'total_expenses' => 0,
    ];
    if ($hasTransactions) {
        $summaryStmt = $db->prepare("SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income, COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expenses FROM transactions WHERE MONTH(date) = ? AND YEAR(date) = ? AND user_id = ?");
        $summaryStmt->execute([$month, $year, $userId]);
        $summary = $summaryStmt->fetch();
    }
    $summary['balance'] = $summary['total_income'] - $summary['total_expenses'];

    // Saldo total das contas (exclui cartões de crédito, que são dívida)
    $totalBalance = 0;
    if ($hasBankAccounts) {
        $balanceStmt = $db->prepare("SELECT COALESCE(SUM(current_balance), 0) as total FROM bank_accounts WHERE is_active = 1 AND account_type <> 'credit_card' AND user_id = ?");
        $balanceStmt->execute([$userId]);
        $totalBalance = $balanceStmt->fetch()['total'];
    }

    // Contas bancárias
    $bankAccounts = [];
    if ($hasBankAccounts) {
        $accountsStmt = $db->prepare("SELECT * FROM bank_accounts WHERE is_active = 1 AND user_id = ? ORDER BY name");
        $accountsStmt->execute([$userId]);
        $bankAccounts = $accountsStmt->fetchAll();
    }

    // Contas fixas com status (ciente do mês: considera pagamentos do mês selecionado)
    $fixedExpenses = [];
    $hasFixedPayments = table_exists($db, 'fixed_expense_payments');
    if ($hasFixedExpenses) {
        $select = 'SELECT fe.*';
        $join = '';
        if ($hasCategories) {
            $select .= ', c.name as category_name, c.icon as category_icon';
            $join = ' LEFT JOIN categories c ON fe.category_id = c.id';
        }
        if ($hasFixedPayments) {
            $select .= ', fp.id AS payment_id, fp.paid_date AS paid_date, fp.amount AS paid_amount, fp.transaction_id AS transaction_id';
            $join  .= ' LEFT JOIN fixed_expense_payments fp ON fp.fixed_expense_id = fe.id AND fp.year = ' . $year . ' AND fp.month = ' . $month . ' AND fp.user_id = ' . (int)$userId;
        }
        $fixedStmt = $db->prepare("{$select} FROM fixed_expenses fe{$join} WHERE fe.is_active = 1 AND fe.user_id = ? ORDER BY CASE WHEN fe.due_day < DAY(CURDATE()) THEN 0 ELSE 1 END ASC, fe.due_day ASC");
        $fixedStmt->execute([$userId]);
        $fixedExpenses = $fixedStmt->fetchAll();
    }

    $totalFixedExpenses = 0;   // total previsto do mês (todas as contas ativas)
    $fixedPaidTotal     = 0;   // já pago no mês
    foreach ($fixedExpenses as &$expense) {
        $amount = (float) $expense['amount'];
        $totalFixedExpenses += $amount;
        $dueDay = (int) $expense['due_day'];
        $isPaid = $hasFixedPayments && !empty($expense['payment_id']);
        $expense['is_paid'] = $isPaid;

        if ($isPaid) {
            $fixedPaidTotal += (float) ($expense['paid_amount'] ?? $amount);
            $expense['status'] = 'paid';
            $expense['status_label'] = 'Paga';
        } elseif ($isPastMonth) {
            $expense['status'] = 'overdue';
            $expense['status_label'] = 'Vencida';
        } elseif (!$isCurrentMonth) {
            $expense['status'] = 'upcoming';
            $expense['status_label'] = 'A vencer';
        } elseif ($dueDay < $currentDay) {
            $expense['status'] = 'overdue';
            $expense['status_label'] = 'Vencida';
        } elseif ($dueDay <= $currentDay + 5) {
            $expense['status'] = 'due_soon';
            $expense['status_label'] = 'Em breve';
        } else {
            $expense['status'] = 'upcoming';
            $expense['status_label'] = 'A vencer';
        }
    }
    unset($expense);
    $fixedPendingTotal = max(0, $totalFixedExpenses - $fixedPaidTotal);
    
    // Prestações ativas
    $installments = [];
    if ($hasInstallments) {
        $select = 'SELECT i.*';
        $join = '';
        if ($hasCategories) {
            $select .= ', c.name as category_name, c.icon as category_icon';
            $join = ' LEFT JOIN categories c ON i.category_id = c.id';
        }
        $installmentsStmt = $db->prepare("{$select} FROM installments i{$join} WHERE i.paid_installments < i.total_installments AND i.user_id = ?");
        $installmentsStmt->execute([$userId]);
        $installments = $installmentsStmt->fetchAll();
    }
    
    $totalInstallments = 0;
    foreach ($installments as &$inst) {
        $total = max(1, (int) $inst['total_installments']);
        $inst['installment_value'] = round($inst['total_amount'] / $total, 2);
        $inst['progress'] = round(($inst['paid_installments'] / $total) * 100, 1);
        $totalInstallments += $inst['installment_value'];
    }
    unset($inst);
    
    // Metas ativas
    $goals = [];
    if ($hasGoals) {
        $goalsStmt = $db->prepare("SELECT * FROM financial_goals WHERE status = 'active' AND user_id = ? ORDER BY deadline ASC LIMIT 5");
        $goalsStmt->execute([$userId]);
        $goals = $goalsStmt->fetchAll();
    }
    
    foreach ($goals as &$goal) {
        $goal['progress'] = $goal['target_amount'] > 0 
            ? round(($goal['current_amount'] / $goal['target_amount']) * 100, 1) 
            : 0;
    }
    
    // Transações recentes
    $recentTransactions = [];
    if ($hasTransactions) {
        $select = 'SELECT t.*';
        $join = '';
        if ($hasCategories) {
            $select .= ', c.name as category_name, c.icon as category_icon';
            $join = ' LEFT JOIN categories c ON t.category_id = c.id';
        }
        $recentStmt = $db->prepare("{$select} FROM transactions t{$join} WHERE t.user_id = ? ORDER BY t.date DESC, t.id DESC LIMIT 10");
        $recentStmt->execute([$userId]);
        $recentTransactions = $recentStmt->fetchAll();
    }

    // Contas a pagar vencidas
    $overdue = ['count' => 0, 'total' => 0];
    if ($hasAccountsPayable) {
        $overdueStmt = $db->prepare("SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM accounts_payable WHERE status = 'pending' AND due_date < CURDATE() AND user_id = ?");
        $overdueStmt->execute([$userId]);
        $overdue = $overdueStmt->fetch();
    }

    // Contas a receber pendentes
    $pendingReceivable = ['count' => 0, 'total' => 0];
    if ($hasAccountsReceivable) {
        $recStmt = $db->prepare("SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM accounts_receivable WHERE status = 'pending' AND user_id = ?");
        $recStmt->execute([$userId]);
        $pendingReceivable = $recStmt->fetch();
    }

    // Visão consolidada do mês: previsto (compromissos) × realizado (lançamentos)
    $expectedExpenses = $totalFixedExpenses + $totalInstallments;
    $monthOverview = [
        'realized_income'    => (float) $summary['total_income'],
        'realized_expenses'  => (float) $summary['total_expenses'],
        'fixed_total'        => round($totalFixedExpenses, 2),
        'fixed_paid'         => round($fixedPaidTotal, 2),
        'fixed_pending'      => round($fixedPendingTotal, 2),
        'installments_total' => round($totalInstallments, 2),
        'expected_expenses'  => round($expectedExpenses, 2),
        'overdue_payable'    => (float) $overdue['total'],
        'pending_receivable' => (float) $pendingReceivable['total'],
    ];

    echo json_encode([
        'summary' => $summary,
        'totalBalance' => $totalBalance,
        'bankAccounts' => $bankAccounts,
        'fixedExpenses' => $fixedExpenses,
        'totalFixedExpenses' => $totalFixedExpenses,
        'monthOverview' => $monthOverview,
        'installments' => $installments,
        'totalInstallments' => $totalInstallments,
        'goals' => $goals,
        'recentTransactions' => $recentTransactions,
        'alerts' => [
            'overdueCount'           => $overdue['count'],
            'overdueTotal'           => $overdue['total'],
            'pendingReceivableCount' => $pendingReceivable['count'],
            'pendingReceivableTotal' => $pendingReceivable['total'],
        ],
        'month' => $month,
        'year' => $year
    ]);
}
?>
