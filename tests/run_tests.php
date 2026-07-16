<?php
/**
 * Testes dos cálculos financeiros críticos.
 * Rodar:  php tests/run_tests.php   (sai com código 1 se algo falhar)
 *
 * Cobre apenas funções puras (sem banco): arredondamento de parcelas,
 * projeção de fluxo de caixa, sinal de lançamentos, validações e slugs.
 */

require_once __DIR__ . '/../api/config/schema.php';
require_once __DIR__ . '/../api/config/ledger.php';
require_once __DIR__ . '/../api/endpoints/transactions.php';
require_once __DIR__ . '/../api/endpoints/installments.php';
require_once __DIR__ . '/../api/endpoints/insights.php';
require_once __DIR__ . '/../api/endpoints/people.php';
require_once __DIR__ . '/../api/endpoints/monthly_history.php';
require_once __DIR__ . '/../api/config/pix.php';
require_once __DIR__ . '/../api/config/mercadopago.php';

$failures = 0;
$total = 0;

function check($label, $actual, $expected) {
    global $failures, $total;
    $total++;
    $ok = $actual === $expected;
    // comparação tolerante para floats
    if (!$ok && is_float($expected) && is_numeric($actual)) {
        $ok = abs((float) $actual - $expected) < 0.001;
    }
    if ($ok) {
        echo "  OK   {$label}\n";
    } else {
        $failures++;
        echo "  FAIL {$label}\n       esperado: " . var_export($expected, true) . "\n       obtido:   " . var_export($actual, true) . "\n";
    }
}

echo "── installment_value (parcela com ajuste na última) ──\n";
check('100 / 3, parcela comum', installment_value(100, 3), 33.33);
check('100 / 3, última parcela absorve diferença', installment_value(100, 3, 3), 33.34);
check('soma das 3 parcelas fecha 100', installment_value(100, 3, 1) + installment_value(100, 3, 2) + installment_value(100, 3, 3), 100.0);
check('1200 / 12, parcela exata', installment_value(1200, 12), 100.0);
check('1200 / 12, última igual', installment_value(1200, 12, 12), 100.0);
check('999.99 / 7, soma fecha', round(installment_value(999.99, 7) * 6 + installment_value(999.99, 7, 7), 2), 999.99);
check('divisão por zero protegida', installment_value(500, 0), 500.0);

echo "── installment_validate_input ──\n";
check('sem nome', installment_validate_input(['total_amount' => 10, 'total_installments' => 2]), 'Informe o nome da prestação');
check('valor zero', installment_validate_input(['name' => 'X', 'total_amount' => 0, 'total_installments' => 2]), 'Informe um valor total maior que zero');
check('parcelas zero', installment_validate_input(['name' => 'X', 'total_amount' => 10, 'total_installments' => 0]), 'O total de parcelas deve ser no mínimo 1');
check('entrada válida', installment_validate_input(['name' => 'X', 'total_amount' => 10, 'total_installments' => 2]), null);

echo "── tx_validate_input (transações) ──\n";
check('sem descrição', tx_validate_input(['amount' => 10, 'type' => 'expense', 'date' => '2026-07-07']), 'Informe a descrição');
check('valor negativo', tx_validate_input(['description' => 'X', 'amount' => -5, 'type' => 'expense', 'date' => '2026-07-07']), 'Informe um valor maior que zero');
check('tipo inválido', tx_validate_input(['description' => 'X', 'amount' => 5, 'type' => 'foo', 'date' => '2026-07-07']), 'Tipo inválido (use income ou expense)');
check('data inválida', tx_validate_input(['description' => 'X', 'amount' => 5, 'type' => 'expense', 'date' => '07/07/2026']), 'Data inválida (formato AAAA-MM-DD)');
check('entrada válida', tx_validate_input(['description' => 'X', 'amount' => 5, 'type' => 'expense', 'date' => '2026-07-07']), null);

echo "── tx_signed_amount (sinal do lançamento) ──\n";
check('receita positiva', tx_signed_amount('income', 100), 100.0);
check('despesa negativa', tx_signed_amount('expense', 100), -100.0);
check('aceita string', tx_signed_amount('expense', '55.5'), -55.5);

