# Confirmação de e-mail no ambiente local

O cadastro exige um servidor SMTP com autenticação e TLS. Configure no arquivo local `.env` do backend as variáveis abaixo. Preserve DATABASE_URL e as demais configurações. Não envie credenciais ao Git.

| Variável | Uso |
| --- | --- |
| SMTP_HOST | Endereço do servidor |
| SMTP_PORT | 587 para STARTTLS ou 465 para TLS direto |
| SMTP_USER | Usuário do serviço de envio |
| SMTP_PASS | Senha de aplicativo ou credencial SMTP fornecida pelo serviço |
| SMTP_FROM | E-mail do remetente autorizado |

Reinicie o backend após configurar. Sem configuração válida, o cadastro retorna 503 antes de acessar o banco. Se o servidor SMTP falhar durante a entrega, a conta pode ficar pendente. Repita o cadastro para tentar novamente.

1. Envie `email` e `password` por POST /auth/register. Guarde o `attemptId` da resposta 202 apenas no fluxo atual. O código chega por e-mail e não é retornado pela API.
2. Envie `email`, `attemptId` e `code` por POST /auth/verify-email. Use uma string de seis dígitos para conservar zeros iniciais. O sucesso retorna 204, sem iniciar sessão.
3. Para reenviar, repita o cadastro após 60 segundos e use o novo identificador. A tentativa anterior perde a validade. Uma conta já confirmada mantém a senha.

Cada código vale por dez minutos e cinco tentativas. O limite por IP é de dez chamadas por rota a cada minuto. Códigos e limites são locais ao processo. Reiniciar o servidor invalida as tentativas. Antes de usar várias instâncias, migre esse estado para armazenamento compartilhado com expiração e consumo atômico.

Use npm run build antes dos testes em um checkout novo. Os testes de cadastro simulam o envio e o banco.

## Nome preferido

Depois de confirmar o e-mail, entre com POST /auth/login. O app consulta GET /auth/me com o cookie de sessão. Se o nome estiver vazio, pede um nome ou apelido de até 60 caracteres. POST /auth/profile aceita somente o campo `name` e atualiza a conta verificada da sessão. A resposta 200 traz apenas `email` e `name`. O nome pode ser editado depois. POST /auth/logout encerra a sessão. Reiniciar a API local apaga as sessões em memória e preserva os nomes no banco.

## Minhas roças

Depois de aplicar a migração 002_create_farm com o usuário de migração, conceda leitura e inserção ao papel local da aplicação no PostgreSQL. A permissão é específica do ambiente.

~~~sql
GRANT SELECT, INSERT ON TABLE public."Farm" TO agromanage_app;
~~~

A sessão do navegador vale para o caminho /auth. GET /auth/farms lista as roças da conta por data de criação, das mais recentes para as mais antigas. POST /auth/farms recebe name, crop e municipality obrigatórios de até 80 caracteres cada e description opcional de até 100. O servidor determina o dono pela sessão e recusa campos extras. A resposta de criação usa o código 201. Ambas as rotas exigem login.

Para testar, crie uma roça fictícia em uma conta e reabra a lista. Entre com uma segunda conta e confira se aquela roça está ausente. O teste automatizado em test/farms.e2e-spec.ts usa um banco simulado.

## Lançamentos da roça

Após a migração 003_create_movement, o migrador concede acesso à tabela no ambiente local.

~~~sql
GRANT SELECT, INSERT ON TABLE public."Movement" TO agromanage_app;
~~~

GET e POST /auth/farms/:farmId/movements usam a sessão da conta proprietária. A API responde 401 sem sessão e 404 se a roça estiver ausente ou pertencer a outra conta. GET lista por data decrescente. POST exige type (receita ou despesa), valor inteiro positivo em centavos (amountCents até 99999999999), data civil (date em AAAA-MM-DD) e categoria (category até 50 caracteres). A descrição (description até 100 caracteres) é opcional.

O aplicativo calcula o resultado simples de todo o período em centavos. Para conferir, use o cenário fictício do milho em docs/requisitos.md. Em uma roça de teste vazia, R$ 650,00 de receitas e R$ 250,00 de despesas devem resultar em R$ 400,00. A edição e o filtro por datas ainda estão pendentes.
