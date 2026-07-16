# FinControl Pro - Sistema de Controle Financeiro

Sistema completo de controle financeiro pessoal com tema escuro moderno.

## ðŸ“ Estrutura de Arquivos para Upload (KingHost)

```
public_html/
â”œâ”€â”€ index.html          # PÃ¡gina principal
â”œâ”€â”€ css/
â”‚   â””â”€â”€ styles.css      # Estilos (tema escuro)
â”œâ”€â”€ js/
â”‚   â”œâ”€â”€ api.js          # ComunicaÃ§Ã£o com backend
â”‚   â”œâ”€â”€ utils.js        # FunÃ§Ãµes utilitÃ¡rias
â”‚   â”œâ”€â”€ components.js   # Componentes visuais
â”‚   â””â”€â”€ app.js          # LÃ³gica principal
â”œâ”€â”€ api/
â”‚   â”œâ”€â”€ .htaccess       # ConfiguraÃ§Ã£o Apache
â”‚   â”œâ”€â”€ index.php       # Roteador da API
â”‚   â”œâ”€â”€ config/
â”‚   â”‚   â””â”€â”€ database.php # ConfiguraÃ§Ã£o do banco
â”‚   â””â”€â”€ endpoints/
â”‚       â”œâ”€â”€ categories.php
â”‚       â”œâ”€â”€ transactions.php
â”‚       â”œâ”€â”€ fixed_expenses.php
â”‚       â”œâ”€â”€ installments.php
â”‚       â”œâ”€â”€ bank_accounts.php
â”‚       â”œâ”€â”€ accounts_payable.php
â”‚       â”œâ”€â”€ accounts_receivable.php
â”‚       â”œâ”€â”€ budgets.php
â”‚       â”œâ”€â”€ goals.php
â”‚       â””â”€â”€ dashboard.php
â””â”€â”€ database/
    â””â”€â”€ setup.sql       # Script de criaÃ§Ã£o do banco
```

## ðŸš€ InstruÃ§Ãµes de Deploy no KingHost

### 1. Configurar o Banco de Dados

1. Acesse o **painel do KingHost**
2. VÃ¡ em **Bancos de Dados MySQL**
3. Acesse o **phpMyAdmin**
4. Selecione seu banco de dados
5. Clique em **Importar** ou **SQL**
6. Execute primeiro o arquivo `database/create_missing_tables.sql`
7. Use `database/setup.sql` apenas se quiser recriar tudo do zero

### 2. Configurar ConexÃ£o com o Banco

Edite o arquivo `api/config/database.php` com suas credenciais:

```php
private $host = 'SEU_HOST_MYSQL';      // Ex: mysql.seudominio.com.br
private $database = 'NOME_DO_BANCO';    // Nome do seu banco
private $username = 'USUARIO';          // UsuÃ¡rio do banco
private $password = 'SENHA';            // Senha do banco
```

### 3. Upload via FileZilla

1. Conecte ao FTP do KingHost:
   - Host: ftp.seudominio.com.br
   - UsuÃ¡rio: seu_usuario_ftp
   - Senha: sua_senha_ftp
   - Porta: 21

2. Navegue atÃ© `public_html/`

3. FaÃ§a upload de todos os arquivos mantendo a estrutura

### 4. Configurar .htaccess Principal (Opcional)

Se necessÃ¡rio, crie um `.htaccess` na raiz (`public_html/`):

```apache
RewriteEngine On
RewriteBase /

# Redireciona requisiÃ§Ãµes da API
RewriteRule ^api/(.*)$ api/index.php [QSA,L]

# Headers de seguranÃ§a
Header set X-Content-Type-Options "nosniff"
Header set X-Frame-Options "SAMEORIGIN"
```

## ðŸŽ¯ Funcionalidades

### Contas Fixas
- Cadastro de despesas mensais recorrentes
- Dia de vencimento fixo
- Status automÃ¡tico (vencida/em breve/a vencer)
- ResponsÃ¡vel (FabrÃ­cio, Raquel ou Ambos)

