-- =====================================================
-- Adiciona "Simone" e "Milena" como responsáveis (paid_by / owner)
-- A coluna é um ENUM, então precisa ser ampliada para aceitar os novos valores.
-- Rode tudo de uma vez no phpMyAdmin. NÃO apaga dados.
-- =====================================================

ALTER TABLE transactions
    MODIFY COLUMN paid_by ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE fixed_expenses
    MODIFY COLUMN paid_by ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE installments
    MODIFY COLUMN paid_by ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE accounts_payable
    MODIFY COLUMN paid_by ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE bank_accounts
    MODIFY COLUMN owner ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE accounts_receivable
    MODIFY COLUMN owner ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE budgets
    MODIFY COLUMN owner ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

ALTER TABLE financial_goals
    MODIFY COLUMN owner ENUM('fabricio','raquel','ambos','simone','milena') DEFAULT 'ambos';

SELECT 'Responsáveis Simone e Milena adicionados com sucesso!' AS status;
