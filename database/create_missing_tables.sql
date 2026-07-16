-- FinControl Pro - Criacao segura de tabelas faltantes
-- Este script NAO apaga tabelas existentes.

CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(10) DEFAULT '📦',
    color VARCHAR(20) DEFAULT '#2563eb',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fixed_expenses (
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

CREATE TABLE IF NOT EXISTS installments (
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

CREATE TABLE IF NOT EXISTS accounts_payable (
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

CREATE TABLE IF NOT EXISTS budgets (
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

INSERT INTO categories (name, icon, color)
SELECT * FROM (
    SELECT 'Moradia', '🏠', '#2563eb' UNION ALL
    SELECT 'Alimentacao', '🍔', '#ec4899' UNION ALL
    SELECT 'Transporte', '🚗', '#f59e0b' UNION ALL
    SELECT 'Saude', '💊', '#10b981' UNION ALL
    SELECT 'Outros', '📦', '#64748b'
) AS seed(name, icon, color)
WHERE NOT EXISTS (SELECT 1 FROM categories c WHERE c.name = seed.name);

