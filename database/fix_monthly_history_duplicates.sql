-- =====================================================
-- CORRECAO: meses duplicados no Historico Mensal
--
-- Causa: a tabela monthly_history foi criada antes da chave unica
-- (user_id, year, month) existir no script original. Sem essa chave,
-- o "INSERT ... ON DUPLICATE KEY UPDATE" nao tem o que atualizar e
-- cria uma linha NOVA toda vez -- por isso o mesmo mes aparece repetido
-- na tela de Historico Mensal.
--
-- Rode tudo de uma vez no phpMyAdmin. E seguro: mantem sempre a linha
-- mais recente (maior id) de cada (user_id, year, month) e so remove
-- as copias antigas/duplicadas.
-- =====================================================

-- 1) Remove duplicatas, mantendo a linha de maior id (mais recente) de cada mes
DELETE mh1 FROM monthly_history mh1
INNER JOIN monthly_history mh2
    ON mh1.user_id = mh2.user_id
   AND mh1.year = mh2.year
   AND mh1.month = mh2.month
   AND mh1.id < mh2.id;

-- 2) Garante a chave unica que impede duplicatas novas a partir de agora.
--    Se aparecer o erro "Duplicate key name 'unique_user_month'", a chave
--    ja existe no seu banco -- pode ignorar esse erro especifico e seguir.
ALTER TABLE monthly_history
    ADD UNIQUE KEY unique_user_month (user_id, year, month);

SELECT 'Duplicatas removidas e chave unica garantida!' AS status;

-- 3) Opcional, mas recomendado: depois de rodar este script, volte para a
--    tela de Historico Mensal e clique no icone de "Atualizar dados" (a
--    seta circular) em cada card antigo. Isso recalcula o saldo bancario
--    de cada mes com a formula corrigida (reconstrucao historica, nao mais
--    o saldo de hoje) -- os numeros repetidos em pares no seu print vao
--    virar valores unicos e coerentes com o que realmente aconteceu naquele mes.