echo "── undo_later_transactions (reconstrução de saldo histórico) ──\n";
check('sem lançamentos posteriores, saldo não muda', undo_later_transactions(1000, []), 1000.0);
check('desfaz uma despesa posterior (soma de volta)', undo_later_transactions(700, [
    ['type' => 'expense', 'amount' => 300],
]), 1000.0);
check('desfaz uma receita posterior (subtrai de volta)', undo_later_transactions(1200, [
    ['type' => 'income', 'amount' => 200],
]), 1000.0);
// As 3 transações depois do corte tiraram líquido 250 do saldo atual
// (-100 +50 -200 = -250); desfazer devolve os 250 → saldo histórico 1100
check('desfaz várias em sequência (mistura receita/despesa)', undo_later_transactions(850, [
    ['type' => 'expense', 'amount' => 100],
    ['type' => 'income', 'amount' => 50],
    ['type' => 'expense', 'amount' => 200],
]), 1100.0);
check('lida com valores em string (vindos do banco)', undo_later_transactions('500.00', [
    ['type' => 'expense', 'amount' => '50.00'],
]), 550.0);

/** Parser TLV simples, só para os testes conferirem o que foi montado. */
function _test_parse_tlv($str) {
    $fields = [];
    $i = 0;
    $len = strlen($str);
    while ($i < $len) {
        $id = substr($str, $i, 2);
        $size = (int) substr($str, $i + 2, 2);
        $value = substr($str, $i + 4, $size);
        $fields[$id] = $value;
        $i += 4 + $size;
    }
    return $fields;
}

echo "── pix_crc16 (checksum EMV) ──\n";
check('determinístico (mesma entrada, mesmo resultado)', pix_crc16('TESTE123'), pix_crc16('TESTE123'));
check('sensível a qualquer mudança no payload', pix_crc16('TESTE123') === pix_crc16('TESTE124'), false);
check('sempre 4 caracteres hexadecimais maiúsculos', (bool) preg_match('/^[0-9A-F]{4}$/', pix_crc16('abc')), true);

echo "── pix_sanitize (alfabeto EMV) ──\n";
check('remove acentos', pix_sanitize('João da Silva', 30), 'JOAO DA SILVA');
check('remove símbolos não permitidos', pix_sanitize("O'Brien & Cia. #1", 30), 'OBRIEN CIA 1');
check('trunca no tamanho máximo', strlen(pix_sanitize(str_repeat('A', 40), 15)), 15);
check('espaços múltiplos viram um só', pix_sanitize('A    B', 10), 'A B');

echo "── pix_format_amount ──\n";
check('sempre 2 casas decimais, ponto', pix_format_amount(39.99), '39.99');
check('sem separador de milhar', pix_format_amount(1234.5), '1234.50');
check('aceita string numérica', pix_format_amount('430.92'), '430.92');

echo "── build_pix_payload (estrutura do BR Code) ──\n";
$payload = build_pix_payload('12345678900', 'Fabricio Oliveira', 'Sao Paulo', 39.99, 'TXID123', 'Assinatura Mensal');

check('CRC final bate com o recalculado (payload não corrompido)',
    substr($payload, -4), pix_crc16(substr($payload, 0, -4)));

$top = _test_parse_tlv($payload);
check('campo 00 = Payload Format Indicator "01"', $top['00'] ?? null, '01');
check('campo 01 = ponto de iniciação estático "11"', $top['01'] ?? null, '11');
check('campo 52 = MCC "0000"', $top['52'] ?? null, '0000');
check('campo 53 = moeda BRL "986"', $top['53'] ?? null, '986');
check('campo 54 = valor "39.99"', $top['54'] ?? null, '39.99');
check('campo 58 = país "BR"', $top['58'] ?? null, 'BR');
check('campo 59 = nome do recebedor', $top['59'] ?? null, 'FABRICIO OLIVEIRA');
check('campo 60 = cidade', $top['60'] ?? null, 'SAO PAULO');

$merchantAccount = _test_parse_tlv($top['26'] ?? '');
check('GUI do Pix correto', $merchantAccount['00'] ?? null, 'br.gov.bcb.pix');
check('chave Pix correta dentro do campo 26', $merchantAccount['01'] ?? null, '12345678900');

$additionalData = _test_parse_tlv($top['62'] ?? '');
check('txid correto dentro do campo 62', $additionalData['05'] ?? null, 'TXID123');

check('txid vazio vira "***" (nunca fica em branco)',
    _test_parse_tlv(_test_parse_tlv(build_pix_payload('123', 'X', 'Y', 10, ''))['62'])['05'] ?? null, '***');

echo "── generate_pix_txid ──\n";
$txid1 = generate_pix_txid(42);
$txid2 = generate_pix_txid(42);
check('inclui o id do usuário', strpos($txid1, 'U42') === 0, true);
check('gera valores diferentes a cada chamada (não colide entre tentativas)', $txid1 === $txid2, false);
check('cabe no limite de 25 caracteres do campo EMV', strlen($txid1) <= 25, true);

