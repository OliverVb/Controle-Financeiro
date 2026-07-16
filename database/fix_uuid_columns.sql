-- =====================================================
-- CORREÇÃO FINAL — banco com IDs em UUID (varchar 36)
-- Seu banco usa UUID em transactions/bank_accounts/etc, então as colunas
-- de vínculo precisam ser VARCHAR(36), não INT.
-- É SEGURO: essas colunas foram recém-criadas e estão vazias.
-- Rode tudo de uma vez no phpMyAdmin.
-- =====================================================

-- 1) Colunas que faltaram em transactions (origem do lançamento)
ALTER TABLE transactions
    ADD COLUMN source_type VARCHAR(30) NULL,
    ADD COLUMN source_id VARCHAR(36) NULL,
    ADD INDEX idx_transactions_source (source_type, source_id);

-- 2) Ajusta o tipo das colunas já criadas como INT → VARCHAR(36)
ALTER TABLE accounts_payable
    MODIFY COLUMN bank_account_id VARCHAR(36) NULL,
    MODIFY COLUMN transaction_id VARCHAR(36) NULL;

ALTER TABLE accounts_receivable
    MODIFY COLUMN bank_account_id VARCHAR(36) NULL,
    MODIFY COLUMN transaction_id VARCHAR(36) NULL;

ALTER TABLE installments
    MODIFY COLUMN bank_account_id VARCHAR(36) NULL;

ALTER TABLE installment_payments
    MODIFY COLUMN installment_id VARCHAR(36) NOT NULL,
    MODIFY COLUMN transaction_id VARCHAR(36) NULL;

ALTER TABLE fixed_expense_payments
    MODIFY COLUMN fixed_expense_id VARCHAR(36) NOT NULL,
    MODIFY COLUMN transaction_id VARCHAR(36) NULL;

SELECT 'Tipos de coluna corrigidos para UUID com sucesso!' AS status;
