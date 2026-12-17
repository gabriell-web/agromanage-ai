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
