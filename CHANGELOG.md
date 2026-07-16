# Changelog — FinControl Pro

## 2026-07-08 (2) — Correção do QR Pix + pagamento com cartão (Mercado Pago)

### Correção
- **QR Code do Pix aparecia em branco**: a versão fixada do pacote `qrcode` no CDN (jsdelivr) não existia (404). Troquei para a versão correta e testei o carregamento do script. Também adicionei um aviso de fallback ("use o código Copia e Cola") caso o CDN falhe por qualquer motivo no futuro (bloqueador de anúncios, rede restrita), em vez de deixar a caixa silenciosamente vazia.
- **Chave Pix não era reconhecida**: o arquivo `pix.local.php` (o que o sistema lê de verdade) nunca tinha sido criado — os dados reais tinham sido colocados em `pix.local.example.php` por engano, que é o modelo versionado e não deveria conter segredos. Criado o arquivo real e devolvido o exemplo para valores genéricos.

### Novidades
- **Pagamento com cartão de crédito** via Mercado Pago Checkout Pro, ao lado do Pix já existente. Aceita conta pessoa física (CPF), sem precisar de CNPJ.
- **Aprovação automática**: diferente do Pix (revisão manual), o cartão é confirmado por um webhook assim que o Mercado Pago autoriza o pagamento — sem passar pela fila de pendentes do admin.
- Segurança do webhook: a rota é pública (chamada servidor-a-servidor, sem sessão), mas o status do pagamento **nunca é lido diretamente do corpo da notificação** — sempre é buscado de novo na API do Mercado Pago, autenticado com o token do próprio sistema, antes de liberar qualquer acesso. Idempotente (uma notificação repetida do mesmo pagamento não reprocessa).
- Nova migração `database/add_card_payments.sql`: colunas `payment_method`, `mp_payment_id`, `mp_preference_id` em `subscriptions`.
- Token de acesso do Mercado Pago segue o mesmo padrão de segredo local (`api/config/mercadopago.local.php`, fora do Git) usado para o banco e o Pix.
- 9 novos testes automatizados para a montagem do payload da preferência de pagamento (função pura, sem rede) — total de **82 testes**.

## 2026-07-08 — Assinaturas, trial de 3 dias e painel de administrador

### Novidades
- **Trial de 3 dias**: todo cadastro novo começa com 3 dias de acesso completo. Usuários que já existiam antes desta atualização **não são afetados** — viram "ativo" automaticamente (1 ano de validade) pela própria migração.
- **Modal de assinatura**: durante o trial, um aviso fechável lembra de assinar; após o trial vencer (ou uma conta ser desativada/recusada), um modal **sem opção de fechar** substitui o uso normal do sistema, permitindo só logout ou pagamento. Um selo no cabeçalho ("Trial: N dias") também fica visível o tempo todo durante o teste.
- **Planos**: Mensal (R$ 39,99) e Anual (R$ 430,92 à vista, com o equivalente mensal e a economia em destaque).
- **Pagamento via Pix estático**: QR Code (BR Code/EMV) e "Pix Copia e Cola" gerados no próprio backend, sem gateway externo — com botão de copiar e anexo opcional de comprovante (JPG/PNG/PDF, até 5MB). A chave Pix nunca fica no código (segue o mesmo padrão de `config.local.php` já usado para o banco de dados).
- **Aprovação manual obrigatória**: o pagamento fica "aguardando confirmação" até o administrador conferir o extrato de verdade e aprovar — só então o acesso é liberado. Recusar registra o motivo (interno) e mantém o bloqueio.
- **Painel do Administrador** (`admin.html`, página avulsa e protegida): visão geral (total de usuários, trial/ativos/pendentes/expirados, receita mensal estimada, gráfico de novos cadastros), fila de pagamentos pendentes com visualização do comprovante, lista de todos os usuários (ativar/desativar, estender validade, ver histórico de assinaturas) e log de auditoria de toda ação administrativa.
- **Casos de borda tratados**: assinar durante o trial não antecipa o bloqueio (o trial continua valendo até a data real); pagamento recusado só rebaixa o acesso se a conta já estava bloqueada; renovação sempre calcula a validade a partir da aprovação.

### Segurança
- Todas as rotas `/admin-*` são protegidas no **backend** (não só escondidas no frontend) — verificado via sessão + flag `is_admin` no banco.
- Comprovantes de pagamento ficam fora de acesso público (`uploads/.htaccess` nega tudo); só são servidos por um endpoint autenticado que exige admin.
- `.htaccess` da API agora bloqueia `api/config/` inteiro por padrão (antes bloqueava só uma lista fixa de nomes de arquivo — não cobria os arquivos novos desta atualização).

