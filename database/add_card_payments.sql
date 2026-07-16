-- =====================================================
-- FinControl Pro - Pagamento com Cartão de Crédito (Mercado Pago)
-- Execute este script no phpMyAdmin (uma unica vez)
-- NAO apaga nenhuma tabela ou dado existente.
-- Requer que database/add_subscriptions.sql já tenha sido executado antes.
-- =====================================================

ALTER TABLE subscriptions
    ADD COLUMN payment_method ENUM('pix','cartao') NOT NULL DEFAULT 'pix' AFTER plan,
    ADD COLUMN mp_payment_id VARCHAR(50) NULL,
    ADD COLUMN mp_preference_id VARCHAR(50) NULL,
    ADD INDEX idx_subscriptions_mp_payment (mp_payment_id);

SELECT 'Estrutura de pagamento com cartão criada com sucesso!' AS status;
