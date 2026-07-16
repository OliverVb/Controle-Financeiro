<?php
/**
 * Geração de PIX estático (BR Code / EMV "Copia e Cola"), sem gateway externo.
 *
 * Segue o "Manual de Padrões para Iniciação do Pix" (BACEN). Funções puras
 * (sem banco) — cobertas por testes em tests/run_tests.php.
 *
 * A chave PIX NUNCA fica no código: vem de variáveis de ambiente
 * (PIX_CHAVE, PIX_NOME_RECEBEDOR, PIX_CIDADE) ou de api/config/pix.local.php
 * (fora do versionamento — copie de pix.local.example.php).
 */

/** Monta um campo TLV (ID + tamanho em 2 dígitos + valor). */
function pix_tlv($id, $value) {
    $len = str_pad((string) strlen($value), 2, '0', STR_PAD_LEFT);
    return $id . $len . $value;
}

/**
 * Deixa a string dentro do alfabeto aceito pelo padrão EMV (letras/números/
 * espaço, maiúsculas, sem acento) e limita o tamanho.
 */
function pix_sanitize($str, $maxLen) {
    $str = (string) $str;
    $translit = @iconv('UTF-8', 'ASCII//TRANSLIT', $str);
    if ($translit !== false) $str = $translit;
    $str = preg_replace('/[^A-Za-z0-9 ]/', '', $str);
    $str = strtoupper(trim(preg_replace('/\s+/', ' ', $str)));
    return mb_substr($str, 0, $maxLen);
}

/** Formata o valor como o EMV espera: ponto decimal, sem separador de milhar. */
function pix_format_amount($amount) {
    return number_format((float) $amount, 2, '.', '');
}

/**
 * CRC16/CCITT-FALSE (poly 0x1021, init 0xFFFF) — checksum final do payload.
 * Retorna 4 dígitos hexadecimais maiúsculos.
 */
function pix_crc16($payload) {
    $crc = 0xFFFF;
    $len = strlen($payload);
    for ($i = 0; $i < $len; $i++) {
        $crc ^= (ord($payload[$i]) << 8);
        for ($j = 0; $j < 8; $j++) {
            if (($crc & 0x8000) !== 0) {
                $crc = (($crc << 1) ^ 0x1021) & 0xFFFF;
            } else {
                $crc = ($crc << 1) & 0xFFFF;
            }
        }
    }
    return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}

/**
 * Monta o payload completo do BR Code (string "Copia e Cola"), já com o
 * CRC16 final. $key = chave Pix (CPF/e-mail/telefone/aleatória, sem formatar).
 */
function build_pix_payload($key, $receiverName, $city, $amount, $txid, $description = null) {
    $key = trim((string) $key);
    $receiverName = pix_sanitize($receiverName, 25) ?: 'RECEBEDOR';
    $city = pix_sanitize($city, 15) ?: 'CIDADE';
    $txid = pix_sanitize($txid, 25);
    if ($txid === '') $txid = '***';

    $merchantAccount = pix_tlv('00', 'br.gov.bcb.pix') . pix_tlv('01', $key);
    if ($description) {
        $merchantAccount .= pix_tlv('02', pix_sanitize($description, 40));
    }

    $additionalData = pix_tlv('05', $txid);

    $payload =
        pix_tlv('00', '01') .                              // Payload Format Indicator
        pix_tlv('01', '11') .                               // Ponto de iniciação: estático
        pix_tlv('26', $merchantAccount) .                   // Dados da conta Pix
        pix_tlv('52', '0000') .                             // Merchant Category Code
        pix_tlv('53', '986') .                              // Moeda: BRL
        pix_tlv('54', pix_format_amount($amount)) .         // Valor
        pix_tlv('58', 'BR') .                               // País
        pix_tlv('59', $receiverName) .                      // Nome do recebedor
        pix_tlv('60', $city) .                              // Cidade do recebedor
        pix_tlv('62', $additionalData);                     // txid

    $payload .= '6304'; // ID+tamanho fixos do campo de CRC, antes de calculá-lo
    return $payload . pix_crc16($payload);
}

/** Planos de assinatura disponíveis (fonte única de verdade de preço/duração). */
function subscription_plans() {
    return [
        'mensal' => ['label' => 'Mensal', 'amount' => 39.99, 'days' => 30],
        'anual'  => ['label' => 'Anual',  'amount' => 430.92, 'days' => 365],
    ];
}

/**
 * Carrega a configuração da chave Pix. Prioridade: variáveis de ambiente,
 * depois api/config/pix.local.php. Retorna null se nada estiver configurado
 * (o endpoint de checkout avisa o usuário sem quebrar o resto do site).
 */
function load_pix_config() {
    $defaults = ['key' => null, 'receiver_name' => 'RECEBEDOR', 'city' => 'CIDADE'];

    $envKey = getenv('PIX_CHAVE');
    if ($envKey) {
        return [
            'key' => $envKey,
            'receiver_name' => getenv('PIX_NOME_RECEBEDOR') ?: $defaults['receiver_name'],
            'city' => getenv('PIX_CIDADE') ?: $defaults['city'],
        ];
    }

    $localFile = __DIR__ . '/pix.local.php';
    if (is_file($localFile)) {
        $local = require $localFile;
        if (is_array($local) && !empty($local['key'])) {
            return array_merge($defaults, $local);
        }
    }

    return null;
}

/** Gera um txid alfanumérico incorporando o id do usuário (rastreável, único por tentativa). */
function generate_pix_txid($userId) {
    return pix_sanitize('U' . $userId . 'T' . substr(bin2hex(random_bytes(4)), 0, 8), 25);
}
?>
