<?php
/**
 * MODELO de credenciais do banco. Copie este arquivo para "config.local.php"
 * (no mesmo diretório) e preencha com os dados reais do seu MySQL.
 *
 *   cp config.local.example.php config.local.php
 *
 * O config.local.php NÃO deve ser versionado nem compartilhado.
 * Alternativamente, defina as variáveis de ambiente DB_HOST, DB_PORT,
 * DB_NAME, DB_USER, DB_PASS (têm prioridade sobre este arquivo).
 */

return [
    'host'     => 'localhost',
    'port'     => '3306',
    'database' => 'SEU_BANCO',
    'username' => 'SEU_USUARIO',
    'password' => 'SUA_SENHA',
    'charset'  => 'utf8mb4',
];