echo "── subscription_plans (preços) ──\n";
$plans = subscription_plans();
check('plano mensal R$ 39,99', $plans['mensal']['amount'], 39.99);
check('plano anual R$ 430,92', $plans['anual']['amount'], 430.92);
check('anual sai mais barato por mês que o mensal avulso',
    ($plans['anual']['amount'] / 12) < $plans['mensal']['amount'], true);
check('anual = 365 dias, mensal = 30 dias', [$plans['mensal']['days'], $plans['anual']['days']], [30, 365]);

echo "── mp_build_preference_payload (Mercado Pago, sem rede) ──\n";
$pref = mp_build_preference_payload(
    'Assinatura Mensal - Controle de Financas', 39.99, 42,
    ['success' => 'https://x.com/ok', 'failure' => 'https://x.com/no', 'pending' => 'https://x.com/wait'],
    'https://x.com/webhook'
);
check('1 item na preferência', count($pref['items']), 1);
check('valor do item bate com o plano', $pref['items'][0]['unit_price'], 39.99);
check('moeda BRL', $pref['items'][0]['currency_id'], 'BRL');
check('external_reference vira string (id da assinatura pendente)', $pref['external_reference'], '42');
check('back_urls repassadas sem alteração', $pref['back_urls']['success'], 'https://x.com/ok');
check('notification_url repassada', $pref['notification_url'], 'https://x.com/webhook');
check('auto_return em pagamento aprovado', $pref['auto_return'], 'approved');
check('boleto/lotérica excluídos (só cartão)', $pref['payment_methods']['excluded_payment_types'], [['id' => 'ticket'], ['id' => 'atm']]);

check('arredonda valor para 2 casas', mp_build_preference_payload('X', 39.999, 1, [], '')['items'][0]['unit_price'], 40.0);

echo "── insights_clamp_day ──\n";
check('dia 31 trava em 28', insights_clamp_day(31), 28);
check('dia 0 vira 1', insights_clamp_day(0), 1);
check('dia 15 mantém', insights_clamp_day(15), 15);

echo "── insights_installment_dates ──\n";
$dates = insights_installment_dates(10, 3, '2026-07-07');
check('3 parcelas a partir de 07/07 (dia 10 ainda não passou)', $dates, ['2026-07-10', '2026-08-10', '2026-09-10']);
$dates = insights_installment_dates(5, 2, '2026-07-07');
check('dia 5 já passou → começa em agosto', $dates, ['2026-08-05', '2026-09-05']);
$dates = insights_installment_dates(31, 2, '2026-11-15');
check('dia 31 clampa em 28 e vira o ano', $dates, ['2026-11-28', '2026-12-28']);
$dates = insights_installment_dates(15, 1, '2026-12-20');
check('virada de ano', $dates, ['2027-01-15']);

echo "── insights_accumulate_series (projeção) ──\n";
$s = insights_accumulate_series(1000, ['2026-07-08' => -300, '2026-07-09' => 500], '2026-07-07', 4, 0);
check('saldo dia 1 (sem evento)', $s['days'][0]['balance'], 1000.0);
check('saldo dia 2 (paga 300)', $s['days'][1]['balance'], 700.0);
check('saldo dia 3 (recebe 500)', $s['days'][2]['balance'], 1200.0);
check('menor saldo', $s['min_balance'], 700.0);
check('data do menor saldo', $s['min_date'], '2026-07-08');
check('sem negativo', $s['first_negative_date'], null);

$s = insights_accumulate_series(100, ['2026-07-09' => -500], '2026-07-07', 5, 0);
check('detecta primeiro dia negativo', $s['first_negative_date'], '2026-07-09');
check('menor saldo negativo', $s['min_balance'], -400.0);

$s = insights_accumulate_series(100, [], '2026-07-07', 3, -10);
check('deriva diária aplicada a partir do 2º dia', $s['days'][2]['balance'], 80.0);

echo "── people_make_slug ──\n";
check('acentos e espaços', people_make_slug('João da Silva'), 'joao_da_silva');
check('só símbolos vira fallback', people_make_slug('!!!'), 'pessoa');

echo "── generate_uuid_v4 ──\n";
$uuid = generate_uuid_v4();
check('formato UUID v4', preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $uuid), 1);

echo "\n{$total} testes, {$failures} falha(s)\n";
exit($failures > 0 ? 1 : 0);
?>
