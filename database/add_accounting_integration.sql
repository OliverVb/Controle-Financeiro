-- =====================================================
-- Controle de Finanças - Integração Contábil
-- Saldo automático + Recorrência + Cartão de crédito + Orçamento×Realizado
-- Execute este script no phpMyAdmin (UMA ÚNICA VEZ).
-- NÃO apaga nenhuma tabela ou dado existente.
--
-- ATENÇÃO: se já tiver rodado antes e der erro "Duplicate column"/"Duplicate
-- key", a coluna já existe — remova o ALTER correspondente e rode o resto.
-- =====================================================

-- ── Feature 1: Saldo automático integrado ────────────────────────────
-- Liga cada lançamento à sua origem (para auditoria e reversão).
-- (sem AFTER: a posição da coluna não importa e evita erro se a tabela
--  tiver layout diferente)
ALTER TABLE transactions
    ADD COLUMN source_type VARCHAR(30) NULL,
    ADD COLUMN source_id INT NULL,
    ADD INDEX idx_transactions_source (source_type, source_id);

-- Conta a pagar: de qual conta saiu o dinheiro + qual lançamento foi gerado.
-- transaction_id é VARCHAR(36) porque transactions.id é UUID (varchar 36).
ALTER TABLE accounts_payable
    ADD COLUMN bank_account_id INT NULL AFTER category_id,
    ADD COLUMN transaction_id VARCHAR(36) NULL AFTER paid_amount,
    ADD INDEX idx_ap_bank_account (bank_account_id);

-- Conta a receber: em qual conta entrou + qual lançamento foi gerado.
ALTER TABLE accounts_receivable
    ADD COLUMN bank_account_id INT NULL AFTER owner,
    ADD COLUMN transaction_id VARCHAR(36) NULL AFTER received_amount,
    ADD INDEX idx_ar_bank_account (bank_account_id);

-- Prestações: conta padrão de pagamento.
ALTER TABLE installments
    ADD COLUMN bank_account_id INT NULL AFTER category_id,
    ADD INDEX idx_inst_bank_account (bank_account_id);

-- Histórico de pagamento de cada parcela (gera lançamento e permite estorno).
CREATE TABLE IF NOT EXISTS installment_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    installment_id INT NOT NULL,
    installment_number INT NOT NULL,
    transaction_id VARCHAR(36) NULL,
    amount DECIMAL(12,2) NOT NULL,
    paid_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ip_installment (installment_id),
    INDEX idx_ip_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Feature 2: Pagamento mensal de contas fixas ──────────────────────
-- Registra se a conta fixa de cada mês foi paga (e o lançamento gerado).
CREATE TABLE IF NOT EXISTS fixed_expense_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    fixed_expense_id INT NOT NULL,
    year INT NOT NULL,
    month INT NOT NULL,
    transaction_id VARCHAR(36) NULL,
    amount DECIMAL(12,2) NOT NULL,
    paid_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_fe_month (fixed_expense_id, year, month),
    INDEX idx_fep_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Feature 3: Cartão de crédito ─────────────────────────────────────
-- closing_day já existe (dia de fechamento). Adiciona o dia de vencimento.
ALTER TABLE bank_accounts
    ADD COLUMN due_day INT NULL AFTER closing_day;

-- Feature 4 (Orçamento × Realizado e projeção) não precisa de schema novo:
-- é calculado a partir de transactions, budgets, accounts_payable/receivable.

SELECT 'Migração de integração contábil executada com sucesso!' AS status;
