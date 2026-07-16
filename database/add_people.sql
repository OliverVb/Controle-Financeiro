-- =====================================================
-- Pessoas (responsáveis) editáveis pela interface
-- Cria a tabela people e libera as colunas paid_by/owner para aceitar
-- qualquer pessoa (ENUM → VARCHAR). NÃO apaga dados.
-- Rode tudo de uma vez no phpMyAdmin.
-- =====================================================

-- 1) Tabela de pessoas (uma lista por usuário)
CREATE TABLE IF NOT EXISTS people (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    slug VARCHAR(50) NOT NULL,
    name VARCHAR(50) NOT NULL,
    icon VARCHAR(16) DEFAULT '👤',
    color VARCHAR(20) DEFAULT '#6366f1',
    is_active TINYINT(1) DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_slug (user_id, slug),
    INDEX idx_people_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Libera as colunas de responsável (ENUM → VARCHAR) para aceitar
--    qualquer pessoa cadastrada. Os valores antigos (fabricio, raquel...)
--    continuam funcionando porque viram texto igual.
ALTER TABLE transactions        MODIFY COLUMN paid_by VARCHAR(50) DEFAULT NULL;
ALTER TABLE fixed_expenses      MODIFY COLUMN paid_by VARCHAR(50) DEFAULT NULL;
ALTER TABLE installments        MODIFY COLUMN paid_by VARCHAR(50) DEFAULT NULL;
ALTER TABLE accounts_payable    MODIFY COLUMN paid_by VARCHAR(50) DEFAULT NULL;
ALTER TABLE bank_accounts       MODIFY COLUMN owner   VARCHAR(50) DEFAULT NULL;
ALTER TABLE accounts_receivable MODIFY COLUMN owner   VARCHAR(50) DEFAULT NULL;
ALTER TABLE budgets             MODIFY COLUMN owner   VARCHAR(50) DEFAULT NULL;
ALTER TABLE financial_goals     MODIFY COLUMN owner   VARCHAR(50) DEFAULT NULL;

SELECT 'Tabela people criada e colunas liberadas com sucesso!' AS status;
