/**
 * Relatórios — FinControl Pro
 * Requer Chart.js (carregado via CDN no index.html)
 */

const RCOLORS_EXP = [
    '#ef4444','#f97316','#f59e0b','#8b5cf6','#ec4899',
    '#6366f1','#06b6d4','#14b8a6','#84cc16','#a855f7'
];
const RCOLORS_INC = [
    '#10b981','#2563eb','#06b6d4','#14b8a6','#6366f1',
    '#8b5cf6','#f59e0b','#f97316','#84cc16','#a855f7'
];

const MONTH_SHORT = ['','Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MONTH_FULL  = ['','Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                        'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const Reports = {
    _charts: {},
    _monthData: null,
    _trendData: null,
    _eventsReady: false,

    _state: {
        year:        new Date().getFullYear(),
        month:       new Date().getMonth() + 1,
        trendMonths: 6,
    },

    // ── Entrada ──────────────────────────────────────────────────────

    async load() {
        this._buildFilters();
        if (!this._eventsReady) {
            this._bindEvents();
            this._eventsReady = true;
        }
        await this._fetchAll();
    },

    // ── Filtros ──────────────────────────────────────────────────────

    _buildFilters() {
        // Year options (current – 4)
        const ySel = document.getElementById('reportYear');
        if (ySel) {
            const cy = new Date().getFullYear();
            ySel.innerHTML = '';
            for (let y = cy; y >= cy - 4; y--) {
                ySel.innerHTML += `<option value="${y}"${y === this._state.year ? ' selected' : ''}>${y}</option>`;
            }
        }
        // Month options
        const mSel = document.getElementById('reportMonth');
        if (mSel) {
            mSel.innerHTML = MONTH_FULL.slice(1).map((n, i) =>
                `<option value="${i+1}"${(i+1) === this._state.month ? ' selected' : ''}>${n}</option>`
            ).join('');
        }
        this._syncPeriodLabel();
    },

    _syncPeriodLabel() {
        const el = document.getElementById('reportPeriodLabel');
        if (el) el.textContent = `${MONTH_FULL[this._state.month]} ${this._state.year}`;

        // Botão "Hoje": some se já estiver no mês atual
        const now = new Date();
        const isNow = this._state.year === now.getFullYear() && this._state.month === now.getMonth() + 1;
        document.getElementById('reportGoToday')?.classList.toggle('hidden', isNow);
    },

    _syncSelectValues() {
        const m = document.getElementById('reportMonth');
        const y = document.getElementById('reportYear');
        if (m) m.value = this._state.month;
        if (y) y.value = this._state.year;
        this._syncPeriodLabel();
    },

    _bindEvents() {
        document.getElementById('reportMonth')?.addEventListener('change', e => {
            this._state.month = +e.target.value;
            this._syncPeriodLabel();
            this._fetchAll();
        });
        document.getElementById('reportYear')?.addEventListener('change', e => {
            this._state.year = +e.target.value;
            this._syncPeriodLabel();
            this._fetchAll();
        });
        document.getElementById('reportPrevMonth')?.addEventListener('click', () => {
            this._state.month--;
            if (this._state.month < 1) { this._state.month = 12; this._state.year--; }
            this._syncSelectValues();
            this._fetchAll();
        });
        document.getElementById('reportNextMonth')?.addEventListener('click', () => {
            this._state.month++;
            if (this._state.month > 12) { this._state.month = 1; this._state.year++; }
            this._syncSelectValues();
            this._fetchAll();
        });
        document.getElementById('reportGoToday')?.addEventListener('click', () => {
            const now = new Date();
            this._state.year = now.getFullYear();
            this._state.month = now.getMonth() + 1;
            this._syncSelectValues();
            this._fetchAll();
        });
        document.querySelectorAll('[data-trend-months]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-trend-months]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this._state.trendMonths = +btn.dataset.trendMonths;
                this._fetchTrend();
            });
        });
    },

    // ── Fetch ────────────────────────────────────────────────────────

    async _fetchAll() {
        this._setLoading(true);
        // Busca independente: uma falha (ex.: tendência) não pode zerar o resto da página
        const [monthlyRes, trendRes] = await Promise.allSettled([
            API.reports.monthly(this._state.year, this._state.month),
            API.reports.trend(this._state.year, this._state.month, this._state.trendMonths),
        ]);

        if (monthlyRes.status === 'fulfilled') {
            this._monthData = monthlyRes.value;
        } else if (monthlyRes.reason?.isAuthError) {
            this._setLoading(false);
            return;
        } else {
            console.error('[Reports] Erro ao carregar mês:', monthlyRes.reason);
        }

        if (trendRes.status === 'fulfilled') {
            this._trendData = trendRes.value;
        } else if (!trendRes.reason?.isAuthError) {
            console.error('[Reports] Erro ao carregar tendência:', trendRes.reason);
        }

        this._renderAll();
        this._setLoading(false);
    },

    async _fetchTrend() {
        try {
            this._trendData = await API.reports.trend(this._state.year, this._state.month, this._state.trendMonths);
            this._renderTrend();
        } catch (e) {
            if (e.isAuthError) return;
        }
    },

    // ── Tema ─────────────────────────────────────────────────────────

    _themeColors() {
        const css = (n, fallback) => {
            const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
            return v || fallback;
        };
        return {
            cardBg:    css('--bg-card', '#ffffff'),
            gridColor: css('--chart-grid', 'rgba(0,0,0,0.05)'),
            textColor: css('--chart-text', '#54627d'),
        };
    },

    // Redesenha os gráficos quando o tema muda
    refreshTheme() {
        if (this._monthData && this._trendData) this._renderAll();
    },

    // ── Render ───────────────────────────────────────────────────────

    _renderAll() {
        const safe = (fn) => { try { fn.call(this); } catch (e) { console.error('[Reports] render falhou:', e); } };

        if (this._monthData) {
            safe(this._renderSummary);
            safe(this._renderProjection);
            safe(this._renderExpensesDonut);
            safe(this._renderIncomeDonut);
            safe(this._renderBudget);
            safe(this._renderTopExpenses);
            safe(this._renderCategoryBreakdown);
        } else {
            // Nenhum dado retornou do servidor para este período
            const summEl = document.getElementById('reportSummaryCards');
            if (summEl) summEl.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <i class="fas fa-inbox"></i>
                    <p>Não há dados para este período</p>
                    <p class="empty-state-sub">Tente selecionar outro mês ou adicione lançamentos</p>
                </div>`;
        }
        safe(this._renderTrend);
    },

    _renderProjection() {
        const p  = this._monthData.projection;
        const el = document.getElementById('reportProjection');
        if (!el) return;
        if (!p) {
            el.innerHTML = `<div class="rpt-empty"><i class="fas fa-wand-magic-sparkles"></i><p>Sem dados de projeção para este mês</p><span>A projeção aparece quando há contas a pagar/receber pendentes</span></div>`;
            return;
        }

        const projClass = p.projected >= 0 ? 'income' : 'expense';
        el.innerHTML = `
            <div class="rpt-proj-item">
                <span class="rpt-proj-label">Saldo atual em contas</span>
                <span class="rpt-proj-value">${Utils.formatCurrency(p.current_balance)}</span>
            </div>
            <span class="rpt-proj-op">+</span>
            <div class="rpt-proj-item">
                <span class="rpt-proj-label">A receber (pendente)</span>
                <span class="rpt-proj-value income">${Utils.formatCurrency(p.to_receive)}</span>
            </div>
            <span class="rpt-proj-op">−</span>
            <div class="rpt-proj-item">
                <span class="rpt-proj-label">A pagar (pendente)</span>
                <span class="rpt-proj-value expense">${Utils.formatCurrency(p.to_pay)}</span>
            </div>
            <span class="rpt-proj-op">=</span>
            <div class="rpt-proj-item rpt-proj-total">
                <span class="rpt-proj-label">Saldo projetado</span>
                <span class="rpt-proj-value ${projClass}">${Utils.formatCurrency(p.projected)}</span>
            </div>
        `;
    },

    _renderBudget() {
        const data = this._monthData.budgetVsActual || [];
        const el   = document.getElementById('reportBudget');
        if (!el) return;

        if (!data.length) {
            el.innerHTML = `<div class="rpt-empty"><i class="fas fa-bullseye"></i><p>Nenhum orçamento definido para este mês</p></div>`;
            return;
        }

        el.innerHTML = data.map(b => {
            const pct = Math.min(b.pct, 100);
            const color = b.over ? 'var(--danger)' : (b.pct >= 80 ? 'var(--warning)' : 'var(--success)');
            return `
                <div class="rpt-budget-row">
                    <div class="rpt-budget-head">
                        <span class="rpt-budget-name">${b.name}</span>
                        <span class="rpt-budget-nums">
                            ${Utils.formatCurrency(b.spent)} <span class="rpt-budget-of">/ ${Utils.formatCurrency(b.budget)}</span>
                            <span class="rpt-budget-pct" style="color:${color}">${b.pct}%</span>
                        </span>
                    </div>
                    <div class="rpt-bar-track">
                        <div class="rpt-bar-fill" style="width:${pct}%;background:${color}"></div>
                    </div>
                    ${b.over ? `<span class="rpt-budget-over">Estourou ${Utils.formatCurrency(b.spent - b.budget)}</span>` : ''}
                </div>
            `;
        }).join('');
    },

    _renderSummary() {
        const s  = this._monthData.summary;
        const el = document.getElementById('reportSummaryCards');
        if (!el) return;

        const balClass  = s.balance >= 0 ? 'income' : 'expense';
        const rateClass = s.savings_rate >= 0 ? 'income' : 'expense';
        const rateSign  = s.savings_rate >= 0 ? '+' : '';

        el.innerHTML = `
            <div class="summary-card">
                <div class="label">Receitas do Mês</div>
                <div class="value income">${Utils.formatCurrency(s.income)}</div>
            </div>
            <div class="summary-card">
                <div class="label">Despesas do Mês</div>
                <div class="value expense">${Utils.formatCurrency(s.expenses)}</div>
            </div>
            <div class="summary-card">
                <div class="label">Saldo do Mês</div>
                <div class="value ${balClass}">${Utils.formatCurrency(s.balance)}</div>
            </div>
            <div class="summary-card">
                <div class="label">Taxa de Economia</div>
                <div class="value ${rateClass}">${rateSign}${s.savings_rate}%</div>
            </div>
        `;
    },

    _renderExpensesDonut() {
        const data    = this._monthData.expensesByCategory || [];
        const canvas  = document.getElementById('chartExpensesByCategory');
        const emptyEl = document.getElementById('expensesDonutEmpty');
        const legendEl = document.getElementById('legendExpenses');

        this._destroyCanvas('expCat', canvas);

        if (!data.length) {
            if (canvas)  canvas.style.display  = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            if (legendEl) legendEl.innerHTML   = '';
            return;
        }
        if (canvas)  canvas.style.display  = 'block';
        if (emptyEl) emptyEl.style.display = 'none';

        const colors = data.map((d, i) => d.color || RCOLORS_EXP[i % RCOLORS_EXP.length]);
        const tc = this._themeColors();

        this._charts.expCat = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: data.map(d => d.name),
                datasets: [{
                    data: data.map(d => d.total),
                    backgroundColor: colors,
                    borderColor: tc.cardBg,
                    borderWidth: 3,
                    hoverOffset: 8,
                }],
            },
            options: {
                cutout: '68%',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: ctx => ` ${data[ctx.dataIndex].name}: ${Utils.formatCurrency(data[ctx.dataIndex].total)} (${data[ctx.dataIndex].pct}%)`,
                        },
                    },
                },
            },
        });

        if (legendEl) {
            legendEl.innerHTML = data.map((d, i) => `
                <div class="rpt-legend-item">
                    <span class="rpt-legend-dot" style="background:${colors[i]}"></span>
                    <span class="rpt-legend-name">${d.name}</span>
                    <span class="rpt-legend-pct">${d.pct}%</span>
                    <span class="rpt-legend-val">${Utils.formatCurrency(d.total)}</span>
                </div>
            `).join('');
        }
    },

    _renderIncomeDonut() {
        const data    = this._monthData.incomeByCategory || [];
        const canvas  = document.getElementById('chartIncomeByCategory');
        const emptyEl = document.getElementById('incomeDonutEmpty');
        const legendEl = document.getElementById('legendIncome');

        this._destroyCanvas('incCat', canvas);

        if (!data.length) {
            if (canvas)  canvas.style.display  = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            if (legendEl) legendEl.innerHTML   = '';
            return;
        }
        if (canvas)  canvas.style.display  = 'block';
        if (emptyEl) emptyEl.style.display = 'none';

        const colors = data.map((d, i) => d.color || RCOLORS_INC[i % RCOLORS_INC.length]);
        const tc = this._themeColors();

        this._charts.incCat = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: data.map(d => d.name),
                datasets: [{
                    data: data.map(d => d.total),
                    backgroundColor: colors,
                    borderColor: tc.cardBg,
                    borderWidth: 3,
                    hoverOffset: 8,
                }],
            },
            options: {
                cutout: '68%',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: ctx => ` ${data[ctx.dataIndex].name}: ${Utils.formatCurrency(data[ctx.dataIndex].total)} (${data[ctx.dataIndex].pct}%)`,
                        },
                    },
                },
            },
        });

        if (legendEl) {
            legendEl.innerHTML = data.map((d, i) => `
                <div class="rpt-legend-item">
                    <span class="rpt-legend-dot" style="background:${colors[i]}"></span>
                    <span class="rpt-legend-name">${d.name}</span>
                    <span class="rpt-legend-pct">${d.pct}%</span>
                    <span class="rpt-legend-val">${Utils.formatCurrency(d.total)}</span>
                </div>
            `).join('');
        }
    },

    _renderTrend() {
        const data    = this._trendData;
        const canvas  = document.getElementById('chartMonthlyTrend');
        const emptyEl = document.getElementById('trendChartEmpty');
        if (!canvas) return;

        this._destroyCanvas('trend', canvas);

        const hasData = data && data.length && data.some(d => d.income || d.expenses);
        if (!hasData) {
            if (canvas) canvas.style.display = 'none';
            if (emptyEl) emptyEl.style.display = 'flex';
            return;
        }
        if (canvas) canvas.style.display = 'block';
        if (emptyEl) emptyEl.style.display = 'none';

        const tc = this._themeColors();
        const labels = data.map(d => `${MONTH_SHORT[d.month]}/${String(d.year).slice(2)}`);
        const fmtShort = v => {
            const a = Math.abs(v);
            if (a >= 1000000) return `R$${(v/1000000).toFixed(1)}M`;
            if (a >= 1000)    return `R$${(v/1000).toFixed(1)}k`;
            return `R$${v.toFixed(0)}`;
        };

        this._charts.trend = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'Receitas',
                        data: data.map(d => d.income),
                        backgroundColor: 'rgba(16,185,129,0.75)',
                        borderColor: '#10b981',
                        borderWidth: 1.5,
                        borderRadius: 6,
                        order: 2,
                    },
                    {
                        label: 'Despesas',
                        data: data.map(d => d.expenses),
                        backgroundColor: 'rgba(239,68,68,0.75)',
                        borderColor: '#ef4444',
                        borderWidth: 1.5,
                        borderRadius: 6,
                        order: 2,
                    },
                    {
                        label: 'Saldo',
                        type: 'line',
                        data: data.map(d => d.balance),
                        borderColor: '#6d76d6',
                        backgroundColor: 'rgba(109,118,214,0.08)',
                        borderWidth: 2.5,
                        pointRadius: 5,
                        pointBackgroundColor: '#6d76d6',
                        fill: true,
                        tension: 0.35,
                        order: 1,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { usePointStyle: true, boxWidth: 9, font: { size: 12 }, color: tc.textColor },
                    },
                    tooltip: {
                        callbacks: {
                            label: ctx => ` ${ctx.dataset.label}: ${Utils.formatCurrency(ctx.raw)}`,
                        },
                    },
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: tc.gridColor },
                        ticks: { callback: fmtShort, font: { size: 11 }, color: tc.textColor },
                    },
                    x: {
                        grid: { display: false },
                        ticks: { font: { size: 11 }, color: tc.textColor },
                    },
                },
            },
        });
    },

    _renderTopExpenses() {
        const data = this._monthData.topExpenses || [];
        const el   = document.getElementById('reportTopExpenses');
        if (!el) return;

        if (!data.length) {
            el.innerHTML = `<div class="rpt-empty"><i class="fas fa-receipt"></i><p>Nenhum gasto registrado neste mês</p></div>`;
            return;
        }

        el.innerHTML = data.map((t, i) => `
            <div class="rpt-top-item">
                <span class="rpt-top-rank">#${i + 1}</span>
                <div class="rpt-top-meta">
                    <span class="rpt-top-icon" style="background:${t.category_color || '#6366f1'}"></span>
                    <div>
                        <div class="rpt-top-desc">${t.description}</div>
                        <div class="rpt-top-cat">${t.category_name} · ${Utils.formatDate(t.date)}</div>
                    </div>
                </div>
                <span class="rpt-top-amount">${Utils.formatCurrency(t.amount)}</span>
            </div>
        `).join('');
    },

    _renderCategoryBreakdown() {
        const data = this._monthData.expensesByCategory || [];
        const el   = document.getElementById('reportCategoryBreakdown');
        if (!el) return;

        if (!data.length) {
            el.innerHTML = `<div class="rpt-empty"><i class="fas fa-tags"></i><p>Nenhuma categoria com gasto</p></div>`;
            return;
        }

        const max = Math.max(...data.map(d => d.total), 1);

        el.innerHTML = data.map((d, i) => {
            const color = d.color || RCOLORS_EXP[i % RCOLORS_EXP.length];
            const pct   = Math.round((d.total / max) * 100);
            return `
                <div class="rpt-cat-row">
                    <div class="rpt-cat-info">
                        <span class="rpt-cat-name">${d.name}</span>
                        <span class="rpt-cat-pct">${d.pct}%</span>
                    </div>
                    <div class="rpt-bar-track">
                        <div class="rpt-bar-fill" style="width:${pct}%;background:${color}"></div>
                    </div>
                    <span class="rpt-cat-amount">${Utils.formatCurrency(d.total)}</span>
                </div>
            `;
        }).join('');
    },

    // ── Helpers ──────────────────────────────────────────────────────

    _destroyChart(key) {
        if (this._charts[key]) {
            this._charts[key].destroy();
            this._charts[key] = null;
        }
    },

    // Destrói tanto o chart rastreado quanto QUALQUER instância presa ao canvas.
    // Evita o erro "Canvas is already in use" do Chart.js, que aborta o render.
    _destroyCanvas(key, canvas) {
        this._destroyChart(key);
        if (canvas && typeof Chart !== 'undefined' && Chart.getChart) {
            const existing = Chart.getChart(canvas);
            if (existing) existing.destroy();
        }
    },

    _setLoading(on) {
        const el = document.getElementById('reportLoadingOverlay');
        if (el) el.style.display = on ? 'flex' : 'none';
    },
};

window.Reports = Reports;
