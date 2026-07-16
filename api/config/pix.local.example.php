<?php
/**
 * MODELO da chave Pix de recebimento. Copie este arquivo para "pix.local.php"
 * (no mesmo diretório) e preencha com os dados reais.
 *
 *   cp pix.local.example.php pix.local.php
 *
 * O pix.local.php NÃO deve ser versionado nem compartilhado — é a chave
 * que recebe o dinheiro das assinaturas.
 * Alternativamente, defina as variáveis de ambiente PIX_CHAVE,
 * PIX_NOME_RECEBEDOR, PIX_CIDADE (têm prioridade sobre este arquivo).
 */

return [
    // Chave Pix tipo CPF: só os 11 dígitos, sem pontos/traço
    'key' => '00000000000',

    // Nome do recebedor como aparece no banco (sem acento, até 25 caracteres —
    // o gerador corta automaticamente se for maior)
    'receiver_name' => 'SEU NOME AQUI',

    // Cidade do recebedor (até 15 caracteres)
    'city' => 'SUA CIDADE',
];
