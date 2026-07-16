-- =====================================================
-- FinControl Pro - Script COMPLETO de Recriação do Banco
-- Execute este script no phpMyAdmin
-- ATENÇÃO: Este script APAGA e RECRIA todas as tabelas!
-- =====================================================

-- Desabilita verificações de chave estrangeira temporariamente
SET FOREIGN_KEY_CHECKS = 0;

-- =====================================================
-- REMOVE TABELAS EXISTENTES (ordem segura)
-- =====================================================
DROP TABLE IF EXISTS goal_contributions;
DROP TABLE IF EXISTS installment_payments;
DROP TABLE IF EXISTS fixed_expense_payments;
DROP TABLE IF EXISTS recurring_transactions;
DROP TABLE IF EXISTS saved_reports;
DROP TABLE IF EXISTS alerts;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS accounts_payable;
DROP TABLE IF EXISTS accounts_receivable;
DROP TABLE IF EXISTS budgets;
DROP TABLE IF EXISTS financial_goals;
DROP TABLE IF EXISTS fixed_expenses;
DROP TABLE IF EXISTS installments;
DROP TABLE IF EXISTS bank_accounts;
DROP TABLE IF EXISTS cost_centers;
DROP TABLE IF EXISTS categories;

-- Reabilita verificações de chave estrangeira
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================
-- CRIAÇÃO DAS TABELAS
-- =====================================================

-- Tabela de Categorias
CREATE TABLE categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(10) DEFAULT '📦',
    color VARCHAR(20) DEFAULT '#8b5cf6',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Contas Bancárias
CREATE TABLE bank_accounts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    bank_name VARCHAR(100),
    account_type ENUM('checking', 'savings', 'credit_card', 'investment', 'cash') DEFAULT 'checking',
    initial_balance DECIMAL(12,2) DEFAULT 0.00,
    current_balance DECIMAL(12,2) DEFAULT 0.00,
    credit_limit DECIMAL(12,2) DEFAULT NULL,
    closing_day INT DEFAULT NULL,
    owner ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    color VARCHAR(20) DEFAULT '#8b5cf6',
    is_active TINYINT(1) DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Transações
CREATE TABLE transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    type ENUM('income', 'expense') NOT NULL,
    date DATE NOT NULL,
    category_id INT DEFAULT NULL,
    bank_account_id INT DEFAULT NULL,
    paid_by ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Contas Fixas (Despesas Mensais Recorrentes)
CREATE TABLE fixed_expenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    amount DECIMAL(12,2) NOT NULL,
    due_day INT NOT NULL,
    category_id INT DEFAULT NULL,
    paid_by ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    is_active TINYINT(1) DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Prestações/Parcelamentos
CREATE TABLE installments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    total_amount DECIMAL(12,2) NOT NULL,
    total_installments INT NOT NULL,
    paid_installments INT DEFAULT 0,
    category_id INT DEFAULT NULL,
    paid_by ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    due_day INT DEFAULT 1,
    last_payment_date DATE DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Contas a Pagar
CREATE TABLE accounts_payable (
    id INT AUTO_INCREMENT PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    due_date DATE NOT NULL,
    supplier VARCHAR(100) DEFAULT NULL,
    category_id INT DEFAULT NULL,
    paid_by ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    barcode VARCHAR(100) DEFAULT NULL,
    recurrence ENUM('none', 'weekly', 'monthly', 'yearly') DEFAULT 'none',
    notes TEXT,
    status ENUM('pending', 'paid', 'overdue', 'cancelled') DEFAULT 'pending',
    paid_date DATE DEFAULT NULL,
    paid_amount DECIMAL(12,2) DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Contas a Receber
CREATE TABLE accounts_receivable (
    id INT AUTO_INCREMENT PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    due_date DATE NOT NULL,
    customer VARCHAR(100) DEFAULT NULL,
    owner ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    notes TEXT,
    status ENUM('pending', 'received', 'overdue', 'cancelled') DEFAULT 'pending',
    received_date DATE DEFAULT NULL,
    received_amount DECIMAL(12,2) DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Orçamentos
CREATE TABLE budgets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    year INT NOT NULL,
    month INT NOT NULL,
    owner ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    UNIQUE KEY unique_budget (category_id, year, month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabela de Metas Financeiras
CREATE TABLE financial_goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    target_amount DECIMAL(12,2) NOT NULL,
    current_amount DECIMAL(12,2) DEFAULT 0.00,
    deadline DATE NOT NULL,
    priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
    owner ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    status ENUM('active', 'completed', 'cancelled') DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- DADOS INICIAIS - CATEGORIAS PADRÃO
-- =====================================================

INSERT INTO categories (name, icon, color) VALUES
('Moradia', '🏠', '#8b5cf6'),
('Alimentação', '🍔', '#ec4899'),
('Transporte', '🚗', '#f59e0b'),
('Saúde', '💊', '#10b981'),
('Educação', '📚', '#3b82f6'),
('Lazer', '🎮', '#6366f1'),
('Tecnologia', '📱', '#06b6d4'),
('Salário', '💰', '#22c55e'),
('Freelance', '💼', '#a855f7'),
('Investimentos', '📈', '#14b8a6'),
('Outros', '📦', '#6b7280');

-- =====================================================
-- ÍNDICES PARA PERFORMANCE
-- =====================================================

CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_transactions_type ON transactions(type);
CREATE INDEX idx_transactions_category ON transactions(category_id);
CREATE INDEX idx_fixed_expenses_due_day ON fixed_expenses(due_day);
CREATE INDEX idx_fixed_expenses_active ON fixed_expenses(is_active);
CREATE INDEX idx_installments_paid ON installments(paid_installments, total_installments);
CREATE INDEX idx_accounts_payable_status ON accounts_payable(status);
CREATE INDEX idx_accounts_payable_due_date ON accounts_payable(due_date);
CREATE INDEX idx_accounts_receivable_status ON accounts_receivable(status);
CREATE INDEX idx_budgets_period ON budgets(year, month);
CREATE INDEX idx_goals_status ON financial_goals(status);
CREATE INDEX idx_bank_accounts_active ON bank_accounts(is_active);

-- =====================================================
-- VERIFICAÇÃO FINAL
-- =====================================================
SELECT 'Script executado com sucesso!' AS status;
SELECT TABLE_NAME, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
