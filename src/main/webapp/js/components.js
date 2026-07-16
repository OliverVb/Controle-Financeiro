/**
 * UI Components - Componentes reutilizáveis
 */
const Components = {
    /**
     * Renderiza item de transação
     */
    transactionItem: (transaction) => {
        const isIncome = transaction.type === 'income';
        return `
            <div class="transaction-item">
                <div class="transaction-icon" style="background-color: ${transaction.categoryColor || '#6c757d'}20;">
                    <span>${transaction.categoryIcon || '📦'}</span>
                </div>
                <div class="transaction-details">
                    <div class="transaction-desc">${transaction.description}</div>
                    <div class="transaction-date">${Utils.formatDate(transaction.date)} • ${transaction.categoryName || 'Sem categoria'}</div>
                </div>
                <div class="transaction-amount ${isIncome ? 'income' : 'expense'}">
                    ${isIncome ? '+' : '-'} ${Utils.formatCurrency(transaction.amount)}
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza item de conta bancária
     */
    bankAccountItem: (account) => {
        const iconMap = {
            'checking': 'university',
            'savings': 'piggy-bank',
            'credit_card': 'credit-card',
            'investment': 'chart-line',
            'cash': 'money-bill-wave'
        };
        
        return `
            <div class="account-item">
                <div class="account-icon" style="background-color: ${account.color || '#4361ee'}20;">
                    <i class="fas fa-${iconMap[account.accountType] || 'university'}" style="color: ${account.color || '#4361ee'}"></i>
                </div>
                <div class="account-details">
                    <div class="account-name">${account.name}</div>
                    <div class="account-type">${Utils.translateAccountType(account.accountType)}</div>
                </div>
                <div class="account-balance" style="color: ${account.currentBalance >= 0 ? '#10b981' : '#ef4444'}">
                    ${Utils.formatCurrency(account.currentBalance)}
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza item de conta a pagar
     */
    billItem: (bill) => {
        const days = Utils.daysUntil(bill.dueDate);
        const isOverdue = days < 0 && bill.status === 'pending';
        
        return `
            <div class="bill-item ${isOverdue ? 'overdue' : ''}">
                <div class="bill-details">
                    <div class="bill-desc">${bill.description}</div>
                    <div class="bill-due ${isOverdue ? 'text-danger' : ''}">${Utils.formatDaysUntil(bill.dueDate)}</div>
                </div>
                <div class="bill-amount">
                    ${Utils.formatCurrency(bill.amount)}
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza item de meta
     */
    goalItem: (goal) => {
        const progress = goal.targetAmount > 0 
            ? (goal.currentAmount / goal.targetAmount * 100).toFixed(1) 
            : 0;
        const progressClass = progress >= 100 ? 'success' : progress >= 75 ? 'warning' : '';
        
        return `
            <div class="goal-item">
                <div class="goal-details">
                    <div class="goal-name">${goal.categoryIcon || '🎯'} ${goal.name}</div>
                    <div class="goal-deadline">${Utils.formatDate(goal.deadline)}</div>
                </div>
                <div class="goal-progress">
                    <div>${Utils.formatCurrency(goal.currentAmount)} / ${Utils.formatCurrency(goal.targetAmount)}</div>
                    <div class="progress-bar ${progressClass}">
                        <div class="progress" style="width: ${Math.min(progress, 100)}%"></div>
                    </div>
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza linha da tabela de transações
     */
    transactionRow: (transaction) => {
        const isIncome = transaction.type === 'income';
        return `
            <tr data-id="${transaction.id}">
                <td>${Utils.formatDate(transaction.date)}</td>
                <td>${transaction.description}</td>
                <td>
                    <span style="display: inline-flex; align-items: center; gap: 8px;">
                        <span>${transaction.categoryIcon || '📦'}</span>
                        ${transaction.categoryName || 'Sem categoria'}
                    </span>
                </td>
                <td>
                    <span class="badge ${isIncome ? 'badge-success' : 'badge-danger'}">
                        ${Utils.translateType(transaction.type)}
                    </span>
                </td>
                <td style="color: ${isIncome ? '#10b981' : '#ef4444'}; font-weight: 600;">
                    ${isIncome ? '+' : '-'} ${Utils.formatCurrency(transaction.amount)}
                </td>
                <td>${Utils.translatePaidBy(transaction.paidBy)}</td>
                <td class="actions">
                    <button class="btn-icon edit" onclick="App.editTransaction('${transaction.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon delete" onclick="App.deleteTransaction('${transaction.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Renderiza linha da tabela de contas a pagar
     */
    payableRow: (payable) => {
        const days = Utils.daysUntil(payable.dueDate);
        const isOverdue = days < 0 && payable.status === 'pending';
        
        return `
            <tr data-id="${payable.id}" class="${isOverdue ? 'overdue' : ''}">
                <td style="${isOverdue ? 'color: #ef4444;' : ''}">${Utils.formatDate(payable.dueDate)}</td>
                <td>${payable.description}</td>
                <td>${payable.supplier || '-'}</td>
                <td style="font-weight: 600;">${Utils.formatCurrency(payable.amount)}</td>
                <td>
                    <span class="badge ${Utils.getStatusClass(payable.status)}">
                        ${Utils.translateStatus(payable.status)}
                    </span>
                </td>
                <td class="actions">
                    ${payable.status === 'pending' ? `
                        <button class="btn-icon" onclick="App.payAccount('${payable.id}')" title="Pagar" style="color: #10b981;">
                            <i class="fas fa-check-circle"></i>
                        </button>
                    ` : ''}
                    <button class="btn-icon edit" onclick="App.editPayable('${payable.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon delete" onclick="App.deletePayable('${payable.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Renderiza linha da tabela de contas a receber
     */
    receivableRow: (receivable) => {
        return `
            <tr data-id="${receivable.id}">
                <td>${Utils.formatDate(receivable.dueDate)}</td>
                <td>${receivable.description}</td>
                <td>${receivable.customer || '-'}</td>
                <td style="font-weight: 600; color: #10b981;">${Utils.formatCurrency(receivable.amount)}</td>
                <td>
                    <span class="badge ${Utils.getStatusClass(receivable.status)}">
                        ${Utils.translateStatus(receivable.status)}
                    </span>
                </td>
                <td class="actions">
                    ${receivable.status === 'pending' ? `
                        <button class="btn-icon" onclick="App.receiveAccount('${receivable.id}')" title="Receber" style="color: #10b981;">
                            <i class="fas fa-check-circle"></i>
                        </button>
                    ` : ''}
                    <button class="btn-icon edit" onclick="App.editReceivable('${receivable.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon delete" onclick="App.deleteReceivable('${receivable.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Renderiza card de orçamento
     */
    budgetCard: (budget) => {
        const spent = budget.spent || 0;
        const percentUsed = budget.amount > 0 ? (spent / budget.amount * 100) : 0;
        const remaining = budget.amount - spent;
        const progressClass = percentUsed >= 100 ? 'danger' : percentUsed >= 80 ? 'warning' : '';
        
        return `
            <div class="budget-card" data-id="${budget.id}">
                <div class="budget-header">
                    <div class="budget-icon" style="background-color: ${budget.categoryColor || '#4361ee'}20;">
                        <span>${budget.categoryIcon || '📊'}</span>
                    </div>
                    <div class="budget-info">
                        <div class="budget-name">${budget.categoryName}</div>
                        <div class="budget-period">${Utils.getMonthName(budget.month)}/${budget.year}</div>
                    </div>
                </div>
                <div class="budget-values">
                    <span class="budget-spent">Gasto: ${Utils.formatCurrency(spent)}</span>
                    <span class="budget-limit">Limite: ${Utils.formatCurrency(budget.amount)}</span>
                </div>
                <div class="progress-bar ${progressClass}">
                    <div class="progress" style="width: ${Math.min(percentUsed, 100)}%"></div>
                </div>
                <div style="margin-top: 10px; font-size: 0.85rem; color: ${remaining >= 0 ? '#10b981' : '#ef4444'};">
                    ${remaining >= 0 ? `Disponível: ${Utils.formatCurrency(remaining)}` : `Excedido: ${Utils.formatCurrency(Math.abs(remaining))}`}
                </div>
                <div class="card-actions">
                    <button class="btn btn-secondary btn-icon" onclick="App.editBudget('${budget.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-danger btn-icon" onclick="App.deleteBudget('${budget.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza card de meta
     */
    goalCard: (goal) => {
        const progress = goal.targetAmount > 0 
            ? (goal.currentAmount / goal.targetAmount * 100) 
            : 0;
        const progressClass = progress >= 100 ? '' : progress >= 75 ? 'warning' : '';
        
        return `
            <div class="goal-card" data-id="${goal.id}">
                <div class="goal-header">
                    <div class="goal-icon" style="background-color: #4361ee20;">
                        <span>${goal.categoryIcon || '🎯'}</span>
                    </div>
                    <div class="goal-info">
                        <div class="goal-name">${goal.name}</div>
                        <div class="goal-deadline">Prazo: ${Utils.formatDate(goal.deadline)}</div>
                    </div>
                    <span class="badge ${Utils.getStatusClass(goal.status)}">
                        ${Utils.translateStatus(goal.status)}
                    </span>
                </div>
                <p style="margin-bottom: 15px; color: var(--text-secondary); font-size: 0.9rem;">
                    ${goal.description || 'Sem descrição'}
                </p>
                <div class="goal-values">
                    <span class="goal-current">Atual: ${Utils.formatCurrency(goal.currentAmount)}</span>
                    <span class="goal-target">Meta: ${Utils.formatCurrency(goal.targetAmount)}</span>
                </div>
                <div class="progress-bar ${progressClass}">
                    <div class="progress" style="width: ${Math.min(progress, 100)}%"></div>
                </div>
                <div style="margin-top: 10px; text-align: center; font-weight: 600;">
                    ${progress.toFixed(1)}% concluído
                </div>
                <div class="card-actions">
                    ${goal.status === 'active' ? `
                        <button class="btn btn-success btn-icon" onclick="App.addToGoal('${goal.id}')" title="Adicionar valor">
                            <i class="fas fa-plus"></i>
                        </button>
                    ` : ''}
                    <button class="btn btn-secondary btn-icon" onclick="App.editGoal('${goal.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-danger btn-icon" onclick="App.deleteGoal('${goal.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza card de conta bancária
     */
    bankAccountCard: (account) => {
        const iconMap = {
            'checking': 'university',
            'savings': 'piggy-bank',
            'credit_card': 'credit-card',
            'investment': 'chart-line',
            'cash': 'money-bill-wave'
        };
        
        return `
            <div class="bank-account-card" data-id="${account.id}">
                <div class="bank-account-header">
                    <div class="bank-account-icon" style="background-color: ${account.color || '#4361ee'};">
                        <i class="fas fa-${iconMap[account.accountType] || 'university'}" style="color: white;"></i>
                    </div>
                    <div class="bank-account-info">
                        <div class="bank-account-name">${account.name}</div>
                        <div class="bank-account-type">${account.bankName || Utils.translateAccountType(account.accountType)}</div>
                    </div>
                </div>
                <div class="bank-account-balance" style="color: ${account.currentBalance >= 0 ? '#10b981' : '#ef4444'};">
                    ${Utils.formatCurrency(account.currentBalance)}
                </div>
                ${account.accountType === 'credit_card' && account.creditLimit ? `
                    <div style="font-size: 0.85rem; color: var(--text-secondary);">
                        Limite: ${Utils.formatCurrency(account.creditLimit)}
                    </div>
                ` : ''}
                <div class="card-actions">
                    <button class="btn btn-secondary btn-icon" onclick="App.editBankAccount('${account.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-danger btn-icon" onclick="App.deleteBankAccount('${account.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    },
    
    /**
     * Renderiza card de categoria
     */
    categoryCard: (category) => {
        return `
            <div class="category-card" data-id="${category.id}">
                <div class="category-header">
                    <div class="category-icon" style="background-color: ${category.color}20;">
                        <span style="font-size: 2rem;">${category.icon}</span>
                    </div>
                    <div class="category-info">
                        <div class="category-name">${category.name}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 10px; margin-top: 10px;">
                    <div style="width: 20px; height: 20px; border-radius: 4px; background-color: ${category.color};"></div>
                    <span style="font-size: 0.85rem; color: var(--text-secondary);">${category.color}</span>
                </div>
                <div class="card-actions">
                    <button class="btn btn-secondary btn-icon" onclick="App.editCategory('${category.id}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-danger btn-icon" onclick="App.deleteCategory('${category.id}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    },
    
    /**
     * Estado vazio
     */
    emptyState: (icon, message) => {
        return `
            <div class="empty-state">
                <i class="fas fa-${icon}"></i>
                <h3>${message}</h3>
                <p>Clique no botão acima para adicionar.</p>
            </div>
        `;
    }
};
