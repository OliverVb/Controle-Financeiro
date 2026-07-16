<?php
/**
 * API Principal - Roteador
 * FinControl Pro
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

// Handle preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/schema.php';
require_once __DIR__ . '/config/ledger.php';
require_once __DIR__ . '/config/auth.php';
require_once __DIR__ . '/config/pix.php';
require_once __DIR__ . '/config/mercadopago.php';
require_once __DIR__ . '/config/subscription.php';

start_app_session();

// Parse da URL — suporta instalação em qualquer subdiretório
$requestUri = $_SERVER['REQUEST_URI'];
$path       = parse_url($requestUri, PHP_URL_PATH);
$scriptDir  = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
if ($scriptDir !== '' && strpos($path, $scriptDir) === 0) {
    $path = substr($path, strlen($scriptDir));
}
$path     = trim($path, '/');
$segments = explode('/', $path);

$resource = $segments[0] ?? '';
$id = $segments[1] ?? null;
$action = $segments[2] ?? null;

$method = $_SERVER['REQUEST_METHOD'];

// Obtém dados do body
$input = json_decode(file_get_contents('php://input'), true) ?? [];

try {
    $db = getDB();

    if ($resource === 'auth') {
        require_once __DIR__ . '/endpoints/auth.php';
        handleAuth($db, $method, $id, $input);
        exit();
    }

    // Webhook do Mercado Pago: chamado servidor-a-servidor, sem sessão/cookie —
    // fica fora de require_auth() de propósito, igual ao "auth" acima.
    if ($resource === 'mercadopago-webhook') {
        require_once __DIR__ . '/endpoints/subscription.php';
        handle_mercadopago_webhook($db);
        exit();
    }

    require_auth();

    // Gate de trial/assinatura: bloqueia rotas de dados quando o acesso expirou
    // ou a conta foi desativada. O próprio fluxo de assinatura fica de fora
    // (senão quem está bloqueado nunca conseguiria pagar para se desbloquear).
    if ($resource !== 'subscription') {
        require_active_access($db);
    }

    switch ($resource) {
        case 'categories':
            require_once __DIR__ . '/endpoints/categories.php';
            handleCategories($db, $method, $id, $input);
            break;

        case 'people':
            require_once __DIR__ . '/endpoints/people.php';
            handlePeople($db, $method, $id, $input);
            break;
            
        case 'transactions':
            require_once __DIR__ . '/endpoints/transactions.php';
            handleTransactions($db, $method, $id, $input, $_GET);
            break;
            
        case 'bank-accounts':
            require_once __DIR__ . '/endpoints/bank_accounts.php';
            handleBankAccounts($db, $method, $id, $input);
            break;
            
        case 'fixed-expenses':
            require_once __DIR__ . '/endpoints/fixed_expenses.php';
            handleFixedExpenses($db, $method, $id, $input, $action);
            break;
            
        case 'installments':
            require_once __DIR__ . '/endpoints/installments.php';
            handleInstallments($db, $method, $id, $input, $action);
            break;
            
        case 'accounts-payable':
            require_once __DIR__ . '/endpoints/accounts_payable.php';
            handleAccountsPayable($db, $method, $id, $input, $action);
            break;
            
        case 'accounts-receivable':
            require_once __DIR__ . '/endpoints/accounts_receivable.php';
            handleAccountsReceivable($db, $method, $id, $input, $action);
            break;
            
        case 'budgets':
            require_once __DIR__ . '/endpoints/budgets.php';
            handleBudgets($db, $method, $id, $input, $_GET);
            break;
            
        case 'goals':
            require_once __DIR__ . '/endpoints/goals.php';
            handleGoals($db, $method, $id, $input, $action);
            break;
            
        case 'dashboard':
            require_once __DIR__ . '/endpoints/dashboard.php';
            handleDashboard($db, $method, $_GET);
            break;

        case 'reports':
            require_once __DIR__ . '/endpoints/reports.php';
            handleReports($db, $method, $id, $_GET);
            break;

        case 'insights':
            require_once __DIR__ . '/endpoints/insights.php';
            handleInsights($db, $method, $id, $_GET);
            break;

        case 'monthly-history':
            require_once __DIR__ . '/endpoints/monthly_history.php';
            handleMonthlyHistory($db, $method, $id, $action, $input);
            break;

        case 'diagnostics':
            require_once __DIR__ . '/endpoints/diagnostics.php';
            handleDiagnostics($db, $method, $id);
            break;

        case 'subscription':
            require_once __DIR__ . '/endpoints/subscription.php';
            handleSubscription($db, $method, $id, $input);
            break;

        case 'admin-overview':
            require_admin($db);
            require_once __DIR__ . '/endpoints/admin.php';
            handle_admin_overview($db);
            break;

        case 'admin-users':
            require_admin($db);
            require_once __DIR__ . '/endpoints/admin.php';
            handle_admin_users($db, $method, $id, $action, $input);
            break;

        case 'admin-subscriptions':
            require_admin($db);
            require_once __DIR__ . '/endpoints/admin.php';
            handle_admin_subscriptions($db, $method, $id, $action, $input, $_GET);
            break;

        case 'admin-audit':
            require_admin($db);
            require_once __DIR__ . '/endpoints/admin.php';
            handle_admin_audit($db);
            break;

        default:
            http_response_code(404);
            echo json_encode(['error' => 'Endpoint não encontrado', 'path' => $path]);
    }
    
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
?>
