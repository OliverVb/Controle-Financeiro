/**
 * Utility Functions
 */
const Utils = {
    /**
     * Formata valor como moeda brasileira
     */
    formatCurrency: (value) => {
        const num = parseFloat(value) || 0;
        return num.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        });
    },
    
    /**
     * Formata data para exibição
     */
    formatDate: (dateStr) => {
        if (!dateStr) return '-';
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('pt-BR');
    },
    
    /**
     * Formata data para input
     */
    formatDateInput: (dateStr) => {
        if (!dateStr) return '';
        if (dateStr.includes('T')) {
            return dateStr.split('T')[0];
        }
        return dateStr;
    },
    
    /**
     * Retorna a data atual formatada
     */
    getCurrentDate: () => {
        const date = new Date();
        return date.toLocaleDateString('pt-BR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    },
    
    /**
     * Retorna o ano atual
     */
    getCurrentYear: () => {
        return new Date().getFullYear();
    },
    
    /**
     * Retorna o mês atual (1-12)
     */
    getCurrentMonth: () => {
        return new Date().getMonth() + 1;
    },
    
    /**
     * Nome do mês
     */
    getMonthName: (month) => {
        const months = [
            '', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
        ];
        return months[month] || '';
    },
    
    /**
     * Traduz tipo de transação
     */
    translateType: (type) => {
        const types = {
            'income': 'Receita',
            'expense': 'Despesa'
        };
        return types[type] || type;
    },
    
    /**
     * Traduz responsável
     */
    translatePaidBy: (paidBy) => {
        const names = {
            'fabricio': 'Fabricio',
            'raquel': 'Raquel',
            'ambos': 'Ambos'
        };
        return names[paidBy] || paidBy;
    },
    
    /**
     * Traduz status
     */
    translateStatus: (status) => {
        const statuses = {
            'pending': 'Pendente',
            'paid': 'Pago',
            'received': 'Recebido',
            'overdue': 'Vencido',
            'cancelled': 'Cancelado',
            'active': 'Ativa',
            'achieved': 'Alcançada'
        };
        return statuses[status] || status;
    },
    
    /**
     * Traduz tipo de conta
     */
    translateAccountType: (type) => {
        const types = {
            'checking': 'Conta Corrente',
            'savings': 'Poupança',
            'credit_card': 'Cartão de Crédito',
            'investment': 'Investimento',
            'cash': 'Dinheiro'
        };
        return types[type] || type;
    },
    
    /**
     * Traduz prioridade
     */
    translatePriority: (priority) => {
        const priorities = {
            'low': 'Baixa',
            'medium': 'Média',
            'high': 'Alta'
        };
        return priorities[priority] || priority;
    },
    
    /**
     * Retorna classe CSS para status
     */
    getStatusClass: (status) => {
        const classes = {
            'pending': 'badge-warning',
            'paid': 'badge-success',
            'received': 'badge-success',
            'overdue': 'badge-danger',
            'cancelled': 'badge-secondary',
            'active': 'badge-info',
            'achieved': 'badge-success'
        };
        return classes[status] || 'badge-info';
    },
    
    /**
     * Gera UUID
     */
    generateUUID: () => {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    },
    
    /**
     * Debounce function
     */
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },
    
    /**
     * Calcula dias até uma data
     */
    daysUntil: (dateStr) => {
        if (!dateStr) return 0;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const target = new Date(dateStr + 'T00:00:00');
        const diff = target - today;
        return Math.ceil(diff / (1000 * 60 * 60 * 24));
    },
    
    /**
     * Formata dias restantes
     */
    formatDaysUntil: (dateStr) => {
        const days = Utils.daysUntil(dateStr);
        if (days < 0) return `${Math.abs(days)} dias atrás`;
        if (days === 0) return 'Hoje';
        if (days === 1) return 'Amanhã';
        return `Em ${days} dias`;
    }
};

// Toast notifications
const Toast = {
    show: (message, type = 'success') => {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'times-circle' : 'exclamation-circle'}"></i>
            <span>${message}</span>
        `;
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },
    
    success: (message) => Toast.show(message, 'success'),
    error: (message) => Toast.show(message, 'error'),
    warning: (message) => Toast.show(message, 'warning')
};

// Modal controller
const Modal = {
    open: (title, content) => {
        document.getElementById('modalTitle').textContent = title;
        document.getElementById('modalBody').innerHTML = content;
        document.getElementById('modalOverlay').classList.add('active');
    },
    
    close: () => {
        document.getElementById('modalOverlay').classList.remove('active');
    },
    
    confirm: (title, message, onConfirm) => {
        const content = `
            <p style="margin-bottom: 20px;">${message}</p>
            <div class="modal-footer" style="border-top: none; padding: 0;">
                <button class="btn btn-secondary" onclick="Modal.close()">Cancelar</button>
                <button class="btn btn-danger" id="confirmBtn">Confirmar</button>
            </div>
        `;
        Modal.open(title, content);
        document.getElementById('confirmBtn').onclick = () => {
            onConfirm();
            Modal.close();
        };
    }
};

// Event listeners for modal
document.getElementById('modalClose').addEventListener('click', Modal.close);
document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modalOverlay')) {
        Modal.close();
    }
});
