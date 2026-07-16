/**
 * Theme Controller — claro / escuro
 * Controle de Finanças
 */

const Theme = {
    STORAGE_KEY: 'fincontrol_theme',

    init() {
        // O tema já foi aplicado pelo script inline no <head>.
        // Aqui apenas conectamos o botão e sincronizamos o estado.
        const btn = document.getElementById('themeToggle');
        if (btn) {
            btn.addEventListener('click', () => this.toggle());
        }
        this._updateTitle();
    },

    current() {
        return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    },

    set(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        try { localStorage.setItem(this.STORAGE_KEY, theme); } catch (e) {}
        this._updateTitle();

        // Avisa os gráficos para se redesenharem com as novas cores
        // (pequeno atraso para as variáveis CSS já estarem aplicadas)
        setTimeout(() => {
            if (typeof Reports !== 'undefined' && Reports._monthData) {
                Reports.refreshTheme();
            }
            if (typeof App !== 'undefined' && App._dashCharts?.trend) {
                App.renderDashboardTrend(Utils.getCurrentYear(), Utils.getCurrentMonth());
            }
        }, 60);
    },

    toggle() {
        this.set(this.current() === 'dark' ? 'light' : 'dark');
    },

    _updateTitle() {
        const btn = document.getElementById('themeToggle');
        if (btn) {
            btn.title = this.current() === 'dark'
                ? 'Mudar para tema claro'
                : 'Mudar para tema escuro';
        }
    },

    // Lê uma variável CSS do tema atual (usado pelos gráficos)
    cssVar(name) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    },
};

window.Theme = Theme;
document.addEventListener('DOMContentLoaded', () => Theme.init());
