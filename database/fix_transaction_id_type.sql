-- =====================================================
-- Correção: transaction_id deve ser VARCHAR(36), não INT
-- =====================================================
-- transactions.id é UUID (varchar 36). As colunas transaction_id que
-- apontam para ele foram criadas como INT na migração antiga, então os
-- UUIDs eram truncados para lixo (0, 1012, 2147483647...) e o estorno
-- ("desmarcar pago") não funcionava.
--
-- Rode UMA VEZ no phpMyAdmin se você executou add_accounting_integration.sql
-- na versão antiga. Depois disso repopule os vínculos (feito via app ou script).
-- =====================================================

ALTER TABLE fixed_expense_payments MODIFY transaction_id VARCHAR(36) NULL;
ALTER TABLE installment_payments   MODIFY transaction_id VARCHAR(36) NULL;
ALTER TABLE accounts_payable        MODIFY transaction_id VARCHAR(36) NULL;
ALTER TABLE accounts_receivable     MODIFY transaction_id VARCHAR(36) NULL;

SELECT 'transaction_id corrigido para VARCHAR(36)!' AS status;
