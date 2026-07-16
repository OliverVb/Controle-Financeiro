-- =====================================================
-- FinControl Pro - Correcao FK categories x transactions
-- Compatibilidade: MariaDB + DBeaver
-- Sem DELIMITER / sem PROCEDURE
-- Seguro para reexecucao e sem apagar dados
-- =====================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1) Garantir categorias minimas
CREATE TABLE IF NOT EXISTS categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(10) DEFAULT '*',
    color VARCHAR(20) DEFAULT '#2563eb',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO categories (name, icon, color)
SELECT v.name, v.icon, v.color
FROM (
    SELECT 'Moradia' AS name, 'HOME' AS icon, '#2563eb' AS color
    UNION ALL SELECT 'Alimentacao', 'FOOD', '#ec4899'
    UNION ALL SELECT 'Transporte',  'CAR', '#f59e0b'
    UNION ALL SELECT 'Saude',       'MED', '#10b981'
    UNION ALL SELECT 'Outros',      'BOX', '#64748b'
) v
LEFT JOIN categories c ON c.name = v.name
WHERE c.id IS NULL;

-- 2) Garantir tabela transactions minima
CREATE TABLE IF NOT EXISTS transactions (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    type ENUM('income', 'expense') NOT NULL,
    date DATE NOT NULL,
    category_id INT UNSIGNED NULL,
    paid_by ENUM('fabricio', 'raquel', 'ambos') DEFAULT 'ambos',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3) Capturar tipo real de categories.id
SET @cat_id_coltype := (
    SELECT COLUMN_TYPE
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'categories'
      AND COLUMN_NAME = 'id'
    LIMIT 1
);
SET @cat_id_coltype := IFNULL(@cat_id_coltype, 'int(10) unsigned');

-- 4) Criar category_id se nao existir
SET @has_category_id := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'transactions'
      AND COLUMN_NAME = 'category_id'
);

SET @sql := IF(
    @has_category_id = 0,
    CONCAT('ALTER TABLE transactions ADD COLUMN category_id ', @cat_id_coltype, ' NULL'),
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5) Alinhar tipo de transactions.category_id com categories.id
SET @sql := CONCAT('ALTER TABLE transactions MODIFY COLUMN category_id ', @cat_id_coltype, ' NULL');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6) Migrar dados da coluna legada category para category_id (se category existir)
SET @has_category := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'transactions'
      AND COLUMN_NAME = 'category'
);

SET @sql := IF(
    @has_category > 0,
    'UPDATE transactions t LEFT JOIN categories c ON c.id = CAST(t.category AS UNSIGNED) SET t.category_id = c.id WHERE t.category IS NOT NULL AND t.category <> "" AND (t.category_id IS NULL OR t.category_id = 0)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql := IF(
    @has_category > 0,
    'UPDATE transactions t LEFT JOIN categories c ON c.name = t.category SET t.category_id = c.id WHERE t.category IS NOT NULL AND t.category <> "" AND t.category_id IS NULL',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7) Limpar category_id invalido (evita erro 1452)
UPDATE transactions t
LEFT JOIN categories c ON c.id = t.category_id
SET t.category_id = NULL
WHERE t.category_id IS NOT NULL
  AND c.id IS NULL;

-- 8) Remover FK antiga em transactions.category -> categories.id (se existir)
SET @old_fk := (
    SELECT k.CONSTRAINT_NAME
    FROM information_schema.KEY_COLUMN_USAGE k
    WHERE k.TABLE_SCHEMA = DATABASE()
      AND k.TABLE_NAME = 'transactions'
      AND k.COLUMN_NAME = 'category'
      AND k.REFERENCED_TABLE_NAME = 'categories'
    LIMIT 1
);

SET @sql := IF(
    @old_fk IS NOT NULL,
    CONCAT('ALTER TABLE transactions DROP FOREIGN KEY `', @old_fk, '`'),
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 9) Se existir, manter category como texto para compatibilidade com payload legado
SET @sql := IF(
    @has_category > 0,
    'ALTER TABLE transactions MODIFY COLUMN category VARCHAR(100) NULL',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 10) Garantir indice em category_id
SET @has_idx := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'transactions'
      AND INDEX_NAME = 'idx_transactions_category_id'
);

SET @sql := IF(
    @has_idx = 0,
    'CREATE INDEX idx_transactions_category_id ON transactions(category_id)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 11) Criar FK correta em category_id (se nao existir)
SET @new_fk := (
    SELECT k.CONSTRAINT_NAME
    FROM information_schema.KEY_COLUMN_USAGE k
    WHERE k.TABLE_SCHEMA = DATABASE()
      AND k.TABLE_NAME = 'transactions'
      AND k.COLUMN_NAME = 'category_id'
      AND k.REFERENCED_TABLE_NAME = 'categories'
    LIMIT 1
);

SET @sql := IF(
    @new_fk IS NULL,
    'ALTER TABLE transactions ADD CONSTRAINT fk_transactions_category_id FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================
-- 12) Diagnostico final
-- =====================================================

SELECT 'database' AS item, DATABASE() AS valor;

SELECT
    COLUMN_NAME,
    COLUMN_TYPE,
    IS_NULLABLE,
    COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'transactions'
  AND COLUMN_NAME IN ('id', 'category', 'category_id')
ORDER BY COLUMN_NAME;

SELECT
    k.CONSTRAINT_NAME,
    k.COLUMN_NAME,
    k.REFERENCED_TABLE_NAME,
    k.REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE k
WHERE k.TABLE_SCHEMA = DATABASE()
  AND k.TABLE_NAME = 'transactions'
  AND k.REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY k.CONSTRAINT_NAME;

SELECT
    COUNT(*) AS transacoes_orfas_em_category_id
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
WHERE t.category_id IS NOT NULL
  AND c.id IS NULL;

SELECT id, name FROM categories ORDER BY id;
