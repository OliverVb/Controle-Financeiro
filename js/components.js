/**
 * Componentes UI - FinControl Pro
 */

const Components = {
    serializeId(id) {
        return String(id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    },

    /**
     * Avatar de letra colorida (substitui o emoji de categorias/pessoas).
     * size: 'lg' (48px, cards), 'md' (44px, dentro de outros cards) ou 'sm' (26px, inline).
     */
    avatarSwatch(name, color, size = 'md') {
        const c = color || '#6d76d6';
        return `<div class="avatar-swatch avatar-swatch-${size}" style="background:${c}20;color:${c}">${Utils.initial(name)}</div>`;
    },

    /**
     * Card de Conta Fixa (redesenhado)
     */
    fixedExpenseCard(expense) {
        const statusLabel = expense.status_label || {
            'overdue':  'Vencida',
            'due_soon': 'Em breve',
            'upcoming': 'A vencer'
        }[expense.status] || '';

        const monthInfo = expense.monthLabel
            ? `<small>${expense.monthLabel}</small>`
            : '';

        const isPaid = expense.status === 'paid' || expense.is_paid;
        const sid = this.serializeId(expense.id);
        const payBtn = isPaid
            ? `<button class="fec-pay-btn estorno" onclick="App.unpayFixedExpense('${sid}')" title="Estornar pagamento"><i class="fas fa-rotate-left"></i> Estornar</button>`
            : `<button class="fec-pay-btn" onclick="App.payFixedExpense('${sid}', ${parseFloat(expense.amount) || 0})" title="Registrar pagamento"><i class="fas fa-check"></i> Pagar</button>`;

        return `
            <div class="fec fade-in status-${expense.status}">
                <div class="fec-accent"></div>
                <div class="fec-main">
                    <div class="fec-header">
                        <div class="fec-icon" style="background:${(expense.category_color || '#6d76d6')}20;color:${expense.category_color || '#6d76d6'};font-weight:700;">${Utils.initial(expense.category_name)}</div>
                        <div class="fec-info">
                            <h3 class="fec-name">${expense.name}</h3>
                            <span class="fec-category">${expense.category_name || 'Outros'}</span>
                        </div>
                        <div class="fec-actions">
                            <button onclick="App.editFixedExpense('${sid}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button onclick="App.deleteFixedExpense('${sid}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>

                    <div class="fec-body">
                        <div class="fec-col">
                            <label>Valor mensal</label>
                            <div class="fec-amount">${Utils.formatCurrency(expense.amount)}</div>
                        </div>
                        <div class="fec-col fec-col-right">
                            <label>Vencimento</label>
                            <div class="fec-due">Dia ${expense.due_day}${monthInfo}</div>
                        </div>
                    </div>

                    <div class="fec-footer">
                        <span class="fec-pill">${statusLabel}</span>
                        ${payBtn}
                    </div>
                </div>
            </div>
        `;
    },
    
    /**
     * Card de Prestação/Parcelamento
     */
    installmentCard(installment) {
        const installmentValue = installment.installment_value || (installment.total_amount / installment.total_installments);
        const progress = installment.progress || ((installment.paid_installments / installment.total_installments) * 100);
        const remaining = installment.total_installments - installment.paid_installments;
        
        let progressClass = 'low';
        if (progress >= 50) progressClass = 'medium';
        if (progress >= 80) progressClass = 'high';
        
        return `
            <div class="card installment-card fade-in">
                <div class="card-header">
                    <div class="card-icon" style="background:${(installment.category_color || '#6d76d6')}20;color:${installment.category_color || '#6d76d6'};font-weight:700;">${Utils.initial(installment.category_name)}</div>
                    <div class="card-info">
                        <h3>${installment.name}</h3>
                        <span>${installment.category_name || 'Outros'}</span>
                        <span class="owner-badge ${installment.paid_by}">
                            ${Utils.getOwnerLabel(installment.paid_by)}
                        </span>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.deleteInstallment('${this.serializeId(installment.id)}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                
                <div class="values">
                    <div>
                        <label>Valor Total</label>
                        <div class="total-amount">${Utils.formatCurrency(installment.total_amount)}</div>
                    </div>
                    <div>
                        <label>Parcela</label>
                        <div class="installment-value">${Utils.formatCurrency(installmentValue)}</div>
                    </div>
                </div>
                
                <div class="progress-section">
                    <div class="progress-header">
                        <span>Progresso</span>
                        <span>${installment.paid_installments}/${installment.total_installments} parcelas</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill ${progressClass}" style="width: ${progress}%"></div>
                    </div>
                </div>
                
                ${remaining > 0 ? `
                    <button class="btn-pay-installment" onclick="App.payInstallment('${this.serializeId(installment.id)}')">
                        <i class="fas fa-check"></i> Pagar Parcela (${remaining} restantes)
                    </button>
                ` : `
                    <div style="text-align: center; color: var(--success); font-weight: 600;">
                        <i class="fas fa-check-circle"></i> Quitado!
                    </div>
                `}
            </div>
        `;
    },
    
    /**
     * Linha de transação para tabela
     */
    transactionRow(transaction) {
        const typeClass = transaction.type === 'income' ? 'income' : 'expense';
        const typeLabel = transaction.type === 'income' ? 'Receita' : 'Despesa';
        const typeIcon = transaction.type === 'income' ? 'arrow-up' : 'arrow-down';
        
        return `
            <tr>
                <td data-label="Data">${Utils.formatDate(transaction.date)}</td>
                <td data-label="Descrição">
                    <strong>${transaction.description}</strong>
                    ${transaction.notes ? `<br><small style="color: var(--text-muted)">${transaction.notes}</small>` : ''}
                </td>
                <td data-label="Categoria">
                    ${transaction.category_name
                        ? `<span class="color-dot" style="background:${transaction.category_color || '#6d76d6'}"></span> ${transaction.category_name}`
                        : '-'}
                </td>
                <td data-label="Tipo">
                    <span class="status-badge ${typeClass === 'income' ? 'paid' : 'overdue'}">
                        <i class="fas fa-${typeIcon}"></i> ${typeLabel}
                    </span>
                </td>
                <td data-label="Status">
                    <span class="status-badge ${typeClass === 'income' ? 'received' : 'paid'}">
                        <i class="fas fa-circle-check"></i> ${typeClass === 'income' ? 'Recebida' : 'Paga'}
                    </span>
                </td>
                <td data-label="Valor" style="color: var(--${typeClass === 'income' ? 'success' : 'danger'}); font-weight: 600;">
                    ${transaction.type === 'expense' ? '-' : '+'}${Utils.formatCurrency(transaction.amount)}
                </td>
                <td data-label="Responsável">
                    <span class="owner-badge ${transaction.paid_by}">
                        ${Utils.getOwnerLabel(transaction.paid_by)}
                    </span>
                </td>
                <td>
                    <button class="btn-icon" onclick="App.duplicateTransaction('${this.serializeId(transaction.id)}')" title="Duplicar">
                        <i class="fas fa-copy"></i>
                    </button>
                    <button class="btn-icon" onclick="App.editTransaction('${this.serializeId(transaction.id)}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon" onclick="App.deleteTransaction('${this.serializeId(transaction.id)}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Linha de conta a pagar
     */
    payableRow(payable) {
        const statusClasses = {
            'pending': 'due-soon',
            'paid': 'paid',
            'overdue': 'overdue',
            'cancelled': 'overdue'
        };
        const statusLabels = {
            'pending': 'Pendente',
            'paid': 'Paga',
            'overdue': 'Vencida',
            'cancelled': 'Cancelada'
        };

        // Pendente com vencimento no passado é exibida como "Vencida"
        let displayStatus = payable.status;
        if (payable.status === 'pending' && payable.due_date < new Date().toISOString().slice(0, 10)) {
            displayStatus = 'overdue';
        }

        return `
            <tr>
                <td data-label="Descrição"><strong>${payable.description}</strong></td>
                <td data-label="Fornecedor">${payable.supplier || '-'}</td>
                <td data-label="Vencimento">${Utils.formatDate(payable.due_date)}</td>
                <td data-label="Valor" style="font-weight: 600; color: var(--danger);">${Utils.formatCurrency(payable.amount)}</td>
                <td data-label="Status">
                    <span class="status-badge ${statusClasses[displayStatus] || 'due-soon'}">
                        ${statusLabels[displayStatus] || displayStatus}
                    </span>
                </td>
                <td>
                    ${payable.status === 'pending' ? `
                        <button class="btn-icon" onclick="App.payAccount('${this.serializeId(payable.id)}')" title="Pagar" style="color: var(--success);">
                            <i class="fas fa-check"></i>
                        </button>
                    ` : ''}
                    <button class="btn-icon" onclick="App.editPayable('${this.serializeId(payable.id)}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon" onclick="App.deletePayable('${this.serializeId(payable.id)}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Linha de conta a receber
     */
    receivableRow(receivable) {
        const statusClasses = {
            'pending': 'due-soon',
            'received': 'paid'
        };
        const statusLabels = {
            'pending': 'Pendente',
            'received': 'Recebida'
        };
        
        return `
            <tr>
                <td data-label="Descrição"><strong>${receivable.description}</strong></td>
                <td data-label="Cliente">${receivable.customer || '-'}</td>
                <td data-label="Vencimento">${Utils.formatDate(receivable.due_date)}</td>
                <td data-label="Valor" style="font-weight: 600; color: var(--success);">${Utils.formatCurrency(receivable.amount)}</td>
                <td data-label="Status">
                    <span class="status-badge ${statusClasses[receivable.status]}">
                        ${statusLabels[receivable.status]}
                    </span>
                </td>
                <td>
                    ${receivable.status === 'pending' ? `
                        <button class="btn-icon" onclick="App.receiveAccount('${this.serializeId(receivable.id)}')" title="Receber" style="color: var(--success);">
                            <i class="fas fa-check"></i>
                        </button>
                    ` : ''}
                    <button class="btn-icon" onclick="App.editReceivable('${this.serializeId(receivable.id)}')" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon" onclick="App.deleteReceivable('${this.serializeId(receivable.id)}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    },
    
    /**
     * Card de orçamento
     */
    budgetCard(budget) {
        const percentage = budget.percentage || 0;
        let progressClass = 'high';
        if (percentage >= 80) progressClass = 'medium';
        if (percentage >= 100) progressClass = 'low';

        // Alerta progressivo: 70% → atenção, 90% → quase no limite, 100% → estourado
        let alertBadge = '';
        if (percentage >= 100) {
            alertBadge = '<span class="budget-alert danger"><i class="fas fa-circle-exclamation"></i> Estourado</span>';
        } else if (percentage >= 90) {
            alertBadge = '<span class="budget-alert warning"><i class="fas fa-triangle-exclamation"></i> Quase no limite</span>';
        } else if (percentage >= 70) {
            alertBadge = '<span class="budget-alert notice"><i class="fas fa-bell"></i> Atenção</span>';
        }
        
        return `
            <div class="card fade-in">
                <div class="card-header">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <span class="color-dot" style="width:14px;height:14px;background:${budget.category_color || '#6d76d6'}"></span>
                        <div>
                            <h3 class="card-title">${budget.category_name}</h3>
                            <span class="card-subtitle">${Utils.getMonthName(budget.month)} ${budget.year}</span>
                        </div>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.editBudget('${this.serializeId(budget.id)}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="App.deleteBudget('${this.serializeId(budget.id)}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                
                <div class="values" style="margin: 16px 0;">
                    <div>
                        <label>Limite</label>
                        <div style="font-size: 1.25rem; font-weight: 700;">${Utils.formatCurrency(budget.amount)}</div>
                    </div>
                    <div>
                        <label>Gasto</label>
                        <div style="font-size: 1.25rem; font-weight: 700; color: var(--${percentage > 100 ? 'danger' : 'primary'});">
                            ${Utils.formatCurrency(budget.spent || 0)}
                        </div>
                    </div>
                </div>
                
                <div class="progress-section">
                    <div class="progress-header">
                        <span>${percentage.toFixed(1)}% usado ${alertBadge}</span>
                        <span>Resta: ${Utils.formatCurrency(budget.remaining || 0)}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill ${progressClass}" style="width: ${Math.min(percentage, 100)}%"></div>
                    </div>
                </div>
            </div>
        `;
    },
    
    /**
     * Card de meta
     */
    goalCard(goal) {
        const progress = goal.progress || 0;
        let progressClass = 'low';
        if (progress >= 50) progressClass = 'medium';
        if (progress >= 80) progressClass = 'high';

        // Aporte mensal sugerido para cumprir a meta no prazo
        let contributionHint = '';
        const remaining = (parseFloat(goal.target_amount) || 0) - (parseFloat(goal.current_amount) || 0);
        if (goal.status === 'active' && remaining > 0 && goal.deadline) {
            const msLeft = new Date(goal.deadline + 'T00:00:00') - new Date();
            if (msLeft > 0) {
                const monthsLeft = Math.max(1, Math.ceil(msLeft / (30.44 * 24 * 60 * 60 * 1000)));
                const monthly = remaining / monthsLeft;
                contributionHint = `
                    <div class="goal-suggestion">
                        <i class="fas fa-piggy-bank"></i>
                        Guarde ~<strong>${Utils.formatCurrency(monthly)}/mês</strong> para atingir no prazo (${monthsLeft} ${monthsLeft > 1 ? 'meses' : 'mês'} restante${monthsLeft > 1 ? 's' : ''})
                    </div>`;
            } else {
                contributionHint = `
                    <div class="goal-suggestion overdue">
                        <i class="fas fa-hourglass-end"></i>
                        Prazo vencido — faltam ${Utils.formatCurrency(remaining)}
                    </div>`;
            }
        }
        
        const priorityColors = {
            'low': 'var(--success)',
            'medium': 'var(--warning)',
            'high': 'var(--danger)'
        };
        const priorityLabels = {
            'low': 'Baixa',
            'medium': 'Média',
            'high': 'Alta'
        };
        
        return `
            <div class="card fade-in">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">${goal.name}</h3>
                        <span class="card-subtitle">Prazo: ${Utils.formatDate(goal.deadline)}</span>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.addToGoal('${this.serializeId(goal.id)}')" title="Adicionar valor" style="color: var(--success);">
                            <i class="fas fa-plus"></i>
                        </button>
                        <button onclick="App.editGoal('${this.serializeId(goal.id)}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="App.deleteGoal('${this.serializeId(goal.id)}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                
                ${goal.description ? `<p style="color: var(--text-muted); margin-bottom: 16px;">${goal.description}</p>` : ''}
                
                <div class="values" style="margin: 16px 0;">
                    <div>
                        <label>Meta</label>
                        <div style="font-size: 1.25rem; font-weight: 700;">${Utils.formatCurrency(goal.target_amount)}</div>
                    </div>
                    <div>
                        <label>Atual</label>
                        <div style="font-size: 1.25rem; font-weight: 700; color: var(--primary);">
                            ${Utils.formatCurrency(goal.current_amount)}
                        </div>
                    </div>
                </div>
                
                <div class="progress-section">
                    <div class="progress-header">
                        <span>${progress.toFixed(1)}% concluído</span>
                        <span style="color: ${priorityColors[goal.priority]}">
                            <i class="fas fa-flag"></i> ${priorityLabels[goal.priority] || 'Média'}
                        </span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill ${progressClass}" style="width: ${Math.min(progress, 100)}%"></div>
                    </div>
                </div>
                ${contributionHint}
            </div>
        `;
    },

    /**
     * Card de conta bancária
     */
    bankAccountCard(account) {
        const typeIcons = {
            'checking': 'university',
            'savings': 'piggy-bank',
            'credit_card': 'credit-card',
            'investment': 'chart-line',
            'cash': 'wallet'
        };
        
        return `
            <div class="card fade-in" style="border-left: 4px solid ${account.color || 'var(--primary)'};">
                <div class="card-header">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div class="card-icon" style="background: ${account.color}20;">
                            <i class="fas fa-${typeIcons[account.account_type] || 'university'}" style="color: ${account.color};"></i>
                        </div>
                        <div>
                            <h3 class="card-title">${account.name}</h3>
                            <span class="card-subtitle">${account.bank_name || Utils.getAccountTypeLabel(account.account_type)}</span>
                        </div>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.editBankAccount('${this.serializeId(account.id)}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="App.deleteBankAccount('${this.serializeId(account.id)}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                
                ${account.account_type === 'credit_card'
                    ? this._creditCardBody(account)
                    : `
                <div style="margin-top: 16px;">
                    <label style="font-size: 0.75rem; color: var(--text-muted);">Saldo atual</label>
                    <div style="font-size: 1.5rem; font-weight: 700; color: ${account.current_balance >= 0 ? 'var(--success)' : 'var(--danger)'};">
                        ${Utils.formatCurrency(account.current_balance)}
                    </div>
                </div>`}

                <span class="owner-badge ${account.owner}" style="margin-top: 12px;">
                    ${Utils.getOwnerLabel(account.owner)}
                </span>
            </div>
        `;
    },

    // Corpo específico de cartão de crédito (fatura, limite, vencimento)
    _creditCardBody(account) {
        const limit = parseFloat(account.credit_limit) || 0;
        const used  = parseFloat(account.cc_used) || 0;
        const avail = parseFloat(account.cc_available ?? (limit - used)) || 0;
        const pct   = parseFloat(account.cc_usage_pct) || (limit > 0 ? (used / limit * 100) : 0);
        const invoice = account.cc_invoice != null ? parseFloat(account.cc_invoice) : null;
        const barColor = pct >= 90 ? 'var(--danger)' : (pct >= 70 ? 'var(--warning)' : 'var(--success)');
        const dueFmt = account.cc_due_date ? Utils.formatDate(account.cc_due_date) : null;

        return `
            <div class="cc-body">
                ${invoice != null ? `
                <div class="cc-invoice">
                    <label>Fatura atual</label>
                    <div class="cc-invoice-value">${Utils.formatCurrency(invoice)}</div>
                    ${dueFmt ? `<span class="cc-due">vence ${dueFmt}</span>` : ''}
                </div>` : ''}
                <div class="cc-limit-row">
                    <span>Usado ${Utils.formatCurrency(used)}</span>
                    <span>Livre ${Utils.formatCurrency(avail)}</span>
                </div>
                <div class="rpt-bar-track" style="margin-top:4px">
                    <div class="rpt-bar-fill" style="width:${Math.min(pct,100)}%;background:${barColor}"></div>
                </div>
                <div class="cc-limit-total">Limite ${Utils.formatCurrency(limit)} · ${pct.toFixed(0)}% usado</div>
            </div>
        `;
    },
    
    /**
     * Card de categoria
     */
    categoryCard(category) {
        return `
            <div class="card fade-in" style="border-left: 4px solid ${category.color || 'var(--primary)'};">
                <div class="card-header">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        ${this.avatarSwatch(category.name, category.color, 'lg')}
                        <h3 class="card-title">${category.name}</h3>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.editCategory('${this.serializeId(category.id)}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="App.deleteCategory('${this.serializeId(category.id)}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div style="margin-top: 12px; display: flex; align-items: center; gap: 8px;">
                    <span class="color-dot" style="background: ${category.color}"></span>
                    <span style="color: var(--text-muted); font-size: 0.85rem;">${category.color}</span>
                </div>
            </div>
        `;
    },
    
    /**
     * Card de Pessoa (responsável)
     */
    personCard(person) {
        return `
            <div class="card fade-in" style="border-left: 4px solid ${person.color || 'var(--primary)'};">
                <div class="card-header">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        ${this.avatarSwatch(person.name, person.color, 'lg')}
                        <div>
                            <h3 class="card-title">${person.name}</h3>
                            <span class="card-subtitle">Responsável</span>
                        </div>
                    </div>
                    <div class="card-actions">
                        <button onclick="App.editPerson('${this.serializeId(person.id)}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="App.deletePerson('${this.serializeId(person.id)}')" title="Remover">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div style="margin-top: 12px;">
                    <span class="owner-badge" style="background:${person.color}22; color:${person.color}">
                        ${person.name}
                    </span>
                </div>
            </div>
        `;
    },

    emptyState(icon, message, subtitle = '') {
        return `
            <div class="empty-state">
                <i class="fas fa-${icon}"></i>
                <p>${message}</p>
                ${subtitle ? `<p class="empty-state-sub">${subtitle}</p>` : ''}
            </div>
        `;
    }
};
