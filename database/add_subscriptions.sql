-- =====================================================
-- FinControl Pro - Assinaturas, Trial e Painel de Administrador
-- Execute este script no phpMyAdmin (uma unica vez)
-- NAO apaga nenhuma tabela ou dado existente.
--
-- IMPORTANTE: usuarios que JA EXISTEM no banco (antes deste script)
-- sao automaticamente marcados como 'ativo' com validade de 1 ano,
-- para NAO bloquear quem ja usa o sistema de verdade. So os usuarios
-- CADASTRADOS DEPOIS deste script entram no fluxo de trial de 3 dias.
-- =====================================================

-- 1) Colunas de controle de acesso/assinatura em users
ALTER TABLE users
    ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
    ADD COLUMN subscription_status ENUM('trial','aguardando_confirmacao','ativo','expirado','recusado') NOT NULL DEFAULT 'trial',
    ADD COLUMN trial_ends_at DATETIME NULL,
    ADD COLUMN subscription_expires_at DATETIME NULL;

-- 2) Usuarios ja existentes: vira "ativo" com 1 ano de validade (nao afeta quem ja usa)
UPDATE users
   SET subscription_status = 'ativo',
       subscription_expires_at = DATE_ADD(NOW(), INTERVAL 1 YEAR)
 WHERE subscription_status = 'trial';

-- 3) Tabela de assinaturas (uma linha por tentativa/pagamento)
CREATE TABLE IF NOT EXISTS subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    plan ENUM('mensal','anual') NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    status ENUM('aguardando_confirmacao','ativo','expirado','recusado') NOT NULL DEFAULT 'aguardando_confirmacao',
    pix_txid VARCHAR(35) NULL,
    receipt_path VARCHAR(255) NULL,
    started_at DATETIME NULL,
    expires_at DATETIME NULL,
    approved_by INT NULL,
    approved_at DATETIME NULL,
    rejection_reason VARCHAR(255) NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_subscriptions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_subscriptions_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_subscriptions_user (user_id),
    INDEX idx_subscriptions_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4) Log de auditoria — toda acao do admin fica registrada
CREATE TABLE IF NOT EXISTS admin_audit_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_user_id INT NOT NULL,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NULL,
    target_id INT NULL,
    details TEXT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_admin FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_audit_admin (admin_user_id),
    INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- PASSO MANUAL OBRIGATORIO: torne a SUA conta administradora.
-- Troque o e-mail abaixo pelo e-mail que voce usa para logar no sistema
-- e rode esta linha sozinha (pode rodar depois, junto ou separado do resto):
--
--   UPDATE users SET is_admin = 1 WHERE email = 'seu-email@aqui.com';
--
-- =====================================================

SELECT 'Estrutura de assinaturas criada com sucesso! Nao esqueca de marcar seu usuario como admin (ver comentario acima).' AS status;
