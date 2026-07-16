/**
 * Autenticação - Tela de login/cadastro
 */

const Auth = {
    authScreen: null,
    appContainer: null,

    async boot() {
        this.authScreen = document.getElementById('authScreen');
        this.appContainer = document.getElementById('appContainer');
        this.setupEventListeners();

        try {
            const user = await API.auth.me();
            this.onAuthenticated(user);
        } catch (error) {
            // Se isAuthError, a API já chamou showLoginScreen; caso contrário, chama aqui
            if (!error.isAuthError) this.showLoginScreen();
        }
    },

    setupEventListeners() {
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.login();
        });

        document.getElementById('registerForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.register();
        });

        document.getElementById('toggleToRegister').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('loginForm').style.display = 'none';
            document.getElementById('registerForm').style.display = 'block';
            document.getElementById('toggleToRegister').style.display = 'none';
            document.getElementById('toggleToLogin').style.display = 'block';
        });

        document.getElementById('toggleToLogin').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('registerForm').style.display = 'none';
            document.getElementById('loginForm').style.display = 'block';
            document.getElementById('toggleToLogin').style.display = 'none';
            document.getElementById('toggleToRegister').style.display = 'block';
        });

        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
    },

    async login() {
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const errorEl = document.getElementById('loginError');
        errorEl.textContent = '';

        try {
            const user = await API.auth.login(email, password);
            this.onAuthenticated(user);
        } catch (error) {
            errorEl.textContent = error.message || 'Erro ao entrar';
        }
    },

    async register() {
        const name = document.getElementById('registerName').value.trim();
        const email = document.getElementById('registerEmail').value.trim();
        const password = document.getElementById('registerPassword').value;
        const errorEl = document.getElementById('registerError');
        errorEl.textContent = '';

        try {
            const user = await API.auth.register(name, email, password);
            this.onAuthenticated(user, 'register');
        } catch (error) {
            errorEl.textContent = error.message || 'Erro ao cadastrar';
        }
    },

    async logout() {
        try {
            await API.auth.logout();
        } catch (error) {
            console.error('Erro ao encerrar sessão:', error);
        }
        this.showLoginScreen();
    },

    onAuthenticated(user, context = 'login') {
        const name = user.name || '';
        document.getElementById('userName').textContent = name;
        const avatarEl = document.getElementById('userAvatar');
        if (avatarEl) avatarEl.textContent = name ? name[0].toUpperCase() : '?';
        this.authScreen.style.display = 'none';
        this.appContainer.style.display = 'flex';
        App.init();

        if (typeof Subscription !== 'undefined') {
            // context 'register' → mostra a mensagem de boas-vindas do trial;
            // 'login'/'boot' → comportamento normal (badge + lembrete de assinar)
            Subscription.handleStatus(user.subscription || null, context === 'register');
        }
    },

    showLoginScreen() {
        this.appContainer.style.display = 'none';
        this.authScreen.style.display = 'flex';
    }
};
