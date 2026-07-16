-- =====================================================
-- FinControl Pro - Historico Mensal
-- Execute este script no phpMyAdmin (uma unica vez)
-- NAO apaga nenhuma tabela ou dado existente.
-- =====================================================

CREATE TABLE IF NOT EXISTS monthly_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    year INT NOT NULL,
    month INT NOT NULL,
    total_income DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_expenses DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    balance DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    bank_balance DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    top_expense_category VARCHAR(100) NULL,
    notes TEXT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_month (user_id, year, month),
    CONSTRAINT fk_monthly_history_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_monthly_history_user (user_id),
    INDEX idx_monthly_history_period (year, month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SELECT 'Tabela monthly_history criada com sucesso!' AS status;