### Técnicas
- Migração `database/add_subscriptions.sql`: tabelas `subscriptions` e `admin_audit_log`, novas colunas em `users` (`is_admin`, `is_active`, `subscription_status`, `trial_ends_at`, `subscription_expires_at`).
- Gerador de Pix (`api/config/pix.php`) com CRC16/CCITT-FALSE e montagem TLV — **73 testes automatizados** cobrindo checksum, sanitização, formatação de valor e estrutura completa do payload (`tests/run_tests.php`).
- Novos arquivos: `api/config/pix.php`, `api/config/subscription.php`, `api/endpoints/subscription.php`, `api/endpoints/admin.php`, `js/subscription.js`, `js/admin.js`, `admin.html`, `.env.example`, `api/config/pix.local.example.php`.

## 2026-07-07 — Fase 1: Inteligência e produtividade

### Novidades
- **Fluxo de Caixa Projetado no Dashboard** (30/60/90 dias): curva diária do saldo futuro combinando contas fixas não pagas, parcelas restantes, contas a pagar/receber pendentes e média de gastos variáveis (últimos 90 dias). Trecho negativo da curva fica vermelho.
- **Alerta de risco**: aviso destacado quando o saldo projetado ficará negativo, com a data e o menor ponto da curva; quando saudável, mostra o menor saldo projetado do período.
- **Categoria sugerida automaticamente**: ao digitar a descrição de uma transação, a categoria mais usada em lançamentos parecidos é pré-selecionada (com aviso "sugerida pelo seu histórico"). Correções do usuário realimentam as próximas sugestões.
- **Detecção de recorrência**: despesas manuais repetidas em 3+ meses (valor estável) aparecem como sugestão na tela de Contas Fixas — "Criar Conta Fixa" abre o formulário já preenchido; "Ignorar" silencia a sugestão.
- **Busca global (Ctrl+K)**: paleta para navegar entre telas e localizar transações por descrição/observação (setas + Enter para escolher).
- **Atalho N**: abre "Nova Transação" de qualquer tela (fora de campos de texto).
- **Modo privacidade**: botão de olho no header borra todos os valores monetários do sistema (preferência salva no dispositivo).
- **Alertas progressivos de orçamento**: selos "Atenção" (70%), "Quase no limite" (90%) e "Estourado" (100%) nos cards + banner-resumo quando há orçamentos ≥90%.
- **Aporte sugerido em metas**: cada meta ativa mostra "Guarde ~R$X/mês" calculado pelo prazo e valor restante; prazo vencido é sinalizado.
- **Busca no backend**: `GET /transactions?search=` procura em descrição e observações.
- **Testes automatizados**: `tests/run_tests.php` com 38 asserções sobre os cálculos financeiros (parcelas, projeção, validações, sinais, slugs, UUID).

### Correções
- **Duplicar transação estava quebrado**: o rascunho da cópia era tratado como edição (PUT com id vazio → erro 400). Formularios de transação e conta fixa agora só consideram edição quando existe id real.
- Consulta de transação por id passou a incluir a cor da categoria (consistência com a listagem).

### Técnicas
- Novo endpoint `GET /insights/{cashflow|recurring-suggestions|suggest-category}` — somente leitura, **nenhuma migração de banco necessária**; instalações sem a coluna `source_type` continuam funcionando (a média de variáveis é omitida para evitar dupla contagem).
- Novo arquivo `js/insights.js` (Insights + Privacy + GlobalSearch); service worker atualizado para `fincontrol-v3` com pré-cache do arquivo.
- Última parcela de prestações absorve a diferença de arredondamento (soma sempre fecha com o total).

## 2026-07-05/06 — Auditoria geral + redesign

- Correções de bugs da auditoria: filtro "Vencidas" de contas a pagar, proteção de saldo em edição de transação inexistente, divisão por zero em prestações, service worker sem `utils.js`, respostas 404 padronizadas, validações de entrada no backend, CORS duplicado, cookie de sessão `secure`, captura de `Throwable` no roteador, limite de listagem configurável.
- Redesign da sidebar (indicador flutuante com gradiente animado, itens sem caixas de ícone) e remoção de emojis decorativos em favor de avatares/pontos coloridos por categoria/pessoa.
- Página de Transações com navegação por mês (padrão: mês atual) + período personalizado opcional; cartão "Contas Pagas" separado de "Despesas Filtradas"; botão "Voltar a hoje" clarificado.