### PrestaÃ§Ãµes
- Parcelamentos com controle de parcelas
- BotÃ£o "Pagar Parcela" para registrar pagamentos
- Barra de progresso visual
- CÃ¡lculo automÃ¡tico do valor da parcela

### Dashboard
- Resumo financeiro do mÃªs
- Cards de contas fixas
- Cards de prestaÃ§Ãµes ativas
- Saldo total das contas

### Outras Funcionalidades
- TransaÃ§Ãµes (receitas e despesas)
- Contas a pagar e receber
- OrÃ§amentos mensais por categoria
- Metas financeiras
- Contas bancÃ¡rias
- Categorias personalizÃ¡veis

## ðŸŽ¨ Design

- Tema escuro moderno
- Cards estilizados com gradientes
- Badges de status coloridos
- Responsivo para mobile
- AnimaÃ§Ãµes suaves

## ðŸ”§ Tecnologias

- **Frontend**: HTML5, CSS3, JavaScript (Vanilla)
- **Backend**: PHP 7.4+
- **Banco de Dados**: MySQL 5.7+
- **Ãcones**: Font Awesome 6
- **Fontes**: Inter (Google Fonts)

## ðŸ“± Responsividade

O sistema Ã© totalmente responsivo e funciona em:
- Desktop
- Tablet
- Smartphone

## ðŸ” Credenciais do Banco

