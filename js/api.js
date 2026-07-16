/**
 * API Service - Comunicação com Backend PHP
 * FinControl Pro
 */

const API_BASE = `${window.location.pathname.replace(/\/[^/]*$/, '')}/api`.replace(/\/\//g, '/');

const API = {
    // Método base para requisições
    async request(endpoint, method = 'GET', data = null) {
        const requestUrl = `${API_BASE}/${endpoint}`;
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        if (data && (method === 'POST' || method === 'PUT')) {
            options.body = JSON.stringify(data);
        }
        
        try {
            const response = await fetch(requestUrl, options);

            if (response.status === 401) {
                if (typeof Auth !== 'undefined') Auth.showLoginScreen();
                const authErr = new Error('Sessão expirada');
                authErr.isAuthError = true;
                throw authErr;
            }

            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: 'Erro na requisição' }));

                // Trial/assinatura vencidos ou conta desativada — mostra o modal
                // de bloqueio em qualquer tela, não só no carregamento inicial
                if (error.accessBlocked && typeof Subscription !== 'undefined') {
                    Subscription.showBlocked(error.reason);
                }

                const err = new Error(error.error || 'Erro na requisição');
                if (error.accessBlocked) err.isAccessBlocked = true;
                throw err;
            }

            return await response.json();
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    },

    // Autenticação
    auth: {
        me: () => API.request('auth/me'),
        login: (email, password) => API.request('auth/login', 'POST', { email, password }),
        register: (name, email, password) => API.request('auth/register', 'POST', { name, email, password }),
        logout: () => API.request('auth/logout', 'POST')
    },

    // Assinatura (trial, planos, checkout Pix/cartão)
    subscription: {
        status: () => API.request('subscription/status'),
        checkout: (plan) => API.request('subscription/checkout', 'POST', { plan }),
        checkoutCard: (plan) => API.request('subscription/checkout-card', 'POST', { plan })
        // subscription/confirm usa multipart/form-data (comprovante) — chamado
        // direto via fetch em subscription.js, não passa por este helper JSON
    },

    // Administração (protegido no backend por require_admin)
    admin: {
        overview: () => API.request('admin-overview'),
        users: () => API.request('admin-users'),
        userHistory: (id) => API.request(`admin-users/${id}/history`),
        toggleUserActive: (id) => API.request(`admin-users/${id}/toggle-active`, 'POST'),
        extendUser: (id, days) => API.request(`admin-users/${id}/extend`, 'POST', { days }),
        pendingSubscriptions: () => API.request('admin-subscriptions/pending'),
        approveSubscription: (id) => API.request(`admin-subscriptions/${id}/approve`, 'POST'),
        rejectSubscription: (id, reason) => API.request(`admin-subscriptions/${id}/reject`, 'POST', { reason }),
        auditLog: () => API.request('admin-audit')
    },

    // Categorias
    categories: {
        getAll: () => API.request('categories'),
        getById: (id) => API.request(`categories/${id}`),
        create: (data) => API.request('categories', 'POST', data),
        update: (data) => API.request('categories', 'PUT', data),
        delete: (id) => API.request(`categories/${id}`, 'DELETE')
    },

    // Pessoas (responsáveis)
    people: {
        getAll: () => API.request('people'),
        getById: (id) => API.request(`people/${id}`),
        create: (data) => API.request('people', 'POST', data),
        update: (data) => API.request('people', 'PUT', data),
        delete: (id) => API.request(`people/${id}`, 'DELETE')
    },
    
    // Transações
    transactions: {
        getAll: (filters = {}) => {
            const params = new URLSearchParams(filters).toString();
            return API.request(`transactions${params ? '?' + params : ''}`);
        },
        getById: (id) => API.request(`transactions/${id}`),
        getSummary: (year, month) => API.request(`transactions/summary?year=${year}&month=${month}`),
        create: (data) => API.request('transactions', 'POST', data),
        update: (data) => API.request('transactions', 'PUT', data),
        delete: (id) => API.request(`transactions/${id}`, 'DELETE')
    },
    
    // Contas Fixas
    fixedExpenses: {
        getAll: (year = null, month = null) => {
            const q = (year && month) ? `?year=${year}&month=${month}` : '';
            return API.request(`fixed-expenses${q}`);
        },
        getById: (id) => API.request(`fixed-expenses/${id}`),
        create: (data) => API.request('fixed-expenses', 'POST', data),
        update: (data) => API.request('fixed-expenses', 'PUT', data),
        delete: (id) => API.request(`fixed-expenses/${id}`, 'DELETE'),
        pay: (id, data) => API.request(`fixed-expenses/${id}/pay`, 'POST', data),
        unpay: (id, year, month) => API.request(`fixed-expenses/${id}/unpay`, 'POST', { year, month })
    },
    
    // Prestações/Parcelamentos
    installments: {
        getAll: () => API.request('installments'),
        getById: (id) => API.request(`installments/${id}`),
        create: (data) => API.request('installments', 'POST', data),
        update: (data) => API.request('installments', 'PUT', data),
        delete: (id) => API.request(`installments/${id}`, 'DELETE'),
        payInstallment: (id, bankAccountId = null, paidDate = null) =>
            API.request(`installments/${id}/pay`, 'POST', { bank_account_id: bankAccountId, paid_date: paidDate })
    },
    
    // Contas Bancárias
    bankAccounts: {
        getAll: () => API.request('bank-accounts'),
        getById: (id) => API.request(`bank-accounts/${id}`),
        getTotal: () => API.request('bank-accounts/total'),
        create: (data) => API.request('bank-accounts', 'POST', data),
        update: (data) => API.request('bank-accounts', 'PUT', data),
        delete: (id) => API.request(`bank-accounts/${id}`, 'DELETE')
    },
    
    // Contas a Pagar
    accountsPayable: {
        getAll: (filters = {}) => {
            const params = new URLSearchParams(filters).toString();
            return API.request(`accounts-payable${params ? '?' + params : ''}`);
        },
        getById: (id) => API.request(`accounts-payable/${id}`),
        getPending: () => API.request('accounts-payable/pending'),
        getOverdue: () => API.request('accounts-payable/overdue'),
        create: (data) => API.request('accounts-payable', 'POST', data),
        update: (data) => API.request('accounts-payable', 'PUT', data),
        delete: (id) => API.request(`accounts-payable/${id}`, 'DELETE'),
        markAsPaid: (id, paidDate, paidAmount, bankAccountId = null) =>
            API.request(`accounts-payable/${id}/pay`, 'POST', { paid_date: paidDate, paid_amount: paidAmount, bank_account_id: bankAccountId })
    },
    
    // Contas a Receber
    accountsReceivable: {
        getAll: (filters = {}) => {
            const params = new URLSearchParams(filters).toString();
            return API.request(`accounts-receivable${params ? '?' + params : ''}`);
        },
        getById: (id) => API.request(`accounts-receivable/${id}`),
        getPending: () => API.request('accounts-receivable/pending'),
        create: (data) => API.request('accounts-receivable', 'POST', data),
        update: (data) => API.request('accounts-receivable', 'PUT', data),
        delete: (id) => API.request(`accounts-receivable/${id}`, 'DELETE'),
        markAsReceived: (id, receivedDate, receivedAmount, bankAccountId = null) =>
            API.request(`accounts-receivable/${id}/receive`, 'POST', { received_date: receivedDate, received_amount: receivedAmount, bank_account_id: bankAccountId })
    },
    
    // Orçamentos
    budgets: {
        getAll: () => API.request('budgets'),
        getByMonth: (year, month) => API.request(`budgets?year=${year}&month=${month}`),
        getById: (id) => API.request(`budgets/${id}`),
        create: (data) => API.request('budgets', 'POST', data),
        update: (data) => API.request('budgets', 'PUT', data),
        delete: (id) => API.request(`budgets/${id}`, 'DELETE')
    },
    
    // Metas
    goals: {
        getAll: (status = '') => API.request(`goals${status ? '?status=' + status : ''}`),
        getById: (id) => API.request(`goals/${id}`),
        getActive: () => API.request('goals/active'),
        create: (data) => API.request('goals', 'POST', data),
        update: (data) => API.request('goals', 'PUT', data),
        delete: (id) => API.request(`goals/${id}`, 'DELETE'),
        addAmount: (id, amount) => API.request(`goals/${id}/add`, 'POST', { amount })
    },
    
    // Dashboard
    dashboard: {
        getData: (year, month) => API.request(`dashboard?year=${year}&month=${month}`)
    },

    // Relatórios
    reports: {
        monthly: (year, month) => API.request(`reports/monthly?year=${year}&month=${month}`),
        trend:   (year, month, months) => API.request(`reports/trend?year=${year}&month=${month}&months=${months}`),
    },

    // Insights (inteligência sobre os dados)
    insights: {
        cashflow: (days = 60) => API.request(`insights/cashflow?days=${days}`),
        recurringSuggestions: () => API.request('insights/recurring-suggestions'),
        suggestCategory: (q, type = 'expense') =>
            API.request(`insights/suggest-category?q=${encodeURIComponent(q)}&type=${type}`)
    },

    // Histórico Mensal
    monthlyHistory: {
        getAll: () => API.request('monthly-history'),
        getByMonth: (year, month) => API.request(`monthly-history/${year}/${month}`),
        availableMonths: () => API.request('monthly-history/available-months'),
        snapshot: (year, month) => API.request('monthly-history/snapshot', 'POST', { year, month }),
        updateNotes: (id, notes) => API.request(`monthly-history/${id}/notes`, 'POST', { notes }),
        delete: (id) => API.request(`monthly-history/${id}`, 'DELETE')
    }
};
