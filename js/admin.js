/**
 * Painel do Administrador — página avulsa (admin.html).
 * Controle geral de usuários, assinaturas pendentes e auditoria.
 */

const STATUS_LABELS = {
    trial: 'Trial',
    ativo: 'Ativo',
    expirado: 'Expirado',
    recusado: 'Recusado',
    aguardando_confirmacao: 'Aguardando',
};

const STATUS_BADGE_CLASS = {
    trial: 'due-soon',
    ativo: 'paid',
    expirado: 'overdue',
    recusado: 'overdue',
    aguardando_confirmacao: 'due-soon',
};

function statusBadge(status) {
    const cls = STATUS_BADGE_CLASS[status] || 'due-soon';
    const label = STATUS_LABELS[status] || status;
    return `<span class="status-badge ${cls}">${label}</span>`;
}

function fmtDate(dt) {
    if (!dt) return '-';
    return new Date(dt.replace(' ', 'T')).toLocaleDateString('pt-BR');
}

function fmtDateTime(dt) {
    if (!dt) return '-';
    return new Date(dt.replace(' ', 'T')).toLocaleString('pt-BR');
}

const AdminPanel = {
    _signupsChart: null,

    async init() {
        Toast.init();
        Modal.init();
        this._setupTheme();
        this._setupTabs();

        try {
            const me = await API.auth.me();
            if (!me.subscription?.isAdmin) {
                this._denyAccess('Sua conta não tem permissão de administrador.');
                return;
            }
        } catch {
            this._denyAccess('Você precisa estar logado no sistema para acessar esta área.');
            return;
        }

        document.getElementById('adminGate').style.display = 'none';
        document.getElementById('adminApp').style.display = 'block';

        this.loadOverview();
    },

    _denyAccess(message) {
        document.getElementById('adminGateSpinner').style.display = 'none';
        document.getElementById('adminGateText').textContent = message;
        document.getElementById('adminGateMessage').style.display = 'block';
    },

    _setupTheme() {
        const btn = document.getElementById('adminThemeToggle');
        btn?.addEventListener('click', () => {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const next = isDark ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem('fincontrol_theme', next); } catch {}
        });
    },

    _setupTabs() {
        document.querySelectorAll('.admin-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');

                const loaders = { pending: () => this.loadPending(), users: () => this.loadUsers(), audit: () => this.loadAudit() };
                loaders[tab.dataset.tab]?.();
            });
        });
    },

    // ==================== VISÃO GERAL ====================

    async loadOverview() {
        try {
            const data = await API.admin.overview();

            document.getElementById('overviewCards').innerHTML = `
                <div class="summary-card"><div class="label">Total de Usuários</div><div class="value">${data.totalUsers}</div></div>
                <div class="summary-card"><div class="label">Em Trial</div><div class="value" style="color:var(--warning)">${data.byStatus.trial || 0}</div></div>
                <div class="summary-card"><div class="label">Assinaturas Ativas</div><div class="value income">${data.byStatus.ativo || 0}</div></div>
                <div class="summary-card"><div class="label">Pendentes de Revisão</div><div class="value" style="color:var(--primary)">${data.pendingReviews}</div></div>
                <div class="summary-card"><div class="label">Receita Mensal Estimada</div><div class="value income">${Utils.formatCurrency(data.estimatedMrr)}</div></div>
            `;

            const pendingBadge = document.getElementById('pendingBadge');
            if (data.pendingReviews > 0) {
                pendingBadge.style.display = 'inline-block';
                pendingBadge.textContent = data.pendingReviews;
            } else {
                pendingBadge.style.display = 'none';
            }

            document.getElementById('statusBreakdown').innerHTML = Object.entries(data.byStatus).map(([status, count]) => `
                <div class="dash-ov-row">
                    <span class="dash-ov-label">${statusBadge(status)}</span>
                    <span class="dash-ov-value">${count}</span>
                </div>
            `).join('');

            document.getElementById('recentUsersBody').innerHTML = data.recentUsers.length
                ? data.recentUsers.map(u => `
                    <tr>
                        <td>${u.name}</td>
                        <td>${u.email}</td>
                        <td>${statusBadge(u.subscription_status)}</td>
                        <td>${fmtDateTime(u.created_at)}</td>
                    </tr>
                `).join('')
                : `<tr><td colspan="4" class="loading">Nenhum usuário ainda</td></tr>`;

            this._renderSignupsChart(data.signupsByDay);
        } catch (error) {
            Toast.error(error.message || 'Erro ao carregar visão geral');
        }
    },

    _renderSignupsChart(rows) {
        const canvas = document.getElementById('signupsChart');
        if (!canvas || typeof Chart === 'undefined') return;
        if (this._signupsChart) { this._signupsChart.destroy(); this._signupsChart = null; }

        // Preenche os 14 dias corridos, mesmo os sem cadastro (barra zerada)
        const byDay = new Map((rows || []).map(r => [r.day, parseInt(r.n, 10)]));
        const labels = [];
        const values = [];
        for (let i = 13; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = d.toISOString().slice(0, 10);
            labels.push(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
            values.push(byDay.get(key) || 0);
        }

        this._signupsChart = new Chart(canvas, {
            type: 'bar',
            data: { labels, datasets: [{ label: 'Novos cadastros', data: values, backgroundColor: 'rgba(109,118,214,0.75)', borderRadius: 5 }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
            },
        });
    },

    // ==================== PENDENTES ====================

    async loadPending() {
        const tbody = document.getElementById('pendingBody');
        tbody.innerHTML = `<tr><td colspan="6" class="loading"><div class="spinner"></div></td></tr>`;
        try {
            const rows = await API.admin.pendingSubscriptions();
            tbody.innerHTML = rows.length ? rows.map(s => `
                <tr>
                    <td><strong>${s.user_name}</strong><br><small style="color:var(--text-muted)">${s.user_email}</small></td>
                    <td>${s.plan === 'anual' ? 'Anual' : 'Mensal'}</td>
                    <td>${Utils.formatCurrency(s.amount)}</td>
                    <td>${fmtDateTime(s.created_at)}</td>
                    <td>${s.receipt_path
                        ? `<a href="${API_BASE}/admin-subscriptions/${s.id}/receipt" target="_blank" class="btn-icon" title="Ver comprovante"><i class="fas fa-receipt"></i></a>`
                        : '<span style="color:var(--text-muted)">—</span>'}</td>
                    <td>
                        <button class="btn btn-primary" style="padding:6px 12px;font-size:0.78rem;" onclick="AdminPanel.approve('${s.id}')"><i class="fas fa-check"></i> Aprovar</button>
                        <button class="btn btn-secondary" style="padding:6px 12px;font-size:0.78rem;" onclick="AdminPanel.reject('${s.id}')">Recusar</button>
                    </td>
                </tr>
            `).join('') : `<tr><td colspan="6" class="loading">Nenhum pagamento pendente <i class="fas fa-circle-check" style="color:var(--success)"></i></td></tr>`;
        } catch (error) {
            tbody.innerHTML = `<tr><td colspan="6" style="color:var(--danger)">${error.message || 'Erro ao carregar'}</td></tr>`;
        }
    },

    approve(id) {
        Modal.confirm('Aprovar assinatura', 'Confirme que o pagamento realmente caiu na sua conta antes de aprovar. Deseja liberar o acesso deste usuário agora?', async () => {
            try {
                await API.admin.approveSubscription(id);
                Toast.success('Assinatura aprovada!');
                this.loadPending();
                this.loadOverview();
            } catch (error) {
                Toast.error(error.message || 'Erro ao aprovar');
            }
        });
    },

    reject(id) {
        Modal.open('Recusar pagamento', `
            <div class="form-group">
                <label>Motivo (opcional, o usuário não vê isso)</label>
                <textarea id="rejectReasonInput" class="form-control" rows="3" placeholder="Ex: comprovante não corresponde ao valor"></textarea>
            </div>
            <div class="modal-footer" style="border:none;padding:16px 0 0;">
                <button class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                <button class="btn btn-danger" onclick="AdminPanel._doReject('${id}')">Recusar Pagamento</button>
            </div>
        `);
    },

    async _doReject(id) {
        const reason = document.getElementById('rejectReasonInput')?.value || '';
        try {
            await API.admin.rejectSubscription(id, reason);
            Toast.success('Pagamento recusado');
            Modal.close();
            this.loadPending();
            this.loadOverview();
        } catch (error) {
            Toast.error(error.message || 'Erro ao recusar');
        }
    },

    // ==================== USUÁRIOS ====================

    async loadUsers() {
        const tbody = document.getElementById('usersBody');
        tbody.innerHTML = `<tr><td colspan="6" class="loading"><div class="spinner"></div></td></tr>`;
        try {
            const rows = await API.admin.users();
            tbody.innerHTML = rows.map(u => `
                <tr>
                    <td><strong>${u.name}</strong>${u.is_admin ? ' <span class="status-badge paid">Admin</span>' : ''}</td>
                    <td>${u.email}</td>
                    <td>${u.is_active ? statusBadge(u.subscription_status) : '<span class="status-badge overdue">Desativado</span>'}</td>
                    <td>${fmtDate(u.subscription_expires_at) || (u.subscription_status === 'trial' ? fmtDate(u.trial_ends_at) : '-')}</td>
                    <td>${fmtDateTime(u.created_at)}</td>
                    <td>
                        <button class="btn-icon" title="${u.is_active ? 'Desativar' : 'Reativar'}" onclick="AdminPanel.toggleActive('${u.id}')">
                            <i class="fas fa-${u.is_active ? 'user-slash' : 'user-check'}"></i>
                        </button>
                        <button class="btn-icon" title="Estender validade" onclick="AdminPanel.extend('${u.id}')">
                            <i class="fas fa-calendar-plus"></i>
                        </button>
                        <button class="btn-icon" title="Histórico" onclick="AdminPanel.history('${u.id}', '${u.name.replace(/'/g, "\\'")}')">
                            <i class="fas fa-clock-rotate-left"></i>
                        </button>
                    </td>
                </tr>
            `).join('');
        } catch (error) {
            tbody.innerHTML = `<tr><td colspan="6" style="color:var(--danger)">${error.message || 'Erro ao carregar'}</td></tr>`;
        }
    },

    toggleActive(id) {
        Modal.confirm('Ativar/Desativar usuário', 'Confirma a mudança de acesso deste usuário?', async () => {
            try {
                const res = await API.admin.toggleUserActive(id);
                Toast.success(res.message);
                this.loadUsers();
                this.loadOverview();
            } catch (error) {
                Toast.error(error.message || 'Erro ao alterar');
            }
        });
    },

    extend(id) {
        Modal.open('Estender validade', `
            <div class="form-group">
                <label>Quantos dias adicionar?</label>
                <input type="number" id="extendDaysInput" class="form-control" value="30" min="1" max="3650">
            </div>
            <div class="modal-footer" style="border:none;padding:16px 0 0;">
                <button class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                <button class="btn btn-primary" onclick="AdminPanel._doExtend('${id}')">Estender</button>
            </div>
        `);
    },

    async _doExtend(id) {
        const days = parseInt(document.getElementById('extendDaysInput')?.value || '30', 10);
        try {
            const res = await API.admin.extendUser(id, days);
            Toast.success(`Validade estendida até ${fmtDate(res.expiresAt)}`);
            Modal.close();
            this.loadUsers();
            this.loadOverview();
        } catch (error) {
            Toast.error(error.message || 'Erro ao estender');
        }
    },

    async history(id, name) {
        try {
            const rows = await API.admin.userHistory(id);
            const body = rows.length ? `
                <div class="table-container" style="margin:0;">
                    <table>
                        <thead><tr><th>Plano</th><th>Valor</th><th>Status</th><th>Criado em</th><th>Aprovado em</th></tr></thead>
                        <tbody>
                            ${rows.map(s => `
                                <tr>
                                    <td>${s.plan === 'anual' ? 'Anual' : 'Mensal'}</td>
                                    <td>${Utils.formatCurrency(s.amount)}</td>
                                    <td>${statusBadge(s.status)}</td>
                                    <td>${fmtDateTime(s.created_at)}</td>
                                    <td>${fmtDateTime(s.approved_at)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p style="color:var(--text-muted)">Nenhuma assinatura registrada ainda.</p>';

            Modal.open(`Histórico — ${name}`, body);
        } catch (error) {
            Toast.error(error.message || 'Erro ao carregar histórico');
        }
    },

    // ==================== AUDITORIA ====================

    async loadAudit() {
        const tbody = document.getElementById('auditBody');
        tbody.innerHTML = `<tr><td colspan="5" class="loading"><div class="spinner"></div></td></tr>`;
        try {
            const rows = await API.admin.auditLog();
            tbody.innerHTML = rows.length ? rows.map(l => `
                <tr>
                    <td>${fmtDateTime(l.created_at)}</td>
                    <td>${l.admin_name}</td>
                    <td>${l.action}</td>
                    <td>${l.target_type || '-'} ${l.target_id ? '#' + l.target_id : ''}</td>
                    <td>${l.details || '-'}</td>
                </tr>
            `).join('') : `<tr><td colspan="5" class="loading">Nenhuma ação registrada ainda</td></tr>`;
        } catch (error) {
            tbody.innerHTML = `<tr><td colspan="5" style="color:var(--danger)">${error.message || 'Erro ao carregar'}</td></tr>`;
        }
    },
};

window.AdminPanel = AdminPanel;
document.addEventListener('DOMContentLoaded', () => AdminPanel.init());
