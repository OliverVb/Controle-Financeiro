/**
 * Utilitários - FinControl Pro
 */

const Utils = {
    /**
     * Formata valor para moeda brasileira
     */
    formatCurrency(value) {
        const num = parseFloat(value) || 0;
        return num.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        });
    },

    /**
     * Formata um total em centavos (inteiro) para o formato de moeda BR: 343200 → "3.432,00"
     */
    formatCentsToBRL(cents) {
        const num = (cents || 0) / 100;
        return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    /**
     * Converte o texto de um input com máscara de moeda ("3.432,00" ou "-3.432,00")
     * para um número puro (3432 / -3432). Também aceita valores já numéricos vindos da API.
     */
    parseCurrencyInput(str) {
        if (str === null || str === undefined || str === '') return 0;
        if (typeof str === 'number') return str;
        const s = String(str).trim();
        if (s === '') return 0;
        const negative = s.charAt(0) === '-';
        const digits = s.replace(/\D/g, '');
        if (!digits) return 0;
        const val = parseInt(digits, 10) / 100;
        return negative ? -val : val;
    },

    /**
     * Liga a máscara de moeda "estilo banco" (dígitos digitados = centavos, formata
     * automaticamente com milhar/decimal BR) a todos os <input class="currency-input">
     * dentro de um container. Chamado automaticamente pelo Modal ao abrir.
     * Use data-allow-negative="true" no input para permitir valores negativos (ex: saldo devedor).
     */
    attachCurrencyMasks(container) {
        if (!container || !container.querySelectorAll) return;
        const inputs = container.querySelectorAll('input.currency-input');
        inputs.forEach(input => {
            const allowNegative = input.dataset.allowNegative === 'true';

            // Formata o valor inicial (vem como número puro do HTML: "3432.5", "-3.24"...)
            const initial = input.value;
            if (initial !== '' && initial !== null && !isNaN(parseFloat(initial))) {
                const num = parseFloat(initial);
                const cents = Math.round(Math.abs(num) * 100);
                input.value = (num < 0 ? '-' : '') + Utils.formatCentsToBRL(cents);
            } else {
                input.value = '';
            }

            input.addEventListener('input', () => {
                const raw = input.value;
                const negative = allowNegative && raw.trim().charAt(0) === '-';
                const digits = raw.replace(/\D/g, '');
                const formatted = digits ? Utils.formatCentsToBRL(parseInt(digits, 10)) : '';
                // Mantém o "-" mesmo sem dígitos ainda, senão o sinal some ao ser digitado sozinho
                input.value = negative ? ('-' + formatted) : formatted;
            });

            input.addEventListener('focus', () => {
                setTimeout(() => input.select(), 0);
            });
        });
    },

    /**
     * Formata data para exibição
     */
    formatDate(dateStr) {
        if (!dateStr) return '-';
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('pt-BR');
    },
    
    /**
     * Formata data para input
     */
    formatDateInput(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        return date.toISOString().split('T')[0];
    },
    
    /**
     * Retorna data atual formatada
     */
    getCurrentDate() {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        return new Date().toLocaleDateString('pt-BR', options);
    },
    
    /**
     * Retorna mês atual
     */
    getCurrentMonth() {
        return new Date().getMonth() + 1;
    },
    
    /**
     * Retorna ano atual
     */
    getCurrentYear() {
        return new Date().getFullYear();
    },
    
    /**
     * Primeira letra (maiúscula) de um nome — usada nos avatares coloridos
     * que substituem os emojis de categorias/pessoas.
     */
    initial(name) {
        const s = String(name || '').trim();
        return s ? s[0].toUpperCase() : '?';
    },

    /**
     * Nome dos meses
     */
    getMonthName(month) {
        const months = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
        ];
        return months[month - 1];
    },
    
    /**
     * Lista de responsáveis. É preenchida dinamicamente a partir da tabela
     * `people` (App.loadCacheData → Utils.setOwners). Os valores abaixo são
     * só um fallback enquanto a lista real não chega do servidor.
     */
    OWNERS: [
        { value: 'fabricio', label: 'Fabrício', icon: '👨' },
        { value: 'raquel',   label: 'Raquel',   icon: '👩' },
        { value: 'simone',   label: 'Simone',   icon: '🙋‍♀️' },
        { value: 'milena',   label: 'Milena',   icon: '💁‍♀️' }
    ],

    /** Atualiza a lista de responsáveis a partir das pessoas cadastradas. */
    setOwners(people) {
        if (Array.isArray(people) && people.length) {
            this.OWNERS = people.map(p => ({ value: p.slug, label: p.name, icon: p.icon || '👤' }));
        }
    },

    /**
     * Gera as <option> de responsável já com o valor selecionado.
     */
    getOwnerOptions(selected) {
        return this.OWNERS.map(o =>
            `<option value="${o.value}" ${selected === o.value ? 'selected' : ''}>${o.label}</option>`
        ).join('');
    },

    // Valores legados que podem existir em dados antigos
    _LEGACY_OWNERS: { ambos: { label: 'Ambos', icon: '👥' } },

    /**
     * Traduz status do owner
     */
    getOwnerLabel(owner) {
        const found = this.OWNERS.find(o => o.value === owner);
        if (found) return found.label;
        if (this._LEGACY_OWNERS[owner]) return this._LEGACY_OWNERS[owner].label;
        return owner || '';
    },
    
    /**
     * Traduz tipo de conta bancária
     */
    getAccountTypeLabel(type) {
        const labels = {
            'checking': 'Conta Corrente',
            'savings': 'Poupança',
            'credit_card': 'Cartão de Crédito',
            'investment': 'Investimento',
            'cash': 'Dinheiro'
        };
        return labels[type] || type;
    }
};