As credenciais **nÃ£o** ficam no cÃ³digo. Configure em `api/config/config.local.php`
(copie de `config.local.example.php`) ou nas variÃ¡veis de ambiente
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`.

```
Host: SEU_HOST_MYSQL
Database: SEU_USUARIO_DB
User: SEU_USUARIO_DB
Password: (definida em config.local.php â€” nunca versionar)
```

âš ï¸ **IMPORTANTE**: nunca compartilhe/versionar `config.local.php`. Troque a senha
periodicamente no painel da hospedagem.

## ðŸ’³ Assinaturas, Trial e Painel do Administrador

O sistema tem um perÃ­odo de teste gratuito de 3 dias para cada cadastro novo,
pagamento via Pix (QR Code estÃ¡tico) com aprovaÃ§Ã£o manual, e um painel de
administrador separado (`admin.html`) para controlar tudo isso.

### 1. Rodar a migraÃ§Ã£o

Execute **uma vez** no phpMyAdmin: `database/add_subscriptions.sql`.
Ele cria as tabelas de assinatura/auditoria e **nÃ£o bloqueia usuÃ¡rios que jÃ¡
existem** â€” todo mundo que jÃ¡ usava o sistema vira "ativo" automaticamente.

### 2. Tornar sua conta administradora

Depois de rodar a migraÃ§Ã£o, troque o e-mail abaixo pelo que vocÃª usa para
logar e rode no phpMyAdmin:

```sql
UPDATE users SET is_admin = 1 WHERE email = 'seu-email@aqui.com';
```

Sem isso, ninguÃ©m acessa `admin.html` (o backend recusa mesmo que alguÃ©m
tente acessar a URL diretamente).

### 3. Configurar sua chave Pix

Igual Ã s credenciais do banco â€” nunca fica no cÃ³digo:

```
cp api/config/pix.local.example.php api/config/pix.local.php
```

Edite `pix.local.php` com sua chave Pix (tipo CPF), nome e cidade. Ou defina
as variÃ¡veis de ambiente `PIX_CHAVE`, `PIX_NOME_RECEBEDOR`, `PIX_CIDADE`
(veja `.env.example`) â€” elas tÃªm prioridade sobre o arquivo local.

### 4. Configurar pagamento com cartÃ£o de crÃ©dito (Mercado Pago, opcional)

O Pix funciona sozinho sem esta etapa. Se tambÃ©m quiser aceitar cartÃ£o:

1. Crie uma conta em [mercadopago.com.br](https://www.mercadopago.com.br) â€” aceita CPF, sem precisar de CNPJ.
2. Acesse o [painel de aplicaÃ§Ãµes](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicaÃ§Ã£o (Checkout Pro) e copie o **Access Token**.
   - Nas contas atuais, o token de teste e o de produÃ§Ã£o sÃ£o **o mesmo** (prefixo `APP_USR-`). O que mantÃ©m o teste seguro Ã© pagar com **usuÃ¡rio de teste + cartÃµes de teste** (passo 5).
3. `cp api/config/mercadopago.local.example.php api/config/mercadopago.local.php` e cole o token. Ou defina a variÃ¡vel de ambiente `MP_ACCESS_TOKEN` (veja `.env.example`).
4. Execute **uma vez** no phpMyAdmin: `database/add_card_payments.sql`.
5. Teste **no domÃ­nio publicado** (nÃ£o em localhost â€” veja o aviso abaixo) usando os [cartÃµes de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/additional-content/your-integrations/test/cards). Ex.: Mastercard `5031 4332 1540 6351`, CVV `123`, validade qualquer data futura, nome do titular `APRO` (aprova) ou `OTHE` (recusa).

> âš ï¸ **O webhook precisa de um domÃ­nio pÃºblico.** A confirmaÃ§Ã£o automÃ¡tica do
> cartÃ£o chega por uma notificaÃ§Ã£o que o Mercado Pago envia ao seu servidor
> (`/api/mercadopago-webhook`). Em `localhost` o Mercado Pago nÃ£o consegue te
> alcanÃ§ar, entÃ£o o pagamento nunca Ã© confirmado. Teste sempre no site publicado
> (KingHost), nÃ£o na mÃ¡quina local.

Diferente do Pix, o cartÃ£o **nÃ£o passa pela sua aprovaÃ§Ã£o manual** â€” o Mercado Pago
confirma o pagamento automaticamente (aprovado/recusado na hora pela bandeira do
cartÃ£o) e um webhook libera o acesso sozinho.

### 5. Como funciona o fluxo

1. UsuÃ¡rio se cadastra â†’ 3 dias de trial, com um aviso (fechÃ¡vel) lembrando de assinar.
2. Depois de 3 dias sem assinar, o acesso Ã© bloqueado e um modal (sem opÃ§Ã£o de fechar) pede o pagamento.
3. UsuÃ¡rio escolhe o plano (Mensal R$ 39,99 ou Anual R$ 430,92) e a forma de pagamento:
   - **Pix**: recebe o QR Code, paga no prÃ³prio banco e clica em "JÃ¡ realizei o pagamento" (pode anexar comprovante) â€” fica pendente atÃ© vocÃª aprovar manualmente em `admin.html`.
   - **CartÃ£o de crÃ©dito**: Ã© redirecionado ao Checkout do Mercado Pago; a aprovaÃ§Ã£o Ã© automÃ¡tica e o acesso libera sozinho em segundos.
4. Toda aprovaÃ§Ã£o/recusa/ativaÃ§Ã£o/desativaÃ§Ã£o fica registrada na aba **Auditoria** do painel (as automÃ¡ticas do cartÃ£o ficam rastreadas na prÃ³pria assinatura, com o id do pagamento do Mercado Pago).

âš ï¸ **A aprovaÃ§Ã£o do Pix Ã© manual de propÃ³sito**: o sistema nÃ£o valida esse
pagamento sozinho, entÃ£o confira sempre o extrato antes de aprovar. JÃ¡ o cartÃ£o
Ã© validado pelo prÃ³prio Mercado Pago â€” por isso Ã© liberado na hora.

## ðŸ“ž Suporte

Em caso de problemas, verifique:
1. Se o PHP estÃ¡ na versÃ£o 7.4 ou superior
2. Se as extensÃµes PDO e PDO_MySQL estÃ£o ativas
3. Se as credenciais do banco estÃ£o corretas
4. Se o arquivo .htaccess estÃ¡ sendo processado

---

Desenvolvido com â¤ï¸ para controle financeiro pessoal

