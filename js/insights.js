/**
 * Insights — inteligência e produtividade sobre os dados existentes.
 *  - Fluxo de caixa projetado no Dashboard (com alerta de risco)
 *  - Sugestão de categoria ao digitar a descrição de uma transação
 *  - Detecção de despesas recorrentes → sugerir Conta Fixa
 *  - Busca global (Ctrl+K) e atalho N (nova transação)
 *  - Modo privacidade (ocultar valores)
 */

const Insights = {
    _cashflowDays: 60,
    _cashflowChart: null,
    _cashflowData: null,

    init() {
        // Botões de janela do fluxo de caixa (30/60/90 dias)
        document.querySelectorAll('[data-cashflow-days]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-cashflow-days]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this._cashflowDays = parseInt(btn.dataset.cashflowDays, 10);
                this.renderCashflow();
            });
        });
    },

    // ── Fluxo de caixa projetado ──────────────────────────────────

    async renderCashflow() {
        const canvas = document.getElementById('dashCashflowChart');
        const alertEl = document.getElementById('cashflowRiskAlert');
        const emptyEl = document.getElementById('dashCashflowEmpty');
        if (!canvas || typeof Chart === 'undefined') return;

        let data;
        try {
            data = await API.insights.cashflow(this._cashflowDays);
        } catch (e) {
            // Endpoint indisponível (deploy antigo) — esconde a seção sem quebrar o dashboard
            document.querySelector('.dash-cashflow-card')?.style.setProperty('display', 'none');
            return;
        }
        this._cashflowData = data;

        if (!data || !Array.isArray(data.days) || !data.days.length) {
            canvas.style.display = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            if (alertEl) alertEl.innerHTML = '';
            return;
        }
        canvas.style.display = 'block';
        if (emptyEl) emptyEl.style.display = 'none';

        // Alerta de risco / resumo do menor saldo
        if (alertEl) {
            if (data.first_negative_date) {
                alertEl.innerHTML = `
                    <div class="cashflow-alert danger">
                        <i class="fas fa-triangle-exclamation"></i>
                        <div>
                            <strong>Atenção: saldo projetado ficará negativo em ${Utils.formatDate(data.first_negative_date)}</strong>
                            <span>Menor ponto: ${Utils.formatCurrency(data.min_balance)} em ${Utils.formatDate(data.min_date)}.
                            Considere adiar gastos variáveis ou antecipar recebimentos.</span>
                        </div>
                    </div>`;
            } else {
                alertEl.innerHTML = `
                    <div class="cashflow-alert ok">
                        <i class="fas fa-circle-check"></i>
                        <div>
                            <strong>Fluxo saudável nos próximos ${data.window_days} dias</strong>
                            <span>Menor saldo projetado: ${Utils.formatCurrency(data.min_balance)} em ${Utils.formatDate(data.min_date)}
                            ${data.variable_daily_avg ? ` · inclui média de ${Utils.formatCurrency(data.variable_daily_avg)}/dia em gastos variáveis` : ''}</span>
                        </div>
                    </div>`;
            }
        }

        // Gráfico de linha
        if (this._cashflowChart) { this._cashflowChart.destroy(); this._cashflowChart = null; }
        if (Chart.getChart) { const ex = Chart.getChart(canvas); if (ex) ex.destroy(); }

        const css = (n, fb) => (getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb);
        const textColor = css('--chart-text', '#54627d');
        const gridColor = css('--chart-grid', 'rgba(0,0,0,0.05)');
        const fmtShort = v => {
            const a = Math.abs(v);
            if (a >= 1000000) return `R$${(v / 1000000).toFixed(1)}M`;
            if (a >= 1000) return `R$${(v / 1000).toFixed(1)}k`;
            return `R$${v.toFixed(0)}`;
        };
        const labels = data.days.map(d => {
            const [, m, day] = d.date.split('-');
            return `${day}/${m}`;
        });

        this._cashflowChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Saldo projetado',
                    data: data.days.map(d => d.balance),
                    borderWidth: 2.5,
                    pointRadius: 0,
                    pointHitRadius: 12,
                    fill: true,
                    tension: 0.3,
                    borderColor: '#6d76d6',
                    backgroundColor: 'rgba(109,118,214,0.08)',
                    // Trecho abaixo de zero fica vermelho
                    segment: {
                        borderColor: ctx => (ctx.p0.parsed.y < 0 || ctx.p1.parsed.y < 0) ? '#ef4444' : '#6d76d6',
                    },
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: items => `Dia ${items[0].label}`,
                            label: ctx => ` Saldo: ${Utils.formatCurrency(ctx.raw)}`,
                        },
                    },
                },
                scales: {
                    y: { grid: { color: gridColor }, ticks: { callback: fmtShort, font: { size: 11 }, color: textColor } },
                    x: { grid: { display: false }, ticks: { maxTicksLimit: 10, font: { size: 11 }, color: textColor } },
                },
            },
        });
    },

    // ── Recorrência → sugerir Conta Fixa ─────────────────────────

    _dismissedKey: 'fincontrol_dismissed_recurring',

    _getDismissed() {
        try { return JSON.parse(localStorage.getItem(this._dismissedKey)) || []; } catch { return []; }
    },

    dismissSuggestion(key) {
        const list = this._getDismissed();
        if (!list.includes(key)) list.push(key);
        try { localStorage.setItem(this._dismissedKey, JSON.stringify(list)); } catch {}
        this.renderRecurringSuggestions();
    },

    async renderRecurringSuggestions() {
        const el = document.getElementById('recurringSuggestions');
        if (!el) return;

        let suggestions;
        try {
            suggestions = await API.insights.recurringSuggestions();
        } catch {
            el.innerHTML = '';
            return;
        }

        const dismissed = this._getDismissed();
        const visible = (suggestions || []).filter(s => !dismissed.includes(s.key));
        if (!visible.length) { el.innerHTML = ''; return; }

        el.innerHTML = `
            <div class="recurring-banner">
                <div class="recurring-banner-title">
                    <i class="fas fa-wand-magic-sparkles"></i>
                    Detectamos despesas que se repetem todo mês — quer transformá-las em Contas Fixas?
                </div>
                ${visible.map(s => `
                    <div class="recurring-item">
                        <div class="recurring-item-info">
                            <strong>${s.name}</strong>
                            <span>~${Utils.formatCurrency(s.avg_amount)}/mês · apareceu em ${s.months_count} meses · por volta do dia ${s.suggested_day}</span>
                        </div>
                        <div class="recurring-item-actions">
                            <button class="btn btn-primary btn-sm" onclick='Insights.createFixedFromSuggestion(${JSON.stringify(s).replace(/'/g, "&#39;")})'>
                                <i class="fas fa-plus"></i> Criar Conta Fixa
                            </button>
                            <button class="btn btn-secondary btn-sm" onclick="Insights.dismissSuggestion('${s.key.replace(/'/g, "\\'")}')" title="Não sugerir novamente">
                                Ignorar
                            </button>
                        </div>
                    </div>
                `).join('')}
            </div>`;
    },

    createFixedFromSuggestion(s) {
        App.showFixedExpenseForm({
            name: s.name,
            amount: s.avg_amount,
            due_day: s.suggested_day,
            category_id: s.category_id,
        });
    },

    // ── Sugestão de categoria pela descrição ─────────────────────

    _suggestTimer: null,

    /** Liga a sugestão automática no formulário de transação recém-aberto. */
    attachCategorySuggestion(form) {
        if (!form) return;
        const descInput = form.querySelector('[name="description"]');
        const categorySelect = form.querySelector('[name="category_id"]');
        const typeSelect = form.querySelector('[name="type"]');
        if (!descInput || !categorySelect) return;

        const hintId = 'categorySuggestHint';

        const run = async () => {
            const q = descInput.value.trim();
            if (q.length < 3) return;

            let suggestion;
            try {
                suggestion = await API.insights.suggestCategory(q, typeSelect?.value || 'expense');
            } catch { return; }
            if (!suggestion) return;

            document.getElementById(hintId)?.remove();

            // Só preenche se o usuário ainda não escolheu uma categoria
            if (!categorySelect.value) {
                categorySelect.value = suggestion.category_id;
                const hint = document.createElement('small');
                hint.id = hintId;
                hint.className = 'category-suggest-hint';
                hint.innerHTML = `<i class="fas fa-wand-magic-sparkles"></i> Categoria sugerida pelo seu histórico`;
                categorySelect.parentElement.appendChild(hint);
                // Se o usuário trocar manualmente, o aviso some (e a próxima sugestão aprende)
                categorySelect.addEventListener('change', () => hint.remove(), { once: true });
            }
        };

        descInput.addEventListener('input', () => {
            clearTimeout(this._suggestTimer);
            this._suggestTimer = setTimeout(run, 450);
        });
        descInput.addEventListener('blur', run);
    },
};

