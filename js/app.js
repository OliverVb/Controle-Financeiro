/**
 * App Principal - FinControl Pro
 */

const App = {
    // Estado da navegação de mês para Contas Fixas
    _fixedExpensesView: {
        year:  new Date().getFullYear(),
        month: new Date().getMonth() + 1
    },

    // Estado do filtro de Transações: por padrão, mês atual ("month");
    // "custom" ativa o intervalo de datas livre escolhido pelo usuário.
    _txView: {
        year:  new Date().getFullYear(),
        month: new Date().getMonth() + 1,
        mode:  'month'
    },

    // Cache de dados
    cache: {
        categories: [],
        bankAccounts: [],
        people: [],
        transactions: [],
        _loadedAt: null          // timestamp do ultimo carregamento
    },

    // Configuracao de autolimpeza (ms)
    _cacheConfig: {
        ttl: 5 * 60 * 1000,      // 5 minutos
        autoRefreshTimer: null,
        visibilityBound: false
    },
    
    /**
     * Inicialização
     */
    async init() {
        // Data atual
        document.getElementById('currentDate').textContent = Utils.getCurrentDate();

        // Mês e ano nos filtros
        document.getElementById('filterBudgetMonth').value = Utils.getCurrentMonth();
        document.getElementById('filterBudgetYear').value = Utils.getCurrentYear();

        // Carrega cache
        this.clearCache();
        await this.loadCacheData();

        if (!this._initialized) {
            this._initialized = true;
            // Autolimpeza de cache
            this.startCacheAutoRefresh();

            // Setup
            this.setupNavigation();
            this.setupEventListeners();
            this.setupTransactionsFilterUI();
            this.setupSidebarCollapse();
        }

        // Carrega dashboard
        this.loadDashboard();

        // Verifica se precisa registrar snapshot do mês anterior automaticamente
        this.checkAutoSnapshot();
    },
    
    /**
     * Carrega dados de cache
     */
    async loadCacheData() {
        try {
            const [categories, bankAccounts, people] = await Promise.all([
                API.categories.getAll(),
                API.bankAccounts.getAll(),
                API.people.getAll()
            ]);

            this.cache.categories = categories || [];
            this.cache.bankAccounts = bankAccounts || [];
            this.cache.people = people || [];
            this.cache._loadedAt = Date.now();

            Utils.setOwners(this.cache.people);
            this.populateCategorySelect('filterCategory');
            this.populateOwnerFilter('filterOwner');
        } catch (error) {
            console.error('Erro ao carregar cache:', error);
            this.cache.categories = [];
            this.cache.bankAccounts = [];
            this.cache.people = this.cache.people || [];
        }
    },

    // Preenche o filtro de responsável com as pessoas cadastradas
    populateOwnerFilter(selectId) {
        const sel = document.getElementById(selectId);
        if (!sel) return;
        const current = sel.value;
        sel.innerHTML = `<option value="">Todos responsáveis</option>` + Utils.getOwnerOptions(current);
    },

    isCacheStale() {
        if (!this.cache._loadedAt) return true;
        return (Date.now() - this.cache._loadedAt) > this._cacheConfig.ttl;
    },

    clearCache() {
        this.cache.categories = [];
        this.cache.bankAccounts = [];
        this.cache.people = [];
        this.cache.transactions = [];
        this.cache._loadedAt = null;
    },

    startCacheAutoRefresh() {
        // Limpa timer anterior se existir
        if (this._cacheConfig.autoRefreshTimer) {
            clearInterval(this._cacheConfig.autoRefreshTimer);
        }

        // Refresh automatico a cada TTL
        this._cacheConfig.autoRefreshTimer = setInterval(async () => {
            await this.loadCacheData();
            console.info('[Cache] Atualizado automaticamente em', new Date().toLocaleTimeString('pt-BR'));
        }, this._cacheConfig.ttl);

        // Refresh ao voltar para aba (visibilidade)
        if (!this._cacheConfig.visibilityBound) {
            this._cacheConfig.visibilityBound = true;
            document.addEventListener('visibilitychange', async () => {
                if (document.visibilityState === 'visible' && this.isCacheStale()) {
                    await this.loadCacheData();
                    console.info('[Cache] Renovado apos retorno de inatividade');
                }
            });
        }
    },
    
    /**
     * Configura navegação
     */
    setupNavigation() {
        const navLinks = document.querySelectorAll('.sidebar-nav a[data-page]');
        const btnLinks = document.querySelectorAll('[data-page]');
        
        const navigateTo = (page) => {
            // Menu ativo
            document.querySelectorAll('.sidebar-nav li').forEach(li => li.classList.remove('active'));
            document.querySelector(`.sidebar-nav a[data-page="${page}"]`)?.parentElement.classList.add('active');
            this._moveNavIndicator();

            // Mostra página
            document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
            document.getElementById(`page-${page}`)?.classList.add('active');
            
            // Título
            const titles = {
                'dashboard': 'Indicadores',
                'fixed-expenses': 'Contas Fixas',
                'installments': 'Prestações',
                'transactions': 'Transações',
                'accounts-payable': 'Contas a Pagar',
                'accounts-receivable': 'Contas a Receber',
                'budgets': 'Orçamentos',
                'goals': 'Metas Financeiras',
                'bank-accounts': 'Contas Bancárias',
                'categories': 'Categorias',
                'people': 'Pessoas',
                'history': 'Histórico Mensal',
                'reports': 'Relatórios'
            };
            document.getElementById('pageTitle').textContent = titles[page] || page;
            
            // Carrega dados
            this.loadPageData(page);
            
            // Atualiza mobile bottom nav
            document.querySelectorAll('.mobile-nav-item[data-page]').forEach(i => i.classList.remove('active'));
            document.querySelector(`.mobile-nav-item[data-page="${page}"]`)?.classList.add('active');

            // Fecha menu mobile e overlay
            document.getElementById('sidebar').classList.remove('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.remove('active');
        };

        // Exposto para a busca global (Ctrl+K) navegar entre páginas
        this._navigateTo = navigateTo;

        navLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                navigateTo(link.dataset.page);
            });
        });
        
        btnLinks.forEach(link => {
            if (link.tagName === 'A') {
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    navigateTo(link.dataset.page);
                });
            }
        });

        // Summary cards clicáveis — navegam para a página referenciada
        document.querySelectorAll('.summary-card[data-nav-link]').forEach(card => {
            card.addEventListener('click', () => {
                navigateTo(card.dataset.navLink);
            });
        });

        // Posiciona o indicador flutuante no item ativo assim que o layout estiver pronto,
        // e reposiciona se a janela for redimensionada (ex: virar o celular)
        requestAnimationFrame(() => this._moveNavIndicator());
        window.addEventListener('resize', () => this._moveNavIndicator());
    },

    /**
     * Move o indicador flutuante do menu lateral até o item de navegação ativo.
     * A posição é calculada por medição real (getBoundingClientRect), então continua
     * correta mesmo com o texto crescendo/quebrando ou a sidebar mudando de largura.
     */
    _moveNavIndicator() {
        const nav = document.querySelector('.sidebar-nav');
        const indicator = document.getElementById('navActiveIndicator');
        const activeLink = document.querySelector('.sidebar-nav li.active > a');
        if (!nav || !indicator || !activeLink) return;

        const navRect = nav.getBoundingClientRect();
        const linkRect = activeLink.getBoundingClientRect();

        indicator.style.transform = `translateY(${linkRect.top - navRect.top}px)`;
        indicator.style.height = `${linkRect.height}px`;
        indicator.classList.add('ready');
    },

    /**
     * Sidebar colapsável (desktop): recolhe para uma trilha só de ícones,
     * ganhando espaço de tela. Preferência fica salva no navegador.
     */
    _SIDEBAR_COLLAPSE_KEY: 'fincontrol_sidebar_collapsed',

    setupSidebarCollapse() {
        const sidebar = document.getElementById('sidebar');
        const container = document.getElementById('appContainer');
        const btn = document.getElementById('sidebarCollapseBtn');
        const logoIcon = document.getElementById('sidebarLogoIcon');
        if (!sidebar || !btn) return;

        const setCollapsed = (collapsed) => {
            // .collapsed no sidebar = estilos internos dele; is-collapsed no
            // contêiner = layout do corpo (margem do conteúdo). Espelhar os dois
            // torna o ajuste do corpo imune à ordem dos elementos no DOM.
            sidebar.classList.toggle('collapsed', collapsed);
            container?.classList.toggle('is-collapsed', collapsed);
            try { localStorage.setItem(this._SIDEBAR_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch {}
            // A largura muda com transição CSS (0.3s) — reposiciona o indicador
            // já (aproximado) e de novo ao final da transição (posição exata)
            this._moveNavIndicator();
            setTimeout(() => this._moveNavIndicator(), 320);
        };

        // Restaura a preferência salva (a tela só aparece após o login, então não há "flash")
        let startCollapsed = false;
        try { startCollapsed = localStorage.getItem(this._SIDEBAR_COLLAPSE_KEY) === '1'; } catch {}
        if (startCollapsed) {
            sidebar.classList.add('collapsed');
            container?.classList.add('is-collapsed');
        }

        // Botão recolhe (só existe/visível no modo expandido); clicar no
        // logo expande de volta (único jeito de sair do modo recolhido)
        btn.addEventListener('click', () => setCollapsed(true));

        const expandFromLogo = () => {
            if (sidebar.classList.contains('collapsed')) setCollapsed(false);
        };
        logoIcon?.addEventListener('click', expandFromLogo);
        logoIcon?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                expandFromLogo();
            }
        });
    },

    /**
     * Carrega dados da página
     */
    loadPageData(page) {
        const loaders = {
            'dashboard': () => this.loadDashboard(),
            'fixed-expenses': () => this.loadFixedExpenses(),
            'installments': () => this.loadInstallments(),
            'transactions': () => this.loadTransactions(),
            'accounts-payable': () => this.loadPayables(),
            'accounts-receivable': () => this.loadReceivables(),
            'budgets': () => this.loadBudgets(),
            'goals': () => this.loadGoals(),
            'bank-accounts': () => this.loadBankAccounts(),
            'categories': () => this.loadCategories(),
            'people': () => this.loadPeople(),
            'history': () => this.loadHistory(),
            'reports': () => Reports.load()
        };
        
        if (loaders[page]) loaders[page]();
    },
    
    /**
     * Event listeners
     */
    setupEventListeners() {
        // Mobile menu (header)
        document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.toggle('active');
        });

        // Overlay: fecha sidebar ao clicar fora
        document.getElementById('sidebarOverlay')?.addEventListener('click', () => {
            document.getElementById('sidebar').classList.remove('mobile-open');
            document.getElementById('sidebarOverlay').classList.remove('active');
        });

        // Mobile bottom nav: botão Menu
        document.getElementById('mobileMenuBtnNav')?.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.toggle('active');
        });

        // Mobile bottom nav: botão +
        document.getElementById('mobileAddBtn')?.addEventListener('click', () => this.showTransactionForm());

        // Quick add (header)
        document.getElementById('quickAddBtn')?.addEventListener('click', () => this.showTransactionForm());
        
        // Botões de novo
        document.getElementById('newFixedExpenseBtn')?.addEventListener('click', () => this.showFixedExpenseForm());
        document.getElementById('newInstallmentBtn')?.addEventListener('click', () => this.showInstallmentForm());
        document.getElementById('newPayableBtn')?.addEventListener('click', () => this.showPayableForm());
        document.getElementById('newReceivableBtn')?.addEventListener('click', () => this.showReceivableForm());
        document.getElementById('newBudgetBtn')?.addEventListener('click', () => this.showBudgetForm());
        document.getElementById('newGoalBtn')?.addEventListener('click', () => this.showGoalForm());
        document.getElementById('newBankAccountBtn')?.addEventListener('click', () => this.showBankAccountForm());
        document.getElementById('newCategoryBtn')?.addEventListener('click', () => this.showCategoryForm());
        document.getElementById('newPersonBtn')?.addEventListener('click', () => this.showPersonForm());
        document.getElementById('snapshotCurrentMonthBtn')?.addEventListener('click', () => this.snapshotCurrentMonth());
        document.getElementById('historyFilterYear')?.addEventListener('change', () => this.renderHistoryList());

        // Navegação de mês — Contas Fixas
        document.getElementById('fixedPrevMonth')?.addEventListener('click', () => {
            this._fixedExpensesView.month--;
            if (this._fixedExpensesView.month < 1) { this._fixedExpensesView.month = 12; this._fixedExpensesView.year--; }
            this.loadFixedExpenses();
        });
        document.getElementById('fixedNextMonth')?.addEventListener('click', () => {
            this._fixedExpensesView.month++;
            if (this._fixedExpensesView.month > 12) { this._fixedExpensesView.month = 1; this._fixedExpensesView.year++; }
            this.loadFixedExpenses();
        });
        document.getElementById('fixedGoToday')?.addEventListener('click', () => {
            const now = new Date();
            this._fixedExpensesView = { year: now.getFullYear(), month: now.getMonth() + 1 };
            this.loadFixedExpenses();
        });
        
        // Filtros
        document.getElementById('applyFilters')?.addEventListener('click', () => this.loadTransactions());
        document.getElementById('exportTransactionsCsv')?.addEventListener('click', () => this.exportTransactionsCsv());
        document.getElementById('applyPayableFilters')?.addEventListener('click', () => this.loadPayables());
        document.getElementById('applyReceivableFilters')?.addEventListener('click', () => this.loadReceivables());
        document.getElementById('applyBudgetFilters')?.addEventListener('click', () => this.loadBudgets());
        document.getElementById('applyGoalFilters')?.addEventListener('click', () => this.loadGoals());

        ['filterOwner', 'filterMinAmount', 'filterMaxAmount', 'filterSearch'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('change', () => this.loadTransactions());
            if (id === 'filterSearch') {
                el.addEventListener('input', () => this.loadTransactions());
            }
        });
    },
    
    /**
     * Popula select de categorias
     */
    populateCategorySelect(selectId) {
        const select = document.getElementById(selectId);
        if (!select) return;
        
        select.innerHTML = '<option value="">Todas categorias</option>';
        this.cache.categories.forEach(cat => {
            select.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
        });
    },
    
    // ==================== DASHBOARD ====================
    
    async loadDashboard() {
        try {
            const year = Utils.getCurrentYear();
            const month = Utils.getCurrentMonth();
            
            // Tenta carregar do dashboard, senão carrega individual
            let data;
            try {
                data = await API.dashboard.getData(year, month);
            } catch {
                // Fallback: carrega individual
                const [summary, fixedExpenses, installments] = await Promise.all([
                    API.transactions.getSummary(year, month).catch(() => ({ total_income: 0, total_expenses: 0, balance: 0 })),
                    API.fixedExpenses.getAll().catch(() => []),
                    API.installments.getAll().catch(() => [])
                ]);
                
                data = {
                    summary,
                    fixedExpenses,
                    installments,
                    totalBalance: 0
                };
            }
            
            // Atualiza cards de resumo
            document.getElementById('totalIncome').textContent = Utils.formatCurrency(data.summary?.total_income || 0);
            document.getElementById('totalExpenses').textContent = Utils.formatCurrency(data.summary?.total_expenses || 0);
            document.getElementById('monthlyBalance').textContent = Utils.formatCurrency(data.summary?.balance || 0);
            document.getElementById('totalBalance').textContent = Utils.formatCurrency(data.totalBalance || 0);

            // Visão do mês: Previsto × Realizado
            this.renderMonthOverview(data.monthOverview);
            // Gráfico de evolução (últimos 6 meses)
            this.renderDashboardTrend(year, month);
            // Fluxo de caixa projetado (30/60/90 dias)
            if (typeof Insights !== 'undefined') Insights.renderCashflow();
            
            // Contas Fixas
            const fixedEl = document.getElementById('dashboardFixedExpenses');
            if (data.fixedExpenses && data.fixedExpenses.length > 0) {
                fixedEl.innerHTML = data.fixedExpenses.slice(0, 6).map(e => Components.fixedExpenseCard(e)).join('');
            } else {
                fixedEl.innerHTML = Components.emptyState('calendar-check', 'Nenhuma conta fixa cadastrada');
            }
            
            // Prestações
            const installmentsEl = document.getElementById('dashboardInstallments');
            if (data.installments && data.installments.length > 0) {
                installmentsEl.innerHTML = data.installments.slice(0, 3).map(i => Components.installmentCard(i)).join('');
            } else {
                installmentsEl.innerHTML = Components.emptyState('credit-card', 'Nenhuma prestação ativa');
            }
            
        } catch (error) {
            if (error.isAuthError) return;
            console.error('Erro ao carregar dashboard:', error);
            Toast.error('Erro ao carregar dados do dashboard');
        }
    },

    _dashCharts: {},

    // Painel Previsto × Realizado do mês
    renderMonthOverview(ov) {
        const el = document.getElementById('dashMonthOverview');
        if (!el) return;

        if (!ov) {
            el.innerHTML = Components.emptyState('scale-balanced', 'Sem dados do mês');
            return;
        }

        const previsto  = ov.expected_expenses || 0;          // fixas + prestações
        const pago       = ov.realized_expenses || 0;          // já lançado
        const faltaFixas = ov.fixed_pending || 0;              // fixas ainda não pagas
        const pctPago    = previsto > 0 ? Math.min(100, Math.round((pago / previsto) * 100)) : 0;

        const row = (label, value, cls = '') => `
            <div class="dash-ov-row">
                <span class="dash-ov-label">${label}</span>
                <span class="dash-ov-value ${cls}">${Utils.formatCurrency(value)}</span>
            </div>`;

        el.innerHTML = `
            <div class="dash-ov-bar-head">
                <span>Realizado de ${Utils.formatCurrency(pago)}</span>
                <span>${pctPago}% do previsto</span>
            </div>
            <div class="rpt-bar-track">
                <div class="rpt-bar-fill" style="width:${pctPago}%;background:var(--primary)"></div>
            </div>
            <div class="dash-ov-list">
                ${row('Previsto no mês (fixas + prestações)', previsto)}
                ${row('Contas fixas — total', ov.fixed_total || 0)}
                ${row('Contas fixas — já pagas', ov.fixed_paid || 0, 'income')}
                ${row('Contas fixas — falta pagar', faltaFixas, faltaFixas > 0 ? 'expense' : '')}
                ${row('Prestações do mês', ov.installments_total || 0)}
                ${ov.pending_receivable ? row('A receber (pendente)', ov.pending_receivable, 'income') : ''}
            </div>`;
    },

    // Gráfico de evolução (reaproveita o endpoint de tendência dos relatórios)
    async renderDashboardTrend(year, month) {
        const canvas = document.getElementById('dashTrendChart');
        if (!canvas || typeof Chart === 'undefined') return;

        let data;
        try {
            data = await API.reports.trend(year, month, 6);
        } catch (e) {
            if (e.isAuthError) return;
            return;
        }
        const emptyEl = document.getElementById('dashTrendEmpty');
        if (!Array.isArray(data) || !data.length) {
            if (canvas) canvas.style.display = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            return;
        }
        if (canvas) canvas.style.display = 'block';
        if (emptyEl) emptyEl.style.display = 'none';

        // Destrói chart rastreado + qualquer instância presa ao canvas (evita "Canvas is already in use")
        if (this._dashCharts.trend) { this._dashCharts.trend.destroy(); this._dashCharts.trend = null; }
        if (Chart.getChart) { const ex = Chart.getChart(canvas); if (ex) ex.destroy(); }

        const months = ['','Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
        const css = (n, fb) => (getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb);
        const textColor = css('--chart-text', '#54627d');
        const gridColor = css('--chart-grid', 'rgba(0,0,0,0.05)');
        const fmtShort = v => {
            const a = Math.abs(v);
            if (a >= 1000000) return `R$${(v/1000000).toFixed(1)}M`;
            if (a >= 1000)    return `R$${(v/1000).toFixed(1)}k`;
            return `R$${v.toFixed(0)}`;
        };

        this._dashCharts.trend = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: data.map(d => `${months[d.month]}/${String(d.year).slice(2)}`),
                datasets: [
                    { label: 'Receitas', data: data.map(d => d.income),
                      backgroundColor: 'rgba(16,185,129,0.75)', borderColor: '#10b981', borderWidth: 1.5, borderRadius: 6, order: 2 },
                    { label: 'Despesas', data: data.map(d => d.expenses),
                      backgroundColor: 'rgba(239,68,68,0.75)', borderColor: '#ef4444', borderWidth: 1.5, borderRadius: 6, order: 2 },
                    { label: 'Saldo', type: 'line', data: data.map(d => d.balance),
                      borderColor: '#6d76d6', backgroundColor: 'rgba(109,118,214,0.08)', borderWidth: 2.5,
                      pointRadius: 4, pointBackgroundColor: '#6d76d6', fill: true, tension: 0.35, order: 1 },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 9, font: { size: 12 }, color: textColor } },
                    tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${Utils.formatCurrency(ctx.raw)}` } },
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { callback: fmtShort, font: { size: 11 }, color: textColor } },
                    x: { grid: { display: false }, ticks: { font: { size: 11 }, color: textColor } },
                },
            },
        });
    },

    // ==================== CONTAS FIXAS ====================

    _fixedMonthNames: ['','Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                       'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'],

    _fixedMonthLabel(year, month) {
        return `${this._fixedMonthNames[month]} ${year}`;
    },

    _computeExpenseStatus(dueDay) {
        const { year, month } = this._fixedExpensesView;
        const now = new Date();
        const curY = now.getFullYear(), curM = now.getMonth() + 1, curD = now.getDate();

        if (year < curY || (year === curY && month < curM)) {
            return { status: 'overdue',   status_label: 'Vencida' };
        }
        if (year > curY || (year === curY && month > curM)) {
            return { status: 'upcoming',  status_label: 'A vencer' };
        }
        // Mês atual
        if (dueDay < curD)            return { status: 'overdue',   status_label: 'Vencida' };
        if (dueDay <= curD + 5)       return { status: 'due_soon',  status_label: 'Em breve' };
        return                               { status: 'upcoming',  status_label: 'A vencer' };
    },

    async loadFixedExpenses() {
        const grid    = document.getElementById('fixedExpensesGrid');
        const labelEl = document.getElementById('fixedMonthLabel');
        const summEl  = document.getElementById('fixedMonthSummary');
        const { year, month } = this._fixedExpensesView;
        const monthLabel = this._fixedMonthLabel(year, month);

        if (labelEl) labelEl.textContent = monthLabel;

        // Destaca se é o mês atual
        const now = new Date();
        const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
        document.getElementById('fixedGoToday')?.classList.toggle('hidden', isCurrentMonth);

        // Sugestões de despesas recorrentes → virar Conta Fixa
        if (typeof Insights !== 'undefined') Insights.renderRecurringSuggestions();

        try {
            // O backend calcula o status (inclui "paga") para o mês selecionado
            const expenses = await API.fixedExpenses.getAll(year, month);

            const enriched = (expenses || []).map(e => ({ ...e, monthLabel, _year: year, _month: month }));

            // Resumo do mês
            if (summEl) {
                const total    = enriched.reduce((s, e) => s + parseFloat(e.amount || 0), 0);
                const paid     = enriched.filter(e => e.status === 'paid');
                const paidTotal = paid.reduce((s, e) => s + parseFloat(e.paid_amount || e.amount || 0), 0);
                const overdue  = enriched.filter(e => e.status === 'overdue').length;
                const dueSoon  = enriched.filter(e => e.status === 'due_soon').length;
                summEl.innerHTML = `
                    <div class="fixed-summary-item"><i class="fas fa-list"></i> <strong>${enriched.length}</strong> contas</div>
                    <div class="fixed-summary-item"><i class="fas fa-coins"></i> Total <strong>${Utils.formatCurrency(total)}</strong></div>
                    <div class="fixed-summary-item success"><i class="fas fa-check-circle"></i> <strong>${paid.length}</strong> paga${paid.length !== 1 ? 's' : ''} (${Utils.formatCurrency(paidTotal)})</div>
                    ${overdue  ? `<div class="fixed-summary-item danger"><i class="fas fa-exclamation-circle"></i> <strong>${overdue}</strong> vencida${overdue > 1 ? 's' : ''}</div>` : ''}
                    ${dueSoon  ? `<div class="fixed-summary-item warning"><i class="fas fa-clock"></i> <strong>${dueSoon}</strong> em breve</div>` : ''}
                `;
            }

            if (grid) {
                grid.innerHTML = enriched.length
                    ? enriched.map(e => Components.fixedExpenseCard(e)).join('')
                    : Components.emptyState('calendar-check', 'Nenhuma conta fixa cadastrada');
            }
        } catch (error) {
            if (error.isAuthError) return;
            console.error('Erro ao carregar contas fixas:', error);
            if (grid) grid.innerHTML = Components.emptyState('calendar-check', 'Erro ao carregar contas fixas');
        }
    },
    
    showFixedExpenseForm(expense = null) {
        // Só é edição quando há um id real (permite pré-preencher sugestões de recorrência)
        const isEdit = !!expense?.id;
        const title = isEdit ? 'Editar Conta Fixa' : 'Nova Conta Fixa';
        
        const categoriesOptions = this.cache.categories.map(c => 
            `<option value="${c.id}" ${expense?.category_id == c.id ? 'selected' : ''}>${c.name}</option>`
        ).join('');
        
        const content = `
            <form id="fixedExpenseForm">
                <input type="hidden" name="id" value="${expense?.id || ''}">
                
                <div class="form-group">
                    <label>Nome *</label>
                    <input type="text" name="name" class="form-control" required 
                        value="${expense?.name || ''}" placeholder="Ex: Aluguel">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor *</label>
                        <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required
                            value="${expense?.amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Dia do Vencimento *</label>
                        <input type="number" name="due_day" class="form-control" min="1" max="31" required 
                            value="${expense?.due_day || ''}" placeholder="1-31">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Categoria</label>
                        <select name="category_id" class="form-control">
                            <option value="">Selecione...</option>
                            ${categoriesOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="paid_by" class="form-control">
                            ${Utils.getOwnerOptions(expense?.paid_by)}
                        </select>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Descrição</label>
                    <textarea name="description" class="form-control" rows="2">${expense?.description || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('fixedExpenseForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());
            data.amount = Utils.parseCurrencyInput(data.amount);

            try {
                if (isEdit) {
                    await API.fixedExpenses.update(data);
                    Toast.success('Conta fixa atualizada!');
                } else {
                    await API.fixedExpenses.create(data);
                    Toast.success('Conta fixa criada!');
                }
                Modal.close();
                this.loadFixedExpenses();
                this.loadDashboard();
            } catch (error) {
                Toast.error('Erro ao salvar conta fixa');
            }
        });
    },
    
    async editFixedExpense(id) {
        try {
            const expense = await API.fixedExpenses.getById(id);
            this.showFixedExpenseForm(expense);
        } catch (error) {
            Toast.error('Erro ao carregar conta fixa');
        }
    },
    
    deleteFixedExpense(id) {
        Modal.confirm('Excluir Conta Fixa', 'Tem certeza que deseja excluir esta conta fixa?', async () => {
            try {
                await API.fixedExpenses.delete(id);
                Toast.success('Conta fixa excluída!');
                this.loadFixedExpenses();
                this.loadDashboard();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },

    // Pagar a conta fixa do mês selecionado → gera despesa + baixa saldo
    async payFixedExpense(id, amount) {
        const { year, month } = this._fixedExpensesView;
        const monthLabel = this._fixedMonthLabel(year, month);
        const content = `
            <form id="payFixedForm">
                <p style="margin-bottom:16px;color:var(--text-secondary)">Pagamento referente a <strong>${monthLabel}</strong>. Gera uma despesa e baixa o saldo.</p>
                <div class="form-group">
                    <label>Valor Pago *</label>
                    <input type="text" inputmode="decimal" name="paid_amount" class="form-control currency-input" required value="${amount || ''}" placeholder="0,00">
                </div>
                <div class="form-group">
                    <label>Data do Pagamento *</label>
                    <input type="date" name="paid_date" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div class="form-group">
                    <label>Conta de Origem</label>
                    <select name="bank_account_id" class="form-control">${this._bankAccountOptions()}</select>
                </div>
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">Confirmar Pagamento</button>
                </div>
            </form>
        `;
        Modal.open('Pagar Conta Fixa', content);
        document.getElementById('payFixedForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                await API.fixedExpenses.pay(id, {
                    year, month,
                    paid_amount: Utils.parseCurrencyInput(data.paid_amount),
                    paid_date: data.paid_date,
                    bank_account_id: data.bank_account_id || null
                });
                Toast.success('Conta fixa paga!');
                Modal.close();
                this.loadFixedExpenses();
                this.loadDashboard();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao pagar conta fixa');
            }
        });
    },

    unpayFixedExpense(id) {
        const { year, month } = this._fixedExpensesView;
        Modal.confirm('Estornar Pagamento', 'Deseja desfazer o pagamento desta conta fixa neste mês? O lançamento será removido e o saldo estornado.', async () => {
            try {
                await API.fixedExpenses.unpay(id, year, month);
                Toast.success('Pagamento estornado!');
                this.loadFixedExpenses();
                this.loadDashboard();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao estornar');
            }
        });
    },
    
    // ==================== PRESTAÇÕES ====================
    
    async loadInstallments() {
        try {
            const installments = await API.installments.getAll();
            const grid = document.getElementById('installmentsGrid');
            
            if (installments && installments.length > 0) {
                grid.innerHTML = installments.map(i => Components.installmentCard(i)).join('');
            } else {
                grid.innerHTML = Components.emptyState('credit-card', 'Nenhuma prestação cadastrada', 'Clique em "Nova Prestação" para registrar um parcelamento');
            }
        } catch (error) {
            console.error('Erro ao carregar prestações:', error);
            const grid = document.getElementById('installmentsGrid');
            if (grid) {
                grid.innerHTML = Components.emptyState('credit-card', 'Nenhuma prestação cadastrada', 'Clique em "Nova Prestação" para registrar um parcelamento');
            }
        }
    },
    
    showInstallmentForm(installment = null) {
        const isEdit = installment !== null;
        const title = isEdit ? 'Editar Prestação' : 'Nova Prestação';
        
        const categoriesOptions = this.cache.categories.map(c => 
            `<option value="${c.id}" ${installment?.category_id == c.id ? 'selected' : ''}>${c.name}</option>`
        ).join('');
        
        const content = `
            <form id="installmentForm">
                <input type="hidden" name="id" value="${installment?.id || ''}">
                
                <div class="form-group">
                    <label>Nome *</label>
                    <input type="text" name="name" class="form-control" required 
                        value="${installment?.name || ''}" placeholder="Ex: Financiamento do carro">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor Total *</label>
                        <input type="text" inputmode="decimal" name="total_amount" class="form-control currency-input" required
                            value="${installment?.total_amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Total de Parcelas *</label>
                        <input type="number" name="total_installments" class="form-control" min="1" required 
                            value="${installment?.total_installments || ''}" placeholder="12">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Categoria</label>
                        <select name="category_id" class="form-control">
                            <option value="">Selecione...</option>
                            ${categoriesOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="paid_by" class="form-control">
                            ${Utils.getOwnerOptions(installment?.paid_by)}
                        </select>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Dia do Vencimento</label>
                    <input type="number" name="due_day" class="form-control" min="1" max="31" 
                        value="${installment?.due_day || ''}" placeholder="Dia do mês">
                </div>
                
                <div class="form-group">
                    <label>Descrição</label>
                    <textarea name="description" class="form-control" rows="2">${installment?.description || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('installmentForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());
            data.total_amount = Utils.parseCurrencyInput(data.total_amount);

            try {
                if (isEdit) {
                    await API.installments.update(data);
                    Toast.success('Prestação atualizada!');
                } else {
                    await API.installments.create(data);
                    Toast.success('Prestação criada!');
                }
                Modal.close();
                this.loadInstallments();
                this.loadDashboard();
            } catch (error) {
                Toast.error('Erro ao salvar prestação');
            }
        });
    },
    
    async payInstallment(id) {
        const content = `
            <form id="payInstallmentForm">
                <p style="margin-bottom:16px;color:var(--text-secondary)">A parcela vira uma despesa e baixa o saldo da conta escolhida.</p>
                <div class="form-group">
                    <label>Data do Pagamento *</label>
                    <input type="date" name="paid_date" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div class="form-group">
                    <label>Conta de Origem</label>
                    <select name="bank_account_id" class="form-control">${this._bankAccountOptions()}</select>
                </div>
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">Confirmar Pagamento</button>
                </div>
            </form>
        `;
        Modal.open('Pagar Parcela', content);
        document.getElementById('payInstallmentForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                await API.installments.payInstallment(id, data.bank_account_id || null, data.paid_date);
                Toast.success('Parcela paga com sucesso!');
                Modal.close();
                this.loadInstallments();
                this.loadDashboard();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao pagar parcela');
            }
        });
    },
    
    deleteInstallment(id) {
        Modal.confirm('Excluir Prestação', 'Tem certeza que deseja excluir esta prestação?', async () => {
            try {
                await API.installments.delete(id);
                Toast.success('Prestação excluída!');
                this.loadInstallments();
                this.loadDashboard();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== TRANSAÇÕES ====================

    // Preenche filterStartDate/filterEndDate com o 1º e o último dia do mês selecionado
    _applyTxMonthRange() {
        const { year, month } = this._txView;
        const pad = n => String(n).padStart(2, '0');
        const lastDay = new Date(year, month, 0).getDate();
        const startEl = document.getElementById('filterStartDate');
        const endEl = document.getElementById('filterEndDate');
        if (startEl) startEl.value = `${year}-${pad(month)}-01`;
        if (endEl) endEl.value = `${year}-${pad(month)}-${pad(lastDay)}`;
    },

    _updateTxMonthLabel() {
        const { year, month } = this._txView;
        const labelEl = document.getElementById('txMonthLabel');
        if (labelEl) labelEl.textContent = this._fixedMonthLabel(year, month);

        const now = new Date();
        const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
        document.getElementById('txGoToday')?.classList.toggle('hidden', isCurrentMonth);
    },

    // Liga a navegação por mês (padrão) e o toggle para período personalizado
    setupTransactionsFilterUI() {
        document.getElementById('txPrevMonth')?.addEventListener('click', () => {
            this._txView.month--;
            if (this._txView.month < 1) { this._txView.month = 12; this._txView.year--; }
            this._updateTxMonthLabel();
            this._applyTxMonthRange();
            this.loadTransactions();
        });

        document.getElementById('txNextMonth')?.addEventListener('click', () => {
            this._txView.month++;
            if (this._txView.month > 12) { this._txView.month = 1; this._txView.year++; }
            this._updateTxMonthLabel();
            this._applyTxMonthRange();
            this.loadTransactions();
        });

        document.getElementById('txGoToday')?.addEventListener('click', () => {
            const now = new Date();
            this._txView.year = now.getFullYear();
            this._txView.month = now.getMonth() + 1;
            this._updateTxMonthLabel();
            this._applyTxMonthRange();
            this.loadTransactions();
        });

        document.getElementById('txToggleRange')?.addEventListener('click', () => {
            this._txView.mode = 'custom';
            document.getElementById('txMonthNav').style.display = 'none';
            document.getElementById('txCustomRangeRow').style.display = 'flex';
        });

        document.getElementById('txBackToMonth')?.addEventListener('click', () => {
            this._txView.mode = 'month';
            document.getElementById('txCustomRangeRow').style.display = 'none';
            document.getElementById('txMonthNav').style.display = 'flex';
            this._updateTxMonthLabel();
            this._applyTxMonthRange();
            this.loadTransactions();
        });

        // Estado inicial: mês atual já preenchido antes da primeira visita à página
        this._updateTxMonthLabel();
        this._applyTxMonthRange();
    },

    async loadTransactions() {
        try {
            const filters = {
                startDate: document.getElementById('filterStartDate')?.value || '',
                endDate: document.getElementById('filterEndDate')?.value || '',
                type: document.getElementById('filterType')?.value || '',
                category: document.getElementById('filterCategory')?.value || ''
            };
            
            Object.keys(filters).forEach(key => {
                if (!filters[key]) delete filters[key];
            });
            
            const transactions = await API.transactions.getAll(filters);
            const filteredTransactions = this.applyAdvancedTransactionFilters(transactions || []);
            this.cache.transactions = filteredTransactions;
            const tbody = document.querySelector('#transactionsTable tbody');
            
            if (filteredTransactions.length > 0) {
                tbody.innerHTML = filteredTransactions.map(t => Components.transactionRow(t)).join('');
            } else {
                tbody.innerHTML = `<tr><td colspan="8">${Components.emptyState('exchange-alt', 'Nenhuma transação encontrada')}</td></tr>`;
            }

            this.updateTransactionStats(filteredTransactions);
        } catch (error) {
            console.error('Erro:', error);
            Toast.error('Erro ao carregar transações');
        }
    },

    applyAdvancedTransactionFilters(transactions) {
        const owner = document.getElementById('filterOwner')?.value || '';
        const minAmount = parseFloat(document.getElementById('filterMinAmount')?.value || '');
        const maxAmount = parseFloat(document.getElementById('filterMaxAmount')?.value || '');
        const searchText = (document.getElementById('filterSearch')?.value || '').trim().toLowerCase();

        return transactions.filter(t => {
            if (owner && (t.paid_by || 'ambos') !== owner) {
                return false;
            }

            const amount = parseFloat(t.amount || 0);
            if (!Number.isNaN(minAmount) && amount < minAmount) {
                return false;
            }
            if (!Number.isNaN(maxAmount) && amount > maxAmount) {
                return false;
            }

            if (searchText) {
                const description = String(t.description || '').toLowerCase();
                const notes = String(t.notes || '').toLowerCase();
                const category = String(t.category_name || '').toLowerCase();
                if (!description.includes(searchText) && !notes.includes(searchText) && !category.includes(searchText)) {
                    return false;
                }
            }

            return true;
        });
    },

    updateTransactionStats(transactions) {
        const income = transactions
            .filter(t => t.type === 'income')
            .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        const expense = transactions
            .filter(t => t.type === 'expense')
            .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        // Todo lançamento aqui já é dinheiro realizado: despesas = despesas pagas,
        // receitas = receitas recebidas. O status "Paga/Recebida" aparece na tabela.
        const balance = income - expense;

        const incomeEl = document.getElementById('txStatsIncome');
        const expenseEl = document.getElementById('txStatsExpense');
        const balanceEl = document.getElementById('txStatsBalance');
        const countEl = document.getElementById('txStatsCount');

        if (incomeEl) incomeEl.textContent = Utils.formatCurrency(income);
        if (expenseEl) expenseEl.textContent = Utils.formatCurrency(expense);
        if (balanceEl) {
            balanceEl.textContent = Utils.formatCurrency(balance);
            balanceEl.classList.remove('income', 'expense');
            balanceEl.classList.add(balance >= 0 ? 'income' : 'expense');
        }
        if (countEl) countEl.textContent = String(transactions.length);
    },

    exportTransactionsCsv() {
        const rows = this.cache.transactions || [];
        if (!rows.length) {
            Toast.warning('Nao ha transacoes para exportar');
            return;
        }

        const headers = ['Data', 'Tipo', 'Status', 'Descricao', 'Categoria', 'Responsavel', 'Valor', 'Observacoes'];
        const csvRows = [headers.join(';')];

        rows.forEach(t => {
            const values = [
                Utils.formatDate(t.date),
                t.type === 'income' ? 'Receita' : 'Despesa',
                t.type === 'income' ? 'Recebida' : 'Paga',
                t.description || '',
                t.category_name || '',
                Utils.getOwnerLabel(t.paid_by || 'ambos'),
                String(t.amount || 0).replace('.', ','),
                (t.notes || '').replace(/[\r\n]+/g, ' ')
            ].map(v => `"${String(v).replace(/"/g, '""')}"`);

            csvRows.push(values.join(';'));
        });

        const blob = new Blob(["\uFEFF" + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `transacoes_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        Toast.success('CSV exportado com sucesso');
    },
    
    showTransactionForm(transaction = null) {
        // Só é edição quando há um id real (permite pré-preencher rascunhos, ex: duplicar)
        const isEdit = !!transaction?.id;
        const title = isEdit ? 'Editar Transação' : 'Nova Transação';
        const selectedCategory = transaction?.category_id ?? transaction?.category;
        
        const categoriesOptions = this.cache.categories.map(c => 
            `<option value="${c.id}" ${selectedCategory == c.id ? 'selected' : ''}>${c.name}</option>`
        ).join('');
        
        const content = `
            <form id="transactionForm">
                <input type="hidden" name="id" value="${transaction?.id || ''}">
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Tipo *</label>
                        <select name="type" class="form-control" required>
                            <option value="expense" ${transaction?.type === 'expense' ? 'selected' : ''}>Despesa</option>
                            <option value="income" ${transaction?.type === 'income' ? 'selected' : ''}>Receita</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Data *</label>
                        <input type="date" name="date" class="form-control" required 
                            value="${transaction?.date || new Date().toISOString().split('T')[0]}">
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Descrição *</label>
                    <input type="text" name="description" class="form-control" required 
                        value="${transaction?.description || ''}" placeholder="Ex: Supermercado">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor *</label>
                        <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required
                            value="${transaction?.amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Categoria</label>
                        <select name="category_id" class="form-control">
                            <option value="">Selecione...</option>
                            ${categoriesOptions}
                        </select>
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="paid_by" class="form-control">
                            ${Utils.getOwnerOptions(transaction?.paid_by)}
                        </select>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Observações</label>
                    <textarea name="notes" class="form-control" rows="2">${transaction?.notes || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);

        // Sugestão automática de categoria conforme a descrição digitada
        if (typeof Insights !== 'undefined') {
            Insights.attachCategorySuggestion(document.getElementById('transactionForm'));
        }

        document.getElementById('transactionForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());

            const amount = Utils.parseCurrencyInput(data.amount);
            data.amount = amount;
            if (!data.description || data.description.trim().length < 3) {
                Toast.warning('Descricao deve ter no minimo 3 caracteres');
                return;
            }
            if (!Number.isFinite(amount) || amount <= 0) {
                Toast.warning('Informe um valor maior que zero');
                return;
            }
            
            try {
                if (isEdit) {
                    await API.transactions.update(data);
                    Toast.success('Transação atualizada!');
                } else {
                    await API.transactions.create(data);
                    Toast.success('Transação criada!');
                }
                Modal.close();
                this.loadTransactions();
                this.loadDashboard();
            } catch (error) {
                Toast.error(error.message || 'Erro ao salvar transação');
            }
        });
    },
    
    async editTransaction(id) {
        try {
            const transaction = await API.transactions.getById(id);
            this.showTransactionForm(transaction);
        } catch (error) {
            Toast.error('Erro ao carregar transação');
        }
    },

    async duplicateTransaction(id) {
        try {
            const transaction = await API.transactions.getById(id);
            const draft = {
                ...transaction,
                id: '',
                description: `${transaction.description || 'Lançamento'} (Cópia)`,
                date: new Date().toISOString().split('T')[0]
            };
            this.showTransactionForm(draft);
        } catch (error) {
            Toast.error('Erro ao duplicar transacao');
        }
    },
    
    deleteTransaction(id) {
        Modal.confirm('Excluir Transação', 'Tem certeza?', async () => {
            try {
                await API.transactions.delete(id);
                Toast.success('Transação excluída!');
                this.loadTransactions();
                this.loadDashboard();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== CONTAS A PAGAR/RECEBER ====================
    
    async loadPayables() {
        try {
            const status = document.getElementById('filterPayableStatus')?.value || '';
            const payables = await API.accountsPayable.getAll({ status });
            const tbody = document.querySelector('#payablesTable tbody');
            
            if (payables && payables.length > 0) {
                tbody.innerHTML = payables.map(p => Components.payableRow(p)).join('');
            } else {
                tbody.innerHTML = `<tr><td colspan="6">${Components.emptyState('file-invoice-dollar', 'Nenhuma conta a pagar registrada', 'Clique em "Nova Conta" para adicionar')}</td></tr>`;
            }
        } catch (error) {
            Toast.error('Erro ao carregar contas a pagar');
        }
    },
    
    async loadReceivables() {
        try {
            const status = document.getElementById('filterReceivableStatus')?.value || '';
            const receivables = await API.accountsReceivable.getAll({ status });
            const tbody = document.querySelector('#receivablesTable tbody');
            
            if (receivables && receivables.length > 0) {
                tbody.innerHTML = receivables.map(r => Components.receivableRow(r)).join('');
            } else {
                tbody.innerHTML = `<tr><td colspan="6">${Components.emptyState('hand-holding-dollar', 'Nenhuma conta a receber registrada', 'Clique em "Nova Conta" para adicionar')}</td></tr>`;
            }
        } catch (error) {
            Toast.error('Erro ao carregar contas a receber');
        }
    },
    
    showPayableForm(payable = null) {
        const isEdit = payable !== null;
        const title = isEdit ? 'Editar Conta a Pagar' : 'Nova Conta a Pagar';
        
        const categoriesOptions = this.cache.categories.map(c =>
            `<option value="${c.id}" ${payable?.category_id == c.id ? 'selected' : ''}>${c.name}</option>`
        ).join('');
        
        const content = `
            <form id="payableForm">
                <input type="hidden" name="id" value="${payable?.id || ''}">
                
                <div class="form-group">
                    <label>Descrição *</label>
                    <input type="text" name="description" class="form-control" required
                        value="${payable?.description || ''}" placeholder="Ex: Conta de Luz">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor *</label>
                        <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required
                            value="${payable?.amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Data de Vencimento *</label>
                        <input type="date" name="due_date" class="form-control" required
                            value="${payable?.due_date || ''}">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Fornecedor</label>
                        <input type="text" name="supplier" class="form-control"
                            value="${payable?.supplier || ''}" placeholder="Ex: Enel">
                    </div>
                    <div class="form-group">
                        <label>Categoria</label>
                        <select name="category_id" class="form-control">
                            <option value="">Selecione...</option>
                            ${categoriesOptions}
                        </select>
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="paid_by" class="form-control">
                            ${Utils.getOwnerOptions(payable?.paid_by)}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Recorrência</label>
                        <select name="recurrence" class="form-control">
                            <option value="none" ${!payable?.recurrence || payable?.recurrence === 'none' ? 'selected' : ''}>Nenhuma</option>
                            <option value="monthly" ${payable?.recurrence === 'monthly' ? 'selected' : ''}>Mensal</option>
                            <option value="weekly" ${payable?.recurrence === 'weekly' ? 'selected' : ''}>Semanal</option>
                            <option value="yearly" ${payable?.recurrence === 'yearly' ? 'selected' : ''}>Anual</option>
                        </select>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Observações</label>
                    <textarea name="notes" class="form-control" rows="2">${payable?.notes || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('payableForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            data.amount = Utils.parseCurrencyInput(data.amount);
            try {
                if (isEdit) {
                    await API.accountsPayable.update(data);
                    Toast.success('Conta a pagar atualizada!');
                } else {
                    await API.accountsPayable.create(data);
                    Toast.success('Conta a pagar criada!');
                }
                Modal.close();
                this.loadPayables();
            } catch (error) {
                Toast.error('Erro ao salvar conta a pagar');
            }
        });
    },
    
    showReceivableForm(receivable = null) {
        const isEdit = receivable !== null;
        const title = isEdit ? 'Editar Conta a Receber' : 'Nova Conta a Receber';
        
        const content = `
            <form id="receivableForm">
                <input type="hidden" name="id" value="${receivable?.id || ''}">
                
                <div class="form-group">
                    <label>Descrição *</label>
                    <input type="text" name="description" class="form-control" required
                        value="${receivable?.description || ''}" placeholder="Ex: Serviço prestado">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor *</label>
                        <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required
                            value="${receivable?.amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Data de Vencimento *</label>
                        <input type="date" name="due_date" class="form-control" required
                            value="${receivable?.due_date || ''}">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Cliente</label>
                        <input type="text" name="customer" class="form-control"
                            value="${receivable?.customer || ''}" placeholder="Nome do cliente">
                    </div>
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="owner" class="form-control">
                            ${Utils.getOwnerOptions(receivable?.owner)}
                        </select>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Observações</label>
                    <textarea name="notes" class="form-control" rows="2">${receivable?.notes || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('receivableForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            data.amount = Utils.parseCurrencyInput(data.amount);
            try {
                if (isEdit) {
                    await API.accountsReceivable.update(data);
                    Toast.success('Conta a receber atualizada!');
                } else {
                    await API.accountsReceivable.create(data);
                    Toast.success('Conta a receber criada!');
                }
                Modal.close();
                this.loadReceivables();
            } catch (error) {
                Toast.error('Erro ao salvar conta a receber');
            }
        });
    },
    
    // Opções <option> de contas bancárias (a partir do cache)
    _bankAccountOptions(selectedId = null) {
        const accounts = this.cache.bankAccounts || [];
        const opts = accounts.map(a => {
            const sel = (selectedId && String(a.id) === String(selectedId)) ? ' selected' : '';
            return `<option value="${a.id}"${sel}>${a.name}${a.bank_name ? ' · ' + a.bank_name : ''}</option>`;
        }).join('');
        return `<option value="">— Não vincular a conta —</option>${opts}`;
    },

    payAccount(id) {
        const content = `
            <form id="payAccountForm">
                <div class="form-group">
                    <label>Valor Pago *</label>
                    <input type="text" inputmode="decimal" name="paid_amount" class="form-control currency-input" required placeholder="0,00">
                </div>
                <div class="form-group">
                    <label>Data do Pagamento *</label>
                    <input type="date" name="paid_date" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div class="form-group">
                    <label>Conta de Origem (baixa o saldo)</label>
                    <select name="bank_account_id" class="form-control">${this._bankAccountOptions()}</select>
                </div>
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">Confirmar Pagamento</button>
                </div>
            </form>
        `;
        Modal.open('Registrar Pagamento', content);
        document.getElementById('payAccountForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                await API.accountsPayable.markAsPaid(id, data.paid_date, Utils.parseCurrencyInput(data.paid_amount), data.bank_account_id || null);
                Toast.success('Pagamento registrado!');
                Modal.close();
                this.loadPayables();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao registrar pagamento');
            }
        });
    },
    
    receiveAccount(id) {
        const content = `
            <form id="receiveAccountForm">
                <div class="form-group">
                    <label>Valor Recebido *</label>
                    <input type="text" inputmode="decimal" name="received_amount" class="form-control currency-input" required placeholder="0,00">
                </div>
                <div class="form-group">
                    <label>Data do Recebimento *</label>
                    <input type="date" name="received_date" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div class="form-group">
                    <label>Conta de Destino (soma ao saldo)</label>
                    <select name="bank_account_id" class="form-control">${this._bankAccountOptions()}</select>
                </div>
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">Confirmar Recebimento</button>
                </div>
            </form>
        `;
        Modal.open('Registrar Recebimento', content);
        document.getElementById('receiveAccountForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                await API.accountsReceivable.markAsReceived(id, data.received_date, Utils.parseCurrencyInput(data.received_amount), data.bank_account_id || null);
                Toast.success('Recebimento registrado!');
                Modal.close();
                this.loadReceivables();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao registrar recebimento');
            }
        });
    },
    
    async editPayable(id) {
        try {
            const payable = await API.accountsPayable.getById(id);
            this.showPayableForm(payable);
        } catch (error) {
            Toast.error('Erro ao carregar conta a pagar');
        }
    },
    
    deletePayable(id) {
        Modal.confirm('Excluir Conta a Pagar', 'Tem certeza que deseja excluir esta conta?', async () => {
            try {
                await API.accountsPayable.delete(id);
                Toast.success('Conta excluída!');
                this.loadPayables();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    async editReceivable(id) {
        try {
            const receivable = await API.accountsReceivable.getById(id);
            this.showReceivableForm(receivable);
        } catch (error) {
            Toast.error('Erro ao carregar conta a receber');
        }
    },
    
    deleteReceivable(id) {
        Modal.confirm('Excluir Conta a Receber', 'Tem certeza que deseja excluir esta conta?', async () => {
            try {
                await API.accountsReceivable.delete(id);
                Toast.success('Conta excluída!');
                this.loadReceivables();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== ORÇAMENTOS ====================
    
    async loadBudgets() {
        try {
            const year = parseInt(document.getElementById('filterBudgetYear')?.value) || Utils.getCurrentYear();
            const month = parseInt(document.getElementById('filterBudgetMonth')?.value) || Utils.getCurrentMonth();
            
            const budgets = await API.budgets.getByMonth(year, month);
            const grid = document.getElementById('budgetsGrid');

            if (budgets && budgets.length > 0) {
                // Banner de alerta: orçamentos em zona crítica (≥90%)
                const critical = budgets.filter(b => (b.percentage || 0) >= 90);
                const banner = critical.length ? `
                    <div class="budget-warning-banner">
                        <i class="fas fa-triangle-exclamation"></i>
                        <strong>${critical.length} orçamento${critical.length > 1 ? 's' : ''}</strong>&nbsp;em zona crítica (≥90% do limite):
                        ${critical.map(b => b.category_name).join(', ')}
                    </div>` : '';
                grid.innerHTML = banner + budgets.map(b => Components.budgetCard(b)).join('');
            } else {
                grid.innerHTML = Components.emptyState('calculator', 'Nenhum orçamento para este período', 'Clique em "Novo Orçamento" para definir limites de gasto');
            }
        } catch (error) {
            Toast.error('Erro ao carregar orçamentos');
        }
    },
    
    showBudgetForm(budget = null) {
        const isEdit = budget !== null;
        const title = isEdit ? 'Editar Orçamento' : 'Novo Orçamento';
        
        const categoriesOptions = this.cache.categories.map(c =>
            `<option value="${c.id}" ${budget?.category_id == c.id ? 'selected' : ''}>${c.name}</option>`
        ).join('');
        
        const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const monthOptions = months.map((m, i) =>
            `<option value="${i+1}" ${(budget?.month ?? Utils.getCurrentMonth()) == i+1 ? 'selected' : ''}>${m}</option>`
        ).join('');
        
        const content = `
            <form id="budgetForm">
                <input type="hidden" name="id" value="${budget?.id || ''}">
                
                <div class="form-group">
                    <label>Categoria *</label>
                    <select name="category_id" class="form-control" required>
                        <option value="">Selecione...</option>
                        ${categoriesOptions}
                    </select>
                </div>
                
                <div class="form-group">
                    <label>Valor Limite *</label>
                    <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required
                        value="${budget?.amount || ''}" placeholder="0,00">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Mês *</label>
                        <select name="month" class="form-control" required>${monthOptions}</select>
                    </div>
                    <div class="form-group">
                        <label>Ano *</label>
                        <input type="number" name="year" class="form-control" required
                            value="${budget?.year || Utils.getCurrentYear()}" min="2020" max="2099">
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Responsável</label>
                    <select name="owner" class="form-control">
                        ${Utils.getOwnerOptions(budget?.owner)}
                    </select>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('budgetForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            data.amount = Utils.parseCurrencyInput(data.amount);
            try {
                if (isEdit) {
                    await API.budgets.update(data);
                    Toast.success('Orçamento atualizado!');
                } else {
                    await API.budgets.create(data);
                    Toast.success('Orçamento criado!');
                }
                Modal.close();
                this.loadBudgets();
            } catch (error) {
                Toast.error('Erro ao salvar orçamento');
            }
        });
    },
    
    async editBudget(id) {
        try {
            const budget = await API.budgets.getById(id);
            this.showBudgetForm(budget);
        } catch (error) {
            Toast.error('Erro ao carregar orçamento');
        }
    },
    
    deleteBudget(id) {
        Modal.confirm('Excluir Orçamento', 'Tem certeza que deseja excluir este orçamento?', async () => {
            try {
                await API.budgets.delete(id);
                Toast.success('Orçamento excluído!');
                this.loadBudgets();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== METAS ====================
    
    async loadGoals() {
        try {
            const status = document.getElementById('filterGoalStatus')?.value || '';
            const goals = await API.goals.getAll(status);
            const grid = document.getElementById('goalsGrid');
            
            if (goals && goals.length > 0) {
                grid.innerHTML = goals.map(g => Components.goalCard(g)).join('');
            } else {
                grid.innerHTML = Components.emptyState('bullseye', 'Nenhuma meta cadastrada', 'Clique em "Nova Meta" para começar a poupar');
            }
        } catch (error) {
            Toast.error('Erro ao carregar metas');
        }
    },
    
    showGoalForm(goal = null) {
        const isEdit = goal !== null;
        const title = isEdit ? 'Editar Meta' : 'Nova Meta Financeira';
        
        const content = `
            <form id="goalForm">
                <input type="hidden" name="id" value="${goal?.id || ''}">
                
                <div class="form-group">
                    <label>Nome *</label>
                    <input type="text" name="name" class="form-control" required
                        value="${goal?.name || ''}" placeholder="Ex: Reserva de emergência">
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Valor Alvo *</label>
                        <input type="text" inputmode="decimal" name="target_amount" class="form-control currency-input" required
                            value="${goal?.target_amount || ''}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label>Valor Atual</label>
                        <input type="text" inputmode="decimal" name="current_amount" class="form-control currency-input"
                            value="${goal?.current_amount || 0}" placeholder="0,00">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Prazo *</label>
                        <input type="date" name="deadline" class="form-control" required
                            value="${goal?.deadline || ''}">
                    </div>
                    <div class="form-group">
                        <label>Prioridade</label>
                        <select name="priority" class="form-control">
                            <option value="low" ${goal?.priority === 'low' ? 'selected' : ''}>Baixa</option>
                            <option value="medium" ${!goal?.priority || goal?.priority === 'medium' ? 'selected' : ''}>Média</option>
                            <option value="high" ${goal?.priority === 'high' ? 'selected' : ''}>Alta</option>
                        </select>
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="owner" class="form-control">
                            ${Utils.getOwnerOptions(goal?.owner)}
                        </select>
                    </div>
                    ${isEdit ? `
                    <div class="form-group">
                        <label>Status</label>
                        <select name="status" class="form-control">
                            <option value="active" ${goal?.status === 'active' ? 'selected' : ''}>Ativa</option>
                            <option value="completed" ${goal?.status === 'completed' ? 'selected' : ''}>Concluída</option>
                            <option value="cancelled" ${goal?.status === 'cancelled' ? 'selected' : ''}>Cancelada</option>
                        </select>
                    </div>` : ''}
                </div>
                
                <div class="form-group">
                    <label>Descrição</label>
                    <textarea name="description" class="form-control" rows="2">${goal?.description || ''}</textarea>
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('goalForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            data.target_amount = Utils.parseCurrencyInput(data.target_amount);
            data.current_amount = Utils.parseCurrencyInput(data.current_amount);
            try {
                if (isEdit) {
                    await API.goals.update(data);
                    Toast.success('Meta atualizada!');
                } else {
                    await API.goals.create(data);
                    Toast.success('Meta criada!');
                }
                Modal.close();
                this.loadGoals();
            } catch (error) {
                Toast.error('Erro ao salvar meta');
            }
        });
    },
    
    addToGoal(id) {
        const content = `
            <form id="addGoalForm">
                <div class="form-group">
                    <label>Valor a Adicionar *</label>
                    <input type="text" inputmode="decimal" name="amount" class="form-control currency-input" required placeholder="0,00">
                </div>
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">Adicionar</button>
                </div>
            </form>
        `;
        Modal.open('Adicionar à Meta', content);
        document.getElementById('addGoalForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                await API.goals.addAmount(id, Utils.parseCurrencyInput(data.amount));
                Toast.success('Valor adicionado à meta!');
                Modal.close();
                this.loadGoals();
            } catch (error) {
                Toast.error('Erro ao adicionar valor');
            }
        });
    },
    
    async editGoal(id) {
        try {
            const goal = await API.goals.getById(id);
            this.showGoalForm(goal);
        } catch (error) {
            Toast.error('Erro ao carregar meta');
        }
    },
    
    deleteGoal(id) {
        Modal.confirm('Excluir Meta', 'Tem certeza que deseja excluir esta meta?', async () => {
            try {
                await API.goals.delete(id);
                Toast.success('Meta excluída!');
                this.loadGoals();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== CONTAS BANCÁRIAS ====================
    
    async loadBankAccounts() {
        try {
            const accounts = await API.bankAccounts.getAll();
            this.cache.bankAccounts = accounts || [];
            const grid = document.getElementById('bankAccountsGrid');
            
            if (accounts && accounts.length > 0) {
                grid.innerHTML = accounts.map(a => Components.bankAccountCard(a)).join('');
            } else {
                grid.innerHTML = Components.emptyState('university', 'Nenhuma conta bancária');
            }
        } catch (error) {
            Toast.error('Erro ao carregar contas bancárias');
        }
    },
    
    showBankAccountForm(account = null, onSaved = null) {
        const isEdit = account !== null;
        const title = isEdit ? 'Editar Conta Bancária' : 'Nova Conta Bancária';
        const isCreditCard = account?.account_type === 'credit_card';
        // Para cartão, o "Saldo Atual" é digitado como o valor positivo da fatura;
        // internamente é guardado negativo (= dívida). Ver ledger-design.
        const balanceDisplayValue = isCreditCard
            ? Math.abs(account?.current_balance ?? 0)
            : (account?.current_balance ?? 0);

        const content = `
            <form id="bankAccountForm">
                <input type="hidden" name="id" value="${account?.id || ''}">

                <div class="form-row">
                    <div class="form-group">
                        <label>Nome da Conta *</label>
                        <input type="text" name="name" class="form-control" required
                            value="${account?.name || ''}" placeholder="Ex: Conta Corrente">
                    </div>
                    <div class="form-group">
                        <label>Banco</label>
                        <input type="text" name="bank_name" class="form-control"
                            value="${account?.bank_name || ''}" placeholder="Ex: Itaú">
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label>Tipo *</label>
                        <select name="account_type" id="accountTypeSelect" class="form-control" required>
                            <option value="checking" ${!account?.account_type || account?.account_type === 'checking' ? 'selected' : ''}>Conta Corrente</option>
                            <option value="savings" ${account?.account_type === 'savings' ? 'selected' : ''}>Poupança</option>
                            <option value="credit_card" ${account?.account_type === 'credit_card' ? 'selected' : ''}>Cartão de Crédito</option>
                            <option value="investment" ${account?.account_type === 'investment' ? 'selected' : ''}>Investimento</option>
                            <option value="cash" ${account?.account_type === 'cash' ? 'selected' : ''}>Dinheiro</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Responsável</label>
                        <select name="owner" class="form-control">
                            ${Utils.getOwnerOptions(account?.owner)}
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label>Saldo Inicial</label>
                        <input type="text" inputmode="decimal" name="initial_balance" class="form-control currency-input" data-allow-negative="true"
                            value="${account?.initial_balance ?? 0}" placeholder="0,00">
                    </div>
                    <div class="form-group">
                        <label id="balanceFieldLabel">${isCreditCard ? 'Valor da Fatura Atual' : 'Saldo Atual'}</label>
                        <input type="text" inputmode="decimal" name="current_balance" id="currentBalanceInput" class="form-control currency-input" data-allow-negative="true"
                            value="${balanceDisplayValue}" placeholder="0,00">
                        <small id="balanceFieldHint" style="color: var(--text-muted); display: ${isCreditCard ? 'block' : 'none'};">Quanto você deve na fatura atual (digite o valor total, ex: 3.432,00)</small>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label>Limite de Crédito</label>
                        <input type="text" inputmode="decimal" name="credit_limit" class="form-control currency-input"
                            value="${account?.credit_limit || ''}" placeholder="Apenas para cartão">
                    </div>
                    <div class="form-group">
                        <label>Dia de Fechamento</label>
                        <input type="number" name="closing_day" class="form-control" min="1" max="31"
                            value="${account?.closing_day || ''}" placeholder="Para cartão">
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label>Dia de Vencimento da Fatura</label>
                        <input type="number" name="due_day" class="form-control" min="1" max="31"
                            value="${account?.due_day || ''}" placeholder="Para cartão">
                    </div>
                    <div class="form-group"></div>
                </div>

                <div class="form-group">
                    <label>Cor</label>
                    <input type="color" name="color" class="form-control" style="height: 50px;"
                        value="${account?.color || '#8b5cf6'}">
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);

        // Alterna o rótulo do "Saldo Atual" para "Valor da Fatura Atual" quando o tipo é cartão
        const typeSelect = document.getElementById('accountTypeSelect');
        const balanceLabel = document.getElementById('balanceFieldLabel');
        const balanceHint = document.getElementById('balanceFieldHint');
        typeSelect.addEventListener('change', () => {
            const nowCreditCard = typeSelect.value === 'credit_card';
            balanceLabel.textContent = nowCreditCard ? 'Valor da Fatura Atual' : 'Saldo Atual';
            balanceHint.style.display = nowCreditCard ? 'block' : 'none';
        });

        document.getElementById('bankAccountForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            data.initial_balance = Utils.parseCurrencyInput(data.initial_balance);
            data.current_balance = Utils.parseCurrencyInput(data.current_balance);
            data.credit_limit = data.credit_limit ? Utils.parseCurrencyInput(data.credit_limit) : '';
            // Cartão de crédito: usuário digita o valor da fatura positivo,
            // internamente guardamos negativo (= dívida). Ver ledger-design.
            if (data.account_type === 'credit_card') {
                data.current_balance = -Math.abs(data.current_balance);
            }
            try {
                if (isEdit) {
                    await API.bankAccounts.update(data);
                    Toast.success('Conta bancária atualizada!');
                } else {
                    await API.bankAccounts.create(data);
                    Toast.success('Conta bancária criada!');
                }
                Modal.close();
                await this.loadBankAccounts();
                await this.loadCacheData();
                if (onSaved) onSaved();
            } catch (error) {
                Toast.error('Erro ao salvar conta bancária');
            }
        });
    },
    
    async editBankAccount(id) {
        try {
            const account = await API.bankAccounts.getById(id);
            this.showBankAccountForm(account);
        } catch (error) {
            Toast.error('Erro ao carregar conta bancária');
        }
    },
    
    deleteBankAccount(id) {
        Modal.confirm('Excluir Conta Bancária', 'Tem certeza que deseja excluir esta conta? (ela será desativada)', async () => {
            try {
                await API.bankAccounts.delete(id);
                Toast.success('Conta bancária excluída!');
                this.loadBankAccounts();
            } catch (error) {
                Toast.error('Erro ao excluir');
            }
        });
    },
    
    // ==================== CATEGORIAS ====================
    
    async loadCategories() {
        try {
            const categories = await API.categories.getAll();
            this.cache.categories = categories || [];
            const grid = document.getElementById('categoriesGrid');
            
            if (categories && categories.length > 0) {
                grid.innerHTML = categories.map(c => Components.categoryCard(c)).join('');
            } else {
                grid.innerHTML = Components.emptyState('tags', 'Nenhuma categoria');
            }
        } catch (error) {
            Toast.error('Erro ao carregar categorias');
        }
    },
    
    showCategoryForm(category = null) {
        const isEdit = category !== null;
        const title = isEdit ? 'Editar Categoria' : 'Nova Categoria';

        const content = `
            <form id="categoryForm">
                <input type="hidden" name="id" value="${category?.id || ''}">

                <div class="form-group">
                    <label>Nome *</label>
                    <input type="text" name="name" class="form-control" required
                        value="${category?.name || ''}" placeholder="Ex: Alimentação">
                </div>

                <div class="form-group">
                    <label>Cor</label>
                    <input type="color" name="color" class="form-control" style="height: 50px;"
                        value="${category?.color || '#8b5cf6'}">
                </div>
                
                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;
        
        Modal.open(title, content);
        
        document.getElementById('categoryForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());
            
            try {
                if (isEdit) {
                    await API.categories.update(data);
                    Toast.success('Categoria atualizada!');
                } else {
                    await API.categories.create(data);
                    Toast.success('Categoria criada!');
                }
                Modal.close();
                this.loadCategories();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao salvar categoria');
            }
        });
    },
    
    async editCategory(id) {
        try {
            const category = await API.categories.getById(id);
            this.showCategoryForm(category);
        } catch (error) {
            Toast.error('Erro');
        }
    },
    
    deleteCategory(id) {
        Modal.confirm('Excluir', 'Tem certeza?', async () => {
            try {
                await API.categories.delete(id);
                Toast.success('Excluída!');
                this.loadCategories();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro');
            }
        });
    },

    // ==================== PESSOAS (responsáveis) ====================

    async loadPeople() {
        try {
            const people = await API.people.getAll();
            this.cache.people = people || [];
            Utils.setOwners(this.cache.people);
            const grid = document.getElementById('peopleGrid');
            if (!grid) return;
            grid.innerHTML = (people && people.length)
                ? people.map(p => Components.personCard(p)).join('')
                : Components.emptyState('users', 'Nenhuma pessoa cadastrada');
        } catch (error) {
            if (error.isAuthError) return;
            Toast.error('Erro ao carregar pessoas');
        }
    },

    showPersonForm(person = null) {
        const isEdit = person !== null;
        const title = isEdit ? 'Editar Pessoa' : 'Nova Pessoa';

        const content = `
            <form id="personForm">
                <input type="hidden" name="id" value="${person?.id || ''}">

                <div class="form-group">
                    <label>Nome *</label>
                    <input type="text" name="name" class="form-control" required
                        value="${person?.name || ''}" placeholder="Ex: João">
                </div>

                <div class="form-group">
                    <label>Cor</label>
                    <input type="color" name="color" class="form-control" style="height: 50px;"
                        value="${person?.color || '#6366f1'}">
                </div>

                <div class="modal-footer" style="border: none; padding: 24px 0 0 0;">
                    <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
                </div>
            </form>
        `;

        Modal.open(title, content);

        document.getElementById('personForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target).entries());
            try {
                if (isEdit) {
                    await API.people.update(data);
                    Toast.success('Pessoa atualizada!');
                } else {
                    await API.people.create(data);
                    Toast.success('Pessoa criada!');
                }
                Modal.close();
                this.loadPeople();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao salvar pessoa');
            }
        });
    },

    async editPerson(id) {
        try {
            const person = await API.people.getById(id);
            this.showPersonForm(person);
        } catch (error) {
            Toast.error('Erro ao carregar pessoa');
        }
    },

    deletePerson(id) {
        Modal.confirm('Remover Pessoa', 'A pessoa sai da lista de responsáveis. Os lançamentos antigos com ela são preservados. Confirma?', async () => {
            try {
                await API.people.delete(id);
                Toast.success('Pessoa removida!');
                this.loadPeople();
                this.loadCacheData();
            } catch (error) {
                Toast.error('Erro ao remover');
            }
        });
    },

    // ==================== HISTÓRICO MENSAL ====================

    _historyData: [],

    async loadHistory() {
        const listEl = document.getElementById('historyList');
        if (!listEl) return;
        listEl.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

        try {
            this._historyData = this._dedupeHistory(await API.monthlyHistory.getAll());
            await this._backfillMissingHistory();
            this._populateHistoryYearFilter();
            this.renderHistoryList();
        } catch (error) {
            if (error.isAuthError) return;
            listEl.innerHTML = `<div class="empty-state">
                <i class="fas fa-history"></i>
                <p>Histórico ainda não disponível. Execute o script <strong>database/add_monthly_history.sql</strong> no phpMyAdmin.</p>
            </div>`;
        }
    },

    // Proteção contra registros duplicados de um mesmo mês (ex: banco sem a
    // chave única ainda — ver database/fix_monthly_history_duplicates.sql).
    // Mantém sempre o registro de maior id (o mais recente) por (ano, mês).
    _dedupeHistory(rows) {
        const byPeriod = new Map();
        (rows || []).forEach(h => {
            const key = `${h.year}-${h.month}`;
            const current = byPeriod.get(key);
            if (!current || Number(h.id) > Number(current.id)) {
                byPeriod.set(key, h);
            }
        });
        return [...byPeriod.values()].sort((a, b) => (b.year - a.year) || (b.month - a.month));
    },

    // Cria automaticamente o snapshot dos meses que já têm transações lançadas
    // mas que ainda não foram registrados em monthly_history
    async _backfillMissingHistory() {
        let months;
        try {
            months = await API.monthlyHistory.availableMonths();
        } catch {
            return;
        }
        if (!Array.isArray(months) || !months.length) return;

        const existing = new Set(this._historyData.map(h => `${h.year}-${h.month}`));
        const missing = months.filter(m => !existing.has(`${m.year}-${m.month}`));
        if (!missing.length) return;

        const snapshots = await Promise.allSettled(
            missing.map(m => API.monthlyHistory.snapshot(m.year, m.month))
        );
        snapshots.forEach(r => {
            if (r.status === 'fulfilled' && r.value) this._historyData.push(r.value);
        });
        this._historyData.sort((a, b) => (b.year - a.year) || (b.month - a.month));
    },

    _populateHistoryYearFilter() {
        const sel = document.getElementById('historyFilterYear');
        if (!sel) return;
        const years = [...new Set(this._historyData.map(h => h.year))].sort((a, b) => b - a);
        sel.innerHTML = '<option value="">Todos os anos</option>';
        years.forEach(y => { sel.innerHTML += `<option value="${y}">${y}</option>`; });
    },

    renderHistoryList() {
        const listEl = document.getElementById('historyList');
        if (!listEl) return;

        const yearFilter = document.getElementById('historyFilterYear')?.value;
        const data = yearFilter
            ? this._historyData.filter(h => String(h.year) === yearFilter)
            : this._historyData;

        if (!data.length) {
            listEl.innerHTML = `<div class="empty-state">
                <i class="fas fa-history"></i>
                <p>Nenhum histórico registrado ainda.</p>
                <p style="font-size:0.85rem;color:var(--text-muted)">Clique em "Registrar mês atual" para criar o primeiro snapshot.</p>
            </div>`;
            return;
        }

        listEl.innerHTML = data.map(h => this._historyCard(h)).join('');
    },

    _historyCard(h) {
        const months = ['','Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const monthName = months[parseInt(h.month)] || h.month;
        const balanceClass = parseFloat(h.balance) >= 0 ? 'income' : 'expense';
        const catInfo = h.top_expense_category
            ? `<div class="history-meta-item"><i class="fas fa-arrow-trend-down"></i> Maior gasto: <strong>${h.top_expense_category}</strong></div>`
            : '';
        const notesHtml = h.notes
            ? `<div class="history-notes"><i class="fas fa-sticky-note"></i> ${h.notes}</div>`
            : '';
        const createdAt = h.updated_at
            ? new Date(h.updated_at).toLocaleDateString('pt-BR')
            : new Date(h.created_at).toLocaleDateString('pt-BR');

        return `
        <div class="history-card fade-in" data-id="${h.id}">
            <div class="history-card-header">
                <div>
                    <h3 class="history-month">${monthName} ${h.year}</h3>
                    <span class="history-timestamp">Registrado em ${createdAt}</span>
                </div>
                <div class="card-actions">
                    <button onclick="App.editHistoryNotes('${h.id}')" title="Editar notas"><i class="fas fa-sticky-note"></i></button>
                    <button onclick="App.snapshotRefresh('${h.id}', '${h.year}', '${h.month}')" title="Atualizar dados"><i class="fas fa-sync-alt"></i></button>
                    <button onclick="App.deleteHistory('${h.id}')" title="Excluir" style="color:var(--danger)"><i class="fas fa-trash"></i></button>
                </div>
            </div>
            <div class="history-values">
                <div class="history-value-item">
                    <label>Receitas</label>
                    <span class="income">+${Utils.formatCurrency(h.total_income)}</span>
                </div>
                <div class="history-value-item">
                    <label>Despesas</label>
                    <span class="expense">-${Utils.formatCurrency(h.total_expenses)}</span>
                </div>
                <div class="history-value-item">
                    <label>Saldo do Mês</label>
                    <span class="${balanceClass} bold">${Utils.formatCurrency(h.balance)}</span>
                </div>
                <div class="history-value-item">
                    <label>Saldo Bancário</label>
                    <span>${Utils.formatCurrency(h.bank_balance)}</span>
                </div>
            </div>
            ${catInfo}
            ${notesHtml}
        </div>`;
    },

    async snapshotCurrentMonth() {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        try {
            const result = await API.monthlyHistory.snapshot(year, month);
            Toast.success('Snapshot do mês atual registrado!');
            this._historyData = this._historyData.filter(h => !(h.year == year && h.month == month));
            this._historyData.unshift(result);
            this._populateHistoryYearFilter();
            this.renderHistoryList();
        } catch (error) {
            if (error.isAuthError) return;
            Toast.error('Erro ao registrar snapshot: ' + (error.message || ''));
        }
    },

    async snapshotRefresh(id, year, month) {
        try {
            const result = await API.monthlyHistory.snapshot(parseInt(year), parseInt(month));
            Toast.success('Snapshot atualizado!');
            this._historyData = this._historyData.map(h => (h.id == id ? result : h));
            this.renderHistoryList();
        } catch (error) {
            if (error.isAuthError) return;
            Toast.error('Erro ao atualizar: ' + (error.message || ''));
        }
    },

    async editHistoryNotes(id) {
        const item = this._historyData.find(h => h.id == id);
        const months = ['','Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const title = item ? `Notas — ${months[item.month]} ${item.year}` : 'Notas';

        Modal.open(title, `
            <div class="form-group">
                <label>Observações do mês</label>
                <textarea id="historyNotesInput" class="form-control" rows="4" placeholder="Ex: Mês de férias, gasto extra no cartão...">${item?.notes || ''}</textarea>
            </div>
            <div class="modal-footer" style="border:none;padding:16px 0 0;">
                <button class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                <button class="btn btn-primary" onclick="App._saveHistoryNotes('${id}')">Salvar</button>
            </div>
        `);
    },

    async _saveHistoryNotes(id) {
        const notes = document.getElementById('historyNotesInput')?.value || '';
        try {
            await API.monthlyHistory.updateNotes(id, notes);
            Toast.success('Notas salvas!');
            Modal.close();
            this._historyData = this._historyData.map(h => h.id == id ? { ...h, notes } : h);
            this.renderHistoryList();
        } catch (error) {
            if (error.isAuthError) return;
            Toast.error('Erro ao salvar notas');
        }
    },

    deleteHistory(id) {
        Modal.confirm('Excluir histórico', 'Tem certeza que deseja remover este registro mensal?', async () => {
            try {
                await API.monthlyHistory.delete(id);
                Toast.success('Histórico removido!');
                this._historyData = this._historyData.filter(h => h.id != id);
                this._populateHistoryYearFilter();
                this.renderHistoryList();
            } catch (error) {
                if (error.isAuthError) return;
                Toast.error('Erro ao remover');
            }
        });
    },

    async checkAutoSnapshot() {
        // Só verifica uma vez por mês (armazenado em localStorage)
        const now = new Date();
        const currentPeriod = `${now.getFullYear()}-${now.getMonth() + 1}`;
        const lastChecked = localStorage.getItem('fincontrol_auto_snapshot');
        if (lastChecked === currentPeriod) return;

        // Mês anterior
        const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const prevYear  = prevDate.getFullYear();
        const prevMonth = prevDate.getMonth() + 1;

        try {
            await API.monthlyHistory.getByMonth(prevYear, prevMonth);
            // Já existe — apenas marca como verificado
            localStorage.setItem('fincontrol_auto_snapshot', currentPeriod);
        } catch (e) {
            if (e.isAuthError) return;
            if (e.message?.includes('não encontrado') || e.message?.includes('404')) {
                // Não existe ainda — cria automaticamente
                try {
                    await API.monthlyHistory.snapshot(prevYear, prevMonth);
                    localStorage.setItem('fincontrol_auto_snapshot', currentPeriod);
                    const months = ['','Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
                    Toast.success(`Histórico de ${months[prevMonth]}/${prevYear} registrado automaticamente`);
                } catch {
                    // Tabela ainda não criada — silencioso
                }
            }
        }
    }
};

// Necessario para handlers inline (onclick="App.*")
window.App = App;

// Init (a tela de login decide quando chamar App.init(), ver js/auth.js)
document.addEventListener('DOMContentLoaded', () => Auth.boot());
