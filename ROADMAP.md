# Roadmap — FinControl Pro

Análise feita em 07/07/2026 sobre o pedido de evolução do sistema.
Stack real: PHP 8 + MySQL (hospedagem compartilhada KingHost) · JS vanilla + Chart.js · PWA.
Essa realidade guia as escolhas: **sem dependência de serviços pagos externos**; "IA" = heurísticas sobre o próprio histórico (funcionam offline e melhoram com o uso).

## O que o sistema JÁ atendia (antes desta fase)

| Item pedido | Situação |
|---|---|
| Modo escuro e temas | ✅ Completo (`theme.js`, toggle no header) |
| PWA / offline | ✅ Básico (service worker + manifest; API sempre online) |
| pt-BR (datas, R$) | ✅ Completo |
| Recorrência em contas a pagar | ✅ (semanal/mensal/anual, gera próxima ao pagar) |
| Cartão de crédito: fatura, ciclo, limite usado/disponível, vencimento | ✅ Parcial (`cc_enrich_account`) — falta: melhor dia de compra, parcelas futuras por fatura, divisão entre pessoas |
| Relatório mensal: pizza por categoria, tendência, orçado × realizado, projeção, top gastos | ✅ (`/reports`) |
| Histórico mensal com snapshot automático | ✅ |
| Exportação CSV de transações | ✅ |
| Multiusuário básico (login, dados por usuário) | ✅ (sem perfis/permissões) |
| Pessoas (responsáveis) | ✅ (sem acerto de contas entre pessoas) |
| Orçamentos por categoria/mês | ✅ (sem rollover) |
| Metas com progresso | ✅ (sem aporte sugerido — entregue agora) |

## FASE 1 — impacto alto + esforço baixo ✅ ENTREGUE (07/07/2026)

1. **Fluxo de caixa projetado 30/60/90 dias** (`GET /insights/cashflow`) — gráfico no Dashboard combinando: saldo atual das contas, contas a pagar/receber pendentes, contas fixas não pagas (mês a mês), parcelas restantes de prestações e média diária de gastos variáveis dos últimos 90 dias.
2. **Detecção de risco** — alerta no Dashboard quando o saldo projetado fica negativo ("ficará negativo em DD/MM"), com menor ponto da curva.
3. **Categorização automática** (`GET /insights/suggest-category`) — ao digitar a descrição de uma transação, o sistema sugere a categoria votada pelo histórico de lançamentos parecidos. Correções do usuário mudam os votos → aprende com o uso.
4. **Reconhecimento de recorrência** (`GET /insights/recurring-suggestions`) — despesas manuais que se repetem ≥3 meses (valor estável) viram sugestão de Conta Fixa com 1 clique, na própria tela de Contas Fixas.
5. **Busca global Ctrl+K** — paleta de comando: navega para qualquer tela e encontra transações por descrição/observação.
6. **Lançamento rápido** — tecla `N` abre Nova Transação de qualquer tela.
7. **Modo privacidade** — botão "olho" no header borra todos os valores monetários (persistido por dispositivo).
8. **Alertas progressivos de orçamento** — selos em 70% (Atenção), 90% (Quase no limite) e 100% (Estourado) + banner-resumo na tela de Orçamentos.
9. **Metas com aporte sugerido** — "Guarde ~R$X/mês para atingir no prazo" em cada card de meta.
10. **Testes automatizados** (`tests/run_tests.php`) — 38 asserções sobre parcelas, projeção, validações e sinais. Rodar: `php tests/run_tests.php`.

Sem mudança de schema: tudo da Fase 1 opera sobre as tabelas existentes (migração zero, histórico intacto).

## FASE 2 — diferenciais competitivos (próxima)

- **Importação de extratos CSV e OFX** com prévia, mapeamento de colunas e deduplicação (data+valor+descrição). *(PDF/OCR fica para Fase 3 — exige serviço externo.)*
- **Conciliação bancária**: tela importados × lançados, sugestão de match.
- **Simulador "e se"**: nova compra parcelada / corte de gasto aplicado sobre a curva do fluxo de caixa já existente.
- **DRE simplificada pessoal**: receitas − fixas − variáveis (o campo `source_type` já permite essa classificação), comparativo mensal/anual.
- **Análise comparativa com anomalias**: mês atual vs. anterior vs. média 6m por categoria ("40% a mais com transporte").
- **Calendário financeiro**: grade mensal com vencimentos/recebimentos/faturas.
- **Tags livres** (`#viagem-2026`) — exige migração: tabela `tags` + `transaction_tags`.
- **Cartões: melhor dia de compra + parcelas futuras comprometidas mês a mês** (dados já existem; só cálculo/tela).
- **Relatório por Pessoa com acerto de contas** (quem deve para quem).
- **Exportação PDF/Excel** dos relatórios (lib client-side, ex. jsPDF).
- **Notificações locais** de vencimento (PWA aberto) + resumo semanal na tela.

## FASE 3 — recursos avançados

- **Módulo de dívidas** (Price/SAC, quitação antecipada, bola de neve/avalanche) — novas tabelas.
- **Módulo de investimentos** + evolução patrimonial (ativos − dívidas) — novas tabelas.
- **Split de transações** (1 pagamento → N categorias) — migração relevante.
- **Anexos/comprovantes** por transação (upload) e OCR de notas (exige API externa).
- **Assistente financeiro com IA conversacional** (exige chave de API LLM — custo recorrente).
- **2FA**, auditoria (quem alterou o quê), multi-workspace, permissões por perfil.
- **Múltiplas moedas** com conversão por data.
- **Backup automático agendado** + exportação completa LGPD (dump por usuário).
- **API REST documentada** (OpenAPI) para integrações futuras / Open Finance.

## Convenções técnicas mantidas

- Dinheiro: `DECIMAL` no MySQL; PHP arredonda com `round(x, 2)`; **última parcela absorve diferença de arredondamento** (testado).
- Endpoints defensivos: `table_exists`/`column_exists` antes de tocar em estrutura opcional (instalações antigas não quebram).
- Todo dado filtrado por `user_id`; sessões PHP com cookie httponly/secure.
- Design system: sidebar com seções, cards título+subtítulo, azul/gradiente para ativo, Chart.js para gráficos.