/* ── Modo privacidade (ocultar valores) ─────────────────────────── */
const Privacy = {
    STORAGE_KEY: 'fincontrol_privacy',

    init() {
        const btn = document.getElementById('privacyToggle');
        if (btn) btn.addEventListener('click', () => this.toggle());
        if (localStorage.getItem(this.STORAGE_KEY) === '1') this._apply(true);
    },

    isOn() {
        return document.body.classList.contains('privacy-on');
    },

    toggle() {
        this._apply(!this.isOn());
    },

    _apply(on) {
        document.body.classList.toggle('privacy-on', on);
        try { localStorage.setItem(this.STORAGE_KEY, on ? '1' : '0'); } catch {}
        const icon = document.querySelector('#privacyToggle i');
        if (icon) icon.className = on ? 'fas fa-eye-slash' : 'fas fa-eye';
        const btn = document.getElementById('privacyToggle');
        if (btn) btn.title = on ? 'Mostrar valores' : 'Ocultar valores';
    },
};

/* ── Busca global (Ctrl+K) e atalhos de teclado ─────────────────── */
const GlobalSearch = {
    _pages: [
        { page: 'dashboard', label: 'Indicadores', desc: 'Visão geral das finanças' },
        { page: 'fixed-expenses', label: 'Contas Fixas', desc: 'Despesas mensais recorrentes' },
        { page: 'installments', label: 'Prestações', desc: 'Parcelamentos em andamento' },
        { page: 'transactions', label: 'Transações', desc: 'Histórico de lançamentos' },
        { page: 'accounts-payable', label: 'Contas a Pagar', desc: 'Obrigações e vencimentos' },
        { page: 'accounts-receivable', label: 'Contas a Receber', desc: 'Valores aguardando recebimento' },
        { page: 'budgets', label: 'Orçamentos', desc: 'Limites de gasto por categoria' },
        { page: 'goals', label: 'Metas', desc: 'Objetivos e poupança' },
        { page: 'reports', label: 'Relatórios', desc: 'Gráficos e análises mensais' },
        { page: 'history', label: 'Histórico Mensal', desc: 'Resumo dos meses anteriores' },
        { page: 'bank-accounts', label: 'Contas Bancárias', desc: 'Saldos, cartões e contas' },
        { page: 'categories', label: 'Categorias', desc: 'Organizar e classificar gastos' },
        { page: 'people', label: 'Pessoas', desc: 'Responsáveis pelas contas' },
    ],
    _timer: null,
    _selectedIndex: 0,

    init() {
        const overlay = document.getElementById('gsearchOverlay');
        const input = document.getElementById('gsearchInput');
        if (!overlay || !input) return;

        document.getElementById('gsearchBtn')?.addEventListener('click', () => this.open());

        document.addEventListener('keydown', (e) => {
            // Ctrl+K / Cmd+K abre a busca em qualquer tela
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                this.isOpen() ? this.close() : this.open();
                return;
            }
            if (this.isOpen()) {
                if (e.key === 'Escape') { this.close(); return; }
                if (e.key === 'ArrowDown') { e.preventDefault(); this._move(1); return; }
                if (e.key === 'ArrowUp') { e.preventDefault(); this._move(-1); return; }
                if (e.key === 'Enter') { e.preventDefault(); this._pickSelected(); return; }
                return;
            }
            // N = nova transação (fora de campos de texto e modais)
            const tag = document.activeElement?.tagName;
            const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
            const modalOpen = document.getElementById('modalOverlay')?.classList.contains('active');
            // Só depois do login (Auth define display:flex inline ao autenticar)
            const loggedIn = document.getElementById('appContainer')?.style.display === 'flex';
            if (!typing && !modalOpen && loggedIn && e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                App.showTransactionForm();
            }
        });

        overlay.addEventListener('click', (e) => { if (e.target === overlay) this.close(); });

        input.addEventListener('input', () => {
            clearTimeout(this._timer);
            this._timer = setTimeout(() => this._search(input.value.trim()), 250);
        });
    },

    isOpen() {
        return document.getElementById('gsearchOverlay')?.classList.contains('active');
    },

    open() {
        const overlay = document.getElementById('gsearchOverlay');
        const input = document.getElementById('gsearchInput');
        overlay.classList.add('active');
        input.value = '';
        this._search('');
        setTimeout(() => input.focus(), 30);
    },

    close() {
        document.getElementById('gsearchOverlay')?.classList.remove('active');
    },

    _move(dir) {
        const items = document.querySelectorAll('.gsearch-item');
        if (!items.length) return;
        this._selectedIndex = (this._selectedIndex + dir + items.length) % items.length;
        items.forEach((it, i) => it.classList.toggle('selected', i === this._selectedIndex));
        items[this._selectedIndex].scrollIntoView({ block: 'nearest' });
    },

    _pickSelected() {
        document.querySelectorAll('.gsearch-item')[this._selectedIndex]?.click();
    },

    async _search(q) {
        const resultsEl = document.getElementById('gsearchResults');
        if (!resultsEl) return;
        this._selectedIndex = 0;

        const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        const nq = norm(q);

        // Páginas que batem com o termo (todas, quando vazio)
        const pages = this._pages.filter(p => !nq || norm(p.label + ' ' + p.desc).includes(nq));

        let html = pages.map(p => `
            <div class="gsearch-item" onclick="GlobalSearch._goPage('${p.page}')">
                <i class="fas fa-arrow-right gsearch-item-icon"></i>
                <div class="gsearch-item-text"><strong>${p.label}</strong><span>${p.desc}</span></div>
                <kbd>ir para</kbd>
            </div>`).join('');

        // Transações que batem com o termo (a partir de 3 letras)
        if (nq.length >= 3) {
            try {
                const txs = await API.transactions.getAll({ search: q, limit: 8 });
                if (Array.isArray(txs) && txs.length) {
                    html += `<div class="gsearch-section">Transações</div>`;
                    html += txs.map(t => `
                        <div class="gsearch-item" onclick="GlobalSearch._openTransaction('${String(t.id).replace(/'/g, "\\'")}')">
                            <i class="fas fa-${t.type === 'income' ? 'arrow-up' : 'arrow-down'} gsearch-item-icon ${t.type}"></i>
                            <div class="gsearch-item-text">
                                <strong>${t.description}</strong>
                                <span>${Utils.formatDate(t.date)} · ${t.category_name || 'Sem categoria'}</span>
                            </div>
                            <span class="gsearch-amount ${t.type}">${t.type === 'expense' ? '-' : '+'}${Utils.formatCurrency(t.amount)}</span>
                        </div>`).join('');
                }
            } catch { /* busca de transações indisponível — mantém só páginas */ }
        }

        resultsEl.innerHTML = html || `<div class="gsearch-empty">Nada encontrado para "${q}"</div>`;
        resultsEl.querySelector('.gsearch-item')?.classList.add('selected');
    },

    _goPage(page) {
        this.close();
        App._navigateTo?.(page);
    },

    _openTransaction(id) {
        this.close();
        App._navigateTo?.('transactions');
        App.editTransaction(id);
    },
};

window.Insights = Insights;
window.Privacy = Privacy;
window.GlobalSearch = GlobalSearch;

document.addEventListener('DOMContentLoaded', () => {
    Insights.init();
    Privacy.init();
    GlobalSearch.init();
});
