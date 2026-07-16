-- =====================================================
-- DIAGNÓSTICO: tipos das chaves primárias (id) de cada tabela.
-- Rode e envie o resultado. A partir dele geramos a correção de tipos
-- das colunas novas (transaction_id, bank_account_id, source_id) para
-- que casem com UUID (varchar 36) ou INT corretamente.
-- =====================================================

SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME = 'id'
  AND TABLE_NAME IN ('transactions','bank_accounts','accounts_payable',
                     'accounts_receivable','installments','fixed_expenses',
                     'categories','budgets','financial_goals')
ORDER BY TABLE_NAME;
