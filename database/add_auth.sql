-- =====================================================
-- FinControl Pro - Adiciona Autenticacao e Isolamento por Usuario
-- Execute este script no phpMyAdmin
-- NAO apaga nenhuma tabela ou dado existente.
-- =====================================================

-- Tabela de Usuarios
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Adiciona coluna user_id (dono dos dados) em cada tabela de dados.
-- Fica NULL por enquanto: o primeiro cadastro feito no sistema herda
-- automaticamente todas as linhas com user_id NULL (ver api/endpoints/auth.php).
--
-- ATENCAO: rode este script apenas UMA VEZ. Se alguma tabela ja tiver a
-- coluna user_id (por ter executado este script antes), remova o bloco
-- ALTER TABLE correspondente antes de rodar novamente, ou voce vai receber
-- um erro "Duplicate column name" / "Duplicate key name".

ALTER TABLE categories
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_categories_user (user_id);

ALTER TABLE bank_accounts
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_bank_accounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_bank_accounts_user (user_id);

ALTER TABLE transactions
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_transactions_user (user_id);

ALTER TABLE fixed_expenses
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_fixed_expenses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_fixed_expenses_user (user_id);

ALTER TABLE installments
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_installments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_installments_user (user_id);

ALTER TABLE accounts_payable
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_accounts_payable_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_accounts_payable_user (user_id);

ALTER TABLE accounts_receivable
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_accounts_receivable_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_accounts_receivable_user (user_id);

ALTER TABLE budgets
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_budgets_user (user_id);

ALTER TABLE financial_goals
    ADD COLUMN user_id INT NULL AFTER id,
    ADD CONSTRAINT fk_financial_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    ADD INDEX idx_financial_goals_user (user_id);

-- =====================================================
-- IMPORTANTE: depois de rodar este script, cadastre-se no sistema
-- pela tela de login. O PRIMEIRO cadastro feito herda automaticamente
-- todos os dados antigos (que ainda estao com user_id NULL).
-- Cadastre primeiro "Fabricio & Raquel", depois Simone e Milena.
-- =====================================================

SELECT 'Migracao de autenticacao executada com sucesso!' AS status;
