<?php
/**
 * Configuração do Banco de Dados MySQL
 * KingHost / OliverIT
 */

class Database {
    private static $instance = null;
    private $connection;

    /**
     * Carrega as credenciais SEM deixá-las no código:
     *   1) Variáveis de ambiente (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS)
     *   2) Arquivo local não versionado api/config/config.local.php
     * Assim nenhum segredo fica neste arquivo (que é compartilhado/versionado).
     */
    private static function loadConfig() {
        $defaults = ['host' => null, 'port' => '3306', 'database' => null,
                     'username' => null, 'password' => '', 'charset' => 'utf8mb4'];

        // 1) Ambiente (tem prioridade)
        $envHost = getenv('DB_HOST');
        $envName = getenv('DB_NAME');
        $envUser = getenv('DB_USER');
        if ($envHost && $envName && $envUser) {
            $env = ['host' => $envHost, 'database' => $envName, 'username' => $envUser];
            if (getenv('DB_PORT')) $env['port'] = getenv('DB_PORT');
            if (getenv('DB_PASS') !== false) $env['password'] = getenv('DB_PASS');
            return array_merge($defaults, $env);
        }

        // 2) Arquivo local (fora do versionamento)
        $localFile = __DIR__ . '/config.local.php';
        if (is_file($localFile)) {
            $local = require $localFile;
            if (is_array($local) && !empty($local['host'])) {
                return array_merge($defaults, $local);
            }
        }

        throw new Exception('Credenciais do banco não configuradas. Crie api/config/config.local.php a partir de config.local.example.php (ou defina as variáveis DB_HOST/DB_NAME/DB_USER/DB_PASS).');
    }

    private function __construct() {
        $cfg = self::loadConfig();
        try {
            $dsn = "mysql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']};charset={$cfg['charset']}";
            $options = [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ];

            $this->connection = new PDO($dsn, $cfg['username'], $cfg['password'], $options);
        } catch (PDOException $e) {
            throw new Exception("Erro de conexão: " . $e->getMessage());
        }
    }
    
    public static function getInstance() {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }
    
    public function getConnection() {
        return $this->connection;
    }
    
    // Previne clonagem
    private function __clone() {}
    
    // Previne deserialização
    public function __wakeup() {
        throw new Exception("Cannot unserialize singleton");
    }
}

// Função helper para obter conexão
function getDB() {
    return Database::getInstance()->getConnection();
}
?>
