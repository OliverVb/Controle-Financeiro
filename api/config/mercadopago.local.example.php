<?php
/**
 * MODELO das credenciais do Mercado Pago. Copie este arquivo para
 * "mercadopago.local.php" (no mesmo diretório) e preencha com o access
 * token real da sua conta.
 *
 *   cp mercadopago.local.example.php mercadopago.local.php
 *
 * Como conseguir o access token:
 *   1. Crie uma conta em https://www.mercadopago.com.br (aceita CPF, sem CNPJ)
 *   2. Acesse https://www.mercadopago.com.br/developers/panel/app
 *   3. Crie uma aplicação → copie o "Access Token"
 *      - Use o token de TESTE primeiro (começa com "TEST-") para validar
 *        o fluxo inteiro sem mexer com dinheiro de verdade.
 *      - Troque pelo token de PRODUÇÃO (começa com "APP_USR-") só quando
 *        já tiver testado uma compra de ponta a ponta com o de teste.
 *
 * O mercadopago.local.php NÃO deve ser versionado nem compartilhado.
 * Alternativamente, defina a variável de ambiente MP_ACCESS_TOKEN
 * (tem prioridade sobre este arquivo).
 */

return [
    'access_token' => 'TEST-0000000000000000-000000-00000000000000000000000000000000-000000000',
];
