<?php
/**
 * Ledger — núcleo da contabilidade integrada.
 *
 * Centraliza a criação/estorno de lançamentos (transactions) e o ajuste
 * automático do saldo das contas bancárias. Usado por:
 *   - transactions.php   (lançamentos manuais)
 *   - accounts_payable   (pagar conta → despesa)
 *   - accounts_receivable (receber → receita)
 *   - installments       (pagar parcela → despesa)
 *   - fixed_expenses     (pagar conta fixa do mês → despesa)
 *
 * Regra de saldo: receita soma, despesa subtrai do current_balance.
 * Cartão de crédito segue a mesma regra (compras deixam o saldo negativo =
 * valor devido); a fatura é calculada à parte (ver bank_accounts.php).
 */

/** Ajusta o saldo de uma conta bancária por um delta (+ entra, − sai). */
function adjust_account_balance($db, $accountId, $userId, $delta) {
    if ($accountId === null || $accountId === '' ) return;
    if ((float) $delta == 0.0) return;
    if (!table_exists($db, 'bank_accounts')) return;

    $sql    = "UPDATE bank_accounts SET current_balance = current_balance + ? WHERE id = ?";
    $params = [$delta, $accountId];

    if (column_exists($db, 'bank_accounts', 'user_id')) {
        $sql .= " AND user_id = ?";
        $params[] = $userId;
    }
    $db->prepare($sql)->execute($params);
}

/** Valor com sinal: receita positivo, despesa negativo. */
function tx_signed_amount($type, $amount) {
    $a = (float) $amount;
    return $type === 'income' ? $a : -$a;
}

/** Nome real da coluna de conta bancária em transactions (varia por instalação). */
function tx_bank_account_column($db) {
    if (column_exists($db, 'transactions', 'bank_account_id')) return 'bank_account_id';
    if (column_exists($db, 'transactions', 'bank_account'))    return 'bank_account';
    return null;
}

/**
 * Cria um lançamento e ajusta o saldo da conta vinculada.
 * $data: description, amount, type, date, [category_id], [bank_account_id],
 *        [paid_by], [notes], [source_type], [source_id]
 * Retorna o id do lançamento criado (ou null).
 *
 * Compatível com PK em UUID (varchar) ou INT auto-incremento, e com a coluna
 * de conta chamada "bank_account_id" ou "bank_account".
 */
function create_ledger_transaction($db, $userId, $data) {
    if (!table_exists($db, 'transactions')) return null;

    $bankCol     = tx_bank_account_column($db);
    $bankValue   = $data['bank_account_id'] ?? null;

    $fields = ['user_id', 'description', 'amount', 'type', 'date'];
    $values = [
        $userId,
        $data['description'],
        $data['amount'],
        $data['type'],
        $data['date'],
    ];

    // PK em UUID? gera o id manualmente (igual ao transactions.php)
    $createdId = null;
    if (table_uses_uuid_primary_key($db, 'transactions')) {
        $createdId = generate_uuid_v4();
        array_unshift($fields, 'id');
        array_unshift($values, $createdId);
    }

    // Colunas opcionais (a de conta usa o nome real detectado)
    $optional = [
        'category_id' => $data['category_id'] ?? null,
        'paid_by'     => $data['paid_by']     ?? 'ambos',
        'notes'       => $data['notes']       ?? null,
        'source_type' => $data['source_type'] ?? null,
        'source_id'   => $data['source_id']   ?? null,
    ];
    if ($bankCol) {
        $optional[$bankCol] = $bankValue;
    }
    foreach ($optional as $col => $val) {
        if (column_exists($db, 'transactions', $col)) {
            $fields[] = $col;
            $values[] = ($val === '' ? null : $val);
        }
    }

    $hasCreatedAt = column_exists($db, 'transactions', 'created_at');
    $placeholders = array_fill(0, count($fields), '?');
    if ($hasCreatedAt) {
        $fields[] = 'created_at';
        $placeholders[] = 'NOW()';
    }

    $sql = "INSERT INTO transactions (" . implode(', ', $fields) . ") VALUES (" . implode(', ', $placeholders) . ")";
    $db->prepare($sql)->execute($values);
    $txId = $createdId ?: $db->lastInsertId();

    if (!empty($bankValue)) {
        adjust_account_balance($db, $bankValue, $userId,
            tx_signed_amount($data['type'], $data['amount']));
    }

    return $txId;
}

/**
 * Estorna (reverte o saldo) e apaga um lançamento criado pelo ledger.
 * Usado quando uma conta paga é "desfeita" ou excluída.
 */
function reverse_ledger_transaction($db, $userId, $txId) {
    if (!$txId || !table_exists($db, 'transactions')) return;

    $bankCol = tx_bank_account_column($db);
    $cols = $bankCol ? "type, amount, {$bankCol} AS bank_acc" : 'type, amount';
    $stmt = $db->prepare("SELECT {$cols} FROM transactions WHERE id = ? AND user_id = ?");
    $stmt->execute([$txId, $userId]);
    $tx = $stmt->fetch();
    if (!$tx) return;

    if ($bankCol && !empty($tx['bank_acc'])) {
        // delta inverso para anular o efeito original
        adjust_account_balance($db, $tx['bank_acc'], $userId,
            -tx_signed_amount($tx['type'], $tx['amount']));
    }

    $del = $db->prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?");
    $del->execute([$txId, $userId]);
}
?>
