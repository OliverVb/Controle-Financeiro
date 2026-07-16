-- =====================================================
-- CORREÇÃO: colunas da tabela transactions
-- Rode estes passos no phpMyAdmin, na ordem.
-- O erro "Unknown column 'bank_account_id'" aconteceu porque o AFTER
-- apontava para uma coluna que sua tabela não tem. Aqui vai sem AFTER.
-- =====================================================

-- PASSO 1 — adiciona as colunas de origem do lançamento (o que falhou):
ALTER TABLE transactions
    ADD COLUMN source_type VARCHAR(30) NULL,
    ADD COLUMN source_id INT NULL,
    ADD INDEX idx_transactions_source (source_type, source_id);


-- PASSO 2 — verifique se existe a coluna da conta bancária.
-- Rode SOZINHO este SELECT e veja o resultado:
SHOW COLUMNS FROM transactions LIKE 'bank_account%';


-- PASSO 3 — só rode se o PASSO 2 NÃO retornou nenhuma linha
-- (ou seja, a tabela não tem bank_account_id nem bank_account).
-- Isso é necessário para o saldo automático funcionar.
-- ALTER TABLE transactions ADD COLUMN bank_account_id INT NULL;
