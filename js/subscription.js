/**
 * Assinatura — trial de 3 dias, seleção de plano, pagamento Pix e bloqueio
 * de acesso quando o trial/assinatura vence. Controla o modal único que
 * cobre os três estágios: escolha de plano → QR Pix → aguardando aprovação.
 */

const Subscription = {
    _current: null,     // último resumo de assinatura recebido (auth/me, login, register)
    _selectedPlan: null,
    _plans: null,
    _blocking: false,   // true = modal sem X, sem ESC, sem clique fora

    init() {
        document.getElementById('subModalCloseBtn')?.addEventListener('click', () => this.close());
        document.getElementById('subBackBtn')?.addEventListener('click', () => this._showPlansStep());
        document.getElementById('subWelcomeLaterBtn')?.addEventListener('click', () => this.close());
        document.getElementById('subWelcomeViewPlansBtn')?.addEventListener('click', () => this._goToPlansFromWelcome());
        document.getElementById('subConfirmPaidBtn')?.addEventListener('click', () => this._confirmPaid());
        document.getElementById('subPixCopyBtn')?.addEventListener('click', () => this._copyPixCode());
        document.getElementById('subCardPayBtn')?.addEventListener('click', () => this._payWithCard());
        document.getElementById('subLogoutBtn')?.addEventListener('click', () => Auth.logout());
        document.querySelectorAll('.sub-plan-choose').forEach(btn => {
            btn.addEventListener('click', () => this._chooseplan(btn.dataset.plan));
        });

        document.getElementById('subModalOverlay')?.addEventListener('click', (e) => {
            if (e.target.id === 'subModalOverlay' && !this._blocking) this.close();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this._blocking) this.close();
        });

        this._checkPaymentReturn();
    },

    /**
     * Depois do checkout com cartão, o Mercado Pago redireciona de volta para
     * cá com "?payment=return". O webhook já deve ter processado a aprovação
     * antes de o usuário terminar o redirecionamento — só precisamos atualizar
     * o status na tela. Faz algumas tentativas curtas caso o webhook demore
     * uns segundos a mais que o redirecionamento do usuário.
     */
    async _checkPaymentReturn() {
        if (!location.search.includes('payment=return')) return;

        // Limpa a URL para não repetir a checagem se o usuário atualizar a página
        history.replaceState({}, '', location.pathname);

        Toast.success('Verificando o pagamento…');
        for (let attempt = 0; attempt < 4; attempt++) {
            await new Promise(r => setTimeout(r, attempt === 0 ? 500 : 2500));
            try {
                const data = await API.subscription.status();
                if (data.subscription?.status === 'ativo') {
                    // Força o fechamento mesmo que o modal de bloqueio (sem X) esteja
                    // aberto — a confirmação do pagamento tem prioridade sobre o bloqueio
                    this._blocking = false;
                    this.close();
                    this._current = data.subscription;
                    this._renderTrialBadge();
                    Toast.success('Pagamento aprovado! Assinatura ativa.');
                    return;
                }
            } catch { /* tenta de novo na próxima volta */ }
        }
        Toast.warning('Ainda estamos confirmando seu pagamento — isso pode levar alguns instantes. Recarregue a página em breve.');
    },

    /**
     * Chamado pelo Auth após login/registro/me — decide se mostra algo.
     * isNewRegistration=true → mostra a mensagem de boas-vindas do trial
     * (só acontece no momento do cadastro).
     */
    handleStatus(subscription, isNewRegistration = false) {
        this._current = subscription;
        this._renderTrialBadge();

        if (!subscription) return; // estrutura de assinaturas ainda não existe no banco

        if (subscription.isAdmin) return; // admin nunca é interrompido pelo próprio sistema

        if (!subscription.isActive || ['expirado', 'recusado'].includes(subscription.status)) {
            this.showBlocked(subscription.status === 'recusado' ? 'rejected' : (subscription.isActive ? 'expired' : 'disabled'));
            return;
        }

        if (subscription.status === 'trial') {
            if (isNewRegistration) {
                this.openWelcome();
            } else {
                this.open({ dismissible: true });
            }
        }
    },

    /** Mensagem de boas-vindas ao trial, mostrada logo após o cadastro. */
    openWelcome() {
        const overlay = document.getElementById('subModalOverlay');
        if (!overlay) return;

        this._blocking = false;
        const days = this._current?.trialDaysLeft ?? 3;
        const daysEl = document.getElementById('subWelcomeDays');
        if (daysEl) daysEl.textContent = `${days} ${days === 1 ? 'dia' : 'dias'}`;

        document.getElementById('subModalTitle').textContent = `Bem-vindo(a)! Você ganhou ${days} ${days === 1 ? 'dia' : 'dias'} grátis`;
        document.getElementById('subModalSubtitle').textContent = 'Aproveite o Controle de Finanças no seu período de teste';
        document.getElementById('subModalCloseBtn').style.display = 'flex';

        this._showStep('subWelcomeStep');
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    },

    /** Chamado pelo api.js quando qualquer chamada volta com accessBlocked=true. */
    showBlocked(reason) {
        this._blocking = true;
        const titles = {
            expired: ['Seu período de teste acabou', 'Assine para continuar usando o Controle de Finanças'],
            rejected: ['Pagamento não confirmado', 'Não conseguimos confirmar seu último pagamento — tente novamente ou fale com o suporte'],
            disabled: ['Acesso desativado', 'Sua conta foi desativada pelo administrador. Entre em contato para mais informações.'],
        };
        const [title, subtitle] = titles[reason] || titles.expired;
        this.open({ dismissible: false, title, subtitle });
    },

    _renderTrialBadge() {
        let badge = document.getElementById('trialBadge');
        const s = this._current;
        const show = s && !s.isAdmin && s.status === 'trial' && s.isActive;

        if (!show) { badge?.remove(); return; }

        if (!badge) {
            badge = document.createElement('button');
            badge.id = 'trialBadge';
            badge.className = 'trial-badge';
            badge.title = 'Ver planos de assinatura';
            badge.addEventListener('click', () => this.open({ dismissible: true }));
            document.getElementById('quickAddBtn')?.insertAdjacentElement('beforebegin', badge);
        }
        const days = s.trialDaysLeft ?? 0;
        badge.innerHTML = `<i class="fas fa-hourglass-half"></i> Trial: ${days} ${days === 1 ? 'dia' : 'dias'}`;
    },

    async open({ dismissible = true, title = null, subtitle = null } = {}) {
        this._blocking = !dismissible;

        const overlay = document.getElementById('subModalOverlay');
        const closeBtn = document.getElementById('subModalCloseBtn');
        if (!overlay) return;

        document.getElementById('subModalTitle').textContent = title || 'Assine o Controle de Finanças';
        document.getElementById('subModalSubtitle').textContent = subtitle
            || (this._current?.status === 'trial'
                ? `Seu teste grátis termina em ${this._current.trialDaysLeft ?? 0} ${this._current.trialDaysLeft === 1 ? 'dia' : 'dias'}. Escolha um plano para continuar sem interrupção.`
                : 'Escolha o plano ideal para você');
        closeBtn.style.display = dismissible ? 'flex' : 'none';

        if (!this._plans) {
            try {
                const data = await API.subscription.status();
                this._plans = data.plans;
                this._current = data.subscription || this._current;
            } catch { /* usa preços default abaixo se a chamada falhar */ }
        }
        this._fillPlanCards();
        this._showPlansStep();

        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    },

    close() {
        if (this._blocking) return; // modal obrigatório não fecha
        document.getElementById('subModalOverlay')?.classList.remove('active');
        document.body.style.overflow = '';
    },

    /** Da tela de boas-vindas para a escolha de plano (mesmo modal, sem fechar). */
    async _goToPlansFromWelcome() {
        document.getElementById('subModalTitle').textContent = 'Escolha seu plano';
        document.getElementById('subModalSubtitle').textContent = 'Assine quando quiser — seu teste continua valendo até o fim do prazo';

        if (!this._plans) {
            try {
                const data = await API.subscription.status();
                this._plans = data.plans;
                this._current = data.subscription || this._current;
            } catch { /* usa preços default */ }
        }
        this._fillPlanCards();
        this._showPlansStep();
    },

    _fillPlanCards() {
        const plans = this._plans || {
            mensal: { label: 'Mensal', amount: 39.99 },
            anual:  { label: 'Anual', amount: 430.92 },
        };
        const mensal = plans.mensal.amount;
        const anual = plans.anual.amount;
        const economia = (mensal * 12) - anual;
        const equivMensal = anual / 12;

        const mensalEl = document.getElementById('subPlanMensalPrice');
        const anualEl = document.getElementById('subPlanAnualPrice');
        const equivEl = document.getElementById('subPlanAnualEquiv');
        const badgeEl = document.getElementById('subPlanAnualBadge');

        if (mensalEl) mensalEl.innerHTML = `${Utils.formatCurrency(mensal)}<span>/mês</span>`;
        if (anualEl) anualEl.innerHTML = `${Utils.formatCurrency(anual)}<span>à vista</span>`;
        if (equivEl) equivEl.textContent = `equivalente a ${Utils.formatCurrency(equivMensal)}/mês`;
        if (badgeEl) badgeEl.textContent = `Economize ${Utils.formatCurrency(economia)}`;
    },

    // Mostra uma etapa do modal e esconde as demais (cada uma tem seu display)
    _showStep(stepId) {
        const steps = {
            subWelcomeStep: 'block',
            subPlansStep: 'grid',
            subPixStep: 'block',
            subWaitingStep: 'flex',
        };
        Object.entries(steps).forEach(([id, disp]) => {
            const el = document.getElementById(id);
            if (el) el.style.display = (id === stepId) ? disp : 'none';
        });
    },

    _showPlansStep() {
        this._showStep('subPlansStep');
    },

    async _chooseplan(plan) {
        this._selectedPlan = plan;
        const canvas = document.getElementById('subPixCanvas');
        const codeInput = document.getElementById('subPixCode');
        const amountEl = document.getElementById('subPixAmount');

        this._showStep('subPixStep');
        amountEl.textContent = 'Gerando código Pix…';
        codeInput.value = '';

        try {
            const data = await API.subscription.checkout(plan);
            amountEl.textContent = Utils.formatCurrency(data.amount);
            codeInput.value = data.pixPayload;
            this._checkoutData = data;

            this._showQrCanvas(); // garante que o canvas volte visível a cada tentativa
            if (typeof QRCode !== 'undefined' && canvas) {
                QRCode.toCanvas(canvas, data.pixPayload, { width: 220, margin: 1 }, (err) => {
                    if (err) {
                        console.error('Erro ao gerar QR Code:', err);
                        this._showQrFallback();
                    }
                });
            } else {
                // Biblioteca de QR não carregou (ex: bloqueador de anúncios, rede
                // restrita) — o "Copia e Cola" ao lado continua funcionando normalmente
                this._showQrFallback();
            }
        } catch (error) {
            amountEl.textContent = '';
            Toast.error(error.message || 'Erro ao gerar o Pix. Tente novamente.');
        }
    },

    _showQrCanvas() {
        const canvas = document.getElementById('subPixCanvas');
        const fallback = document.getElementById('subPixQrFallback');
        if (canvas) canvas.style.display = '';
        if (fallback) fallback.style.display = 'none';
    },

    _showQrFallback() {
        const canvas = document.getElementById('subPixCanvas');
        const fallback = document.getElementById('subPixQrFallback');
        if (canvas) canvas.style.display = 'none';
        if (fallback) fallback.style.display = 'flex';
    },

    /** Redireciona para o Checkout Pro do Mercado Pago (cartão de crédito). */
    async _payWithCard() {
        if (!this._selectedPlan) return;
        const btn = document.getElementById('subCardPayBtn');
        const originalText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Redirecionando…';

        try {
            const data = await API.subscription.checkoutCard(this._selectedPlan);
            window.location.href = data.initPoint;
        } catch (error) {
            Toast.error(error.message || 'Erro ao iniciar pagamento com cartão');
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    },

    _copyPixCode() {
        const input = document.getElementById('subPixCode');
        if (!input.value) return;
        input.select();
        navigator.clipboard?.writeText(input.value).then(
            () => Toast.success('Código Pix copiado!'),
            () => document.execCommand('copy')
        );
    },

    async _confirmPaid() {
        if (!this._checkoutData) return;
        const fileInput = document.getElementById('subReceiptInput');
        const file = fileInput?.files?.[0] || null;
        const btn = document.getElementById('subConfirmPaidBtn');
        btn.disabled = true;
        btn.textContent = 'Enviando…';

        try {
            const form = new FormData();
            form.append('plan', this._selectedPlan);
            form.append('txid', this._checkoutData.txid);
            if (file) form.append('receipt', file);

            const response = await fetch(`${API_BASE}/subscription/confirm`, {
                method: 'POST',
                body: form,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || 'Erro ao registrar o pagamento');

            this._showStep('subWaitingStep');
            Toast.success('Pagamento registrado! Aguarde a confirmação.');
        } catch (error) {
            Toast.error(error.message || 'Erro ao registrar o pagamento');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Já realizei o pagamento';
        }
    },
};

window.Subscription = Subscription;
document.addEventListener('DOMContentLoaded', () => Subscription.init());