/**
 * Toast Notifications
 */
const Toast = {
    container: null,
    
    init() {
        this.container = document.getElementById('toastContainer');
    },
    
    show(message, type = 'success', duration = 3000) {
        if (!this.container) this.init();
        
        const icons = {
            success: 'check-circle',
            error: 'exclamation-circle',
            warning: 'triangle-exclamation'
        };
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <i class="fas fa-${icons[type] || 'info-circle'}"></i>
            <span>${message}</span>
        `;
        
        this.container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease reverse';
            setTimeout(() => toast.remove(), 300);
        }, duration);
    },
    
    success(message) {
        this.show(message, 'success');
    },
    
    error(message) {
        this.show(message, 'error');
    },
    
    warning(message) {
        this.show(message, 'warning');
    }
};

/**
 * Modal Controller
 */
const Modal = {
    overlay: null,
    title: null,
    body: null,
    
    init() {
        this.overlay = document.getElementById('modalOverlay');
        this.title = document.getElementById('modalTitle');
        this.body = document.getElementById('modalBody');
        
        // Fecha modal ao clicar fora
        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) {
                this.close();
            }
        });
        
        // Fecha com ESC
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.overlay.classList.contains('active')) {
                this.close();
            }
        });
    },
    
    open(title, content) {
        if (!this.overlay) this.init();
        
        this.title.textContent = title;
        this.body.innerHTML = content;
        Utils.attachCurrencyMasks(this.body);
        this.overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    },
    
    close() {
        if (!this.overlay) return;
        
        this.overlay.classList.remove('active');
        document.body.style.overflow = '';
    },
    
    confirm(title, message, onConfirm) {
        const content = `
            <p style="margin-bottom: 24px; color: var(--text-secondary);">${message}</p>
            <div class="modal-footer" style="border: none; padding: 0;">
                <button class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                <button class="btn btn-danger" id="confirmBtn">Confirmar</button>
            </div>
        `;
        
        this.open(title, content);
        
        document.getElementById('confirmBtn').addEventListener('click', () => {
            onConfirm();
            this.close();
        });
    }
};

// Necessario para handlers inline (onclick="Modal.close()")
window.Modal = Modal;
