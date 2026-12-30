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

O aplicativo calcula o resultado simples de todo o período em centavos. Para conferir, use o cenário fictício do milho em docs/requisitos.md. Em uma roça de teste vazia, R$ 650,00 de receitas e R$ 250,00 de despesas devem resultar em R$ 400,00. O aplicativo filtra os lançamentos por período.

## Histórico de correções

Aplique as migrações 004_movement_history e 005_movement_deletion, nessa ordem, antes de iniciar a API atualizada. No PostgreSQL local, o migrador concede as permissões abaixo ao app.

~~~sql
GRANT SELECT, INSERT ON TABLE public."MovementRevision" TO agromanage_app;
~~~

O original permanece em Movement. POST /auth/farms/:farmId/movements/:movementId/corrections recebe os mesmos campos do cadastro e a versão atual em version, começando em zero. A correção cria uma única linha com a próxima versão. A chave composta por lançamento e versão impede correções simultâneas de sobrescreverem uma à outra. Se receber 409, reabra a roça para consultar a versão atual.

A listagem devolve uma linha por lançamento com os valores atuais e as versões anteriores em history, da correção mais recente à mais antiga. Cada item do histórico traz os dados anteriores e o instante da substituição em changedAt. Apenas o valor atual entra no cálculo do resultado.

## Exclusão lógica

POST /auth/farms/:farmId/movements/:movementId/deletions recebe apenas a versão atual, por exemplo `{"version":1}`. A conta proprietária recebe 201 com o identificador e `deleted: true`. Uma nova revisão guarda os últimos valores salvos e marca o lançamento como excluído. A listagem omite esse lançamento. Não é preciso conceder UPDATE ou DELETE à aplicação.

Sem sessão, a resposta é 401. Um lançamento inexistente, excluído ou de outra conta retorna 404. Uma versão desatualizada ou uma gravação concorrente retorna 409. Reabra a roça para conferir os dados antes de tentar novamente. Não há rota de restauração.

## Consulta compartilhada por roça

Aplicar 006_farm_members antes de iniciar a API atualizada. Na instalação local, o migrador concede apenas leitura do vínculo nesta etapa.

~~~sql
GRANT SELECT ON TABLE public."FarmMember" TO agromanage_app;
~~~

Farm.ownerId continua identificando o responsável. FarmMember usa o par farmId e userId como chave. O papel padrão é reader. Um vínculo com revokedAt preenchido não dá acesso. A migração não cria vínculos para roças existentes.

GET /auth/farms lista as roças próprias e as compartilhadas com vínculo ativo, indicando role (owner, reader ou contributor) sem expor identificadores de outras contas. POST /auth/farms retorna owner e usa a conta da sessão. GET /auth/farms/:farmId/movements entrega aos membros apenas os valores atuais de lançamentos ativos, com history vazio e sem version. O responsável mantém o histórico das correções.

Aplique 008_movement_authors antes de iniciar a API. O responsável e o colaborador ativo podem registrar receitas e despesas. A listagem inclui canCreate igual a true para o colaborador. O leitor só consulta. Apenas o responsável corrige ou exclui. A criação verifica o vínculo com bloqueio FOR SHARE na transação. A sessão determina a autoria de lançamentos e revisões. authorName e changedBy mostram o nome atual do perfil ou null quando indisponível. Registros anteriores continuam sem autor atribuído. Operações sem vínculo ou fora da permissão respondem 404.

## Convites por e-mail

Após 006, aplique 007_farm_invitations. Mantenha SELECT em FarmMember e conceda as permissões adicionais abaixo com a conta de migração local.

~~~sql
GRANT SELECT, INSERT ON TABLE public."FarmInvitation" TO agromanage_app;
GRANT UPDATE ("status", "closedAt") ON TABLE public."FarmInvitation" TO agromanage_app;
GRANT INSERT ON TABLE public."FarmMember" TO agromanage_app;
GRANT UPDATE ("role", "joinedAt", "revokedAt") ON TABLE public."FarmMember" TO agromanage_app;
~~~

- POST /auth/farms/:farmId/invitations recebe email e role (reader por padrão ou contributor). Somente o responsável convida. Um reenvio após um minuto substitui o convite anterior. A resposta 201 contém notification igual a sent quando o SMTP aceita a mensagem ou failed quando o aviso falha. O convite continua na caixa do destinatário. A mensagem não inclui dados da roça nem concede acesso por link.
- GET /auth/farms/:farmId/invitations lista os convites pendentes do responsável. GET /auth/invitations lista os recebidos pelo e-mail confirmado da sessão, mesmo quando a conta foi criada depois do convite.
- POST /auth/invitations/:id/accept e POST /auth/invitations/:id/decline são exclusivos do destinatário. POST /auth/invitations/:id/cancel é reservado ao responsável que convidou. As decisões usam a sessão e não exigem corpo. Apenas aceitar cria ou reativa o vínculo com o papel salvo. A validade é de sete dias. Convites encerrados ou vencidos não podem ser usados.
- O índice parcial da migração mantém um convite pendente por endereço e roça. O prazo é conferido na consulta e na decisão. O reenvio marca como expirado um convite antigo vencido. Uma disputa de gravação pode retornar 409. Atualize a lista antes de tentar novamente.
- GET /auth/farms/:farmId/access é exclusivo do responsável. Retorna participants (responsável e vínculos ativos, com nome, e-mail e função) e invitations (convites pendentes válidos) na mesma transação.
- POST /auth/farms/:farmId/access recebe userId, joinedAt e currentRole do participante exibido e action (reader, contributor ou revoke). O responsável só pode alterar outro participante ativo daquela roça. A data de entrada e a função atual devem coincidir para evitar aplicar uma confirmação antiga a outro vínculo. A remoção grava revokedAt sem apagar lançamentos ou versões. Um novo acesso requer novo convite e aceite.
- A interface de convites está integrada à prévia local. Para testes sem envio real, substitua VerificationMail no módulo de testes. Não convide usuários reais nesta etapa de desenvolvimento.

## Foto de perfil local

GET /auth/photo retorna photo com uma miniatura JPEG em base64 ou null. POST /auth/photo recebe o mesmo campo, com null para remover. A conta vem da sessão. Os dois endpoints usam Cache-Control no-store. A imagem de entrada tem limite de 90.000 caracteres base64 e 262.144 pixels. Sharp reprocessa a miniatura para 224 × 224 sem copiar os metadados.

O servidor local grava um arquivo por conta em ~/.agromanage/photos, fora da pasta pública e do repositório. Para uma implantação, prever armazenamento persistente privado, backup e remoção junto com a conta.

## Partilha por roça

Depois da migração 009_farm_split, conceda GRANT SELECT, INSERT ON TABLE public."FarmSplit" TO agromanage_app; com a conta de migração. GET /auth/farms/:farmId/split entrega a versão mais recente para o responsável e membros ativos. Sem regra, retorna version 0 e shares vazio. POST na mesma rota aceita apenas o responsável. Envie version atual e shares com pelo menos dois objetos contendo name distinto e share inteiro em centésimos de ponto percentual, somando 10000. Cada gravação cria uma versão. Conflitos retornam 409. Não há pagamento ou fechamento contábil. A regra atual se aplica a qualquer período simulado.

## Reenvio de lançamentos

POST /auth/farms/:farmId/movements aceita requestId UUID v4 gerado uma vez por novo formulário. O servidor deriva a chave do lançamento a partir de roça, conta autenticada e requestId. A chave primária e a inserção com skipDuplicates evitam duplicação mesmo em solicitações simultâneas. A autorização é verificada em cada tentativa. Um reenvio com os mesmos campos originais retorna o estado atual do lançamento com 201. Dados divergentes ou lançamento excluído retornam 409. Clientes antigos que omitem requestId não contam com a proteção.

## Recuperação de senha

POST /auth/forgot-password recebe email. A resposta 202 com attemptId é igual para endereços válidos cadastrados ou desconhecidos. Só contas confirmadas recebem o código. O envio usa o SMTP existente em segundo plano. A resposta indica recebimento do pedido e não comprova entrega. Falhas de envio geram um aviso sem dados da conta.

POST /auth/reset-password recebe email, attemptId, code e password. Um código de seis dígitos vale por dez minutos, com cinco tentativas e intervalo mínimo de um minuto para reenvio. O novo pedido substitui o anterior. Os códigos ficam na memória do processo, independentes do cadastro. Reiniciar a API invalida os pedidos. O hash anterior deve corresponder ao da conta no momento da atualização. A resposta 204 indica troca e revogação das sessões existentes. É preciso entrar de novo.

Antes de escalar para múltiplas instâncias, planejar estado compartilhado de sessões e tentativas, fila de entrega e monitoramento. test/recovery.e2e-spec.ts usa envio simulado.

## Edição, arquivamento e reabertura de roças

Aplique 010_farm_lifecycle e, como migrador, conceda apenas as colunas usadas pela edição.

```sql
GRANT UPDATE ("name","crop","municipality","description","version","archivedAt") ON TABLE public."Farm" TO agromanage_app;
```

POST /auth/farms/:farmId/settings exige a sessão do responsável, a version exibida e action igual a edit, archive ou reopen. Para edit, inclua name, crop, municipality e description. A atualização confere proprietário, versão e estado na mesma escrita. A resposta 409 indica dados desatualizados.

Arquivar cancela os convites pendentes na mesma transação. Participantes ativos continuam consultando lançamentos e a regra de partilha. A API bloqueia gravações financeiras, alteração da regra, edição da roça, novos convites e trocas de papel enquanto arquivada. É possível remover acesso. Reabrir preserva vínculos ativos e não reativa convites. O bloqueio FOR SHARE na roça coordena o arquivamento com gravações concorrentes.

### Colheitas
GET e POST /auth/farms/:farmId/harvests. Consulta por responsável ou membro ativo, inclusão por responsável ou colaborador em roça ativa. Migração 011 e GRANT SELECT, INSERT ON TABLE public."Harvest" TO agromanage_app. Sem gravação financeira. O POST espera requestId UUID v4, date AAAA-MM-DD, unit (saco, caixa, kg, t), quantityMilli em milésimos da unidade e unitGrams em gramas por embalagem ou null para kg e t. Repetir a chave com os mesmos dados preserva um único registro por roça e autor.

### Vendas
GET e POST /auth/farms/:farmId/sales. Mesmas permissões de participação das colheitas. Requer 012_sales e SELECT, INSERT em public."Sale" para agromanage_app. POST usa os campos de colheita e priceCents por unidade. O saldo usa gramas por roça a partir dos lançamentos ativos, respeitando o fim de cada dia desde a data da venda. Se insuficiente, a resposta 409 com warning não grava nada. Reenvie os mesmos dados e requestId com confirmation igual ao token recebido somente após confirmação explícita. A API revalida o saldo sob bloqueio da roça. A venda e a receita são atômicas. Correção por cancelamento da receita vinculada pelo responsável e novo registro.

### Safras
Migração 013_seasons. GRANT SELECT, INSERT ON TABLE public."Season" TO agromanage_app. A migração inclui Safra inicial em cada roça e uma função que cria a primeira safra de roças novas. GET /auth/farms/:farmId/seasons lista as safras por ordem decrescente de criação. POST com name e crop é restrito ao responsável de roça ativa. Lançamentos, correções, exclusões, colheitas e vendas recebem ?season=N. O valor omitido aponta para 1 por compatibilidade. A identificação é composta pelo número e pela roça. A partilha continua configurada por roça.

### Produção e recebimentos

Após 013, aplicar 014_production_flow com a conta migradora e conceder `GRANT SELECT, INSERT ON TABLE public."Receipt" TO agromanage_app;`. As novas colunas em Harvest e Sale usam as permissões das tabelas existentes. Os endpoints abaixo ficam sob `/auth/farms/:farmId` e usam `?season=N`.

- GET sales reúne vendas ativas, parcelas, entradas e saídas físicas da safra. O estoque em gramas considera colheitas menos saídas e vendas ativas. GET harvests continua restrito a colheitas.
- POST harvests guarda uma colheita sem venda. POST sales pode receber harvestMilli para incluir a colheita inteira no mesmo dia e unidade da venda. O valor vendido nunca supera a colheita nessa modalidade. O registro conjunto cria uma colheita, uma venda e um lançamento de receita numa transação. Sem harvestMilli, vende do estoque com o aviso de falta já existente.
- Em sales, receivedCents é o pagamento inicial em centavos. Zero indica venda a prazo. Null na consulta indica pagamento desconhecido, inclusive vendas antigas. buyer e dueDate são opcionais. Todos os participantes com acesso de leitura podem ver esses campos. Evite dados pessoais desnecessários.
- POST sales/receipts usa requestId, saleId, amountCents e date. Cada parcela pertence a uma venda ativa da mesma roça e safra, com pagamento inicial conhecido. Não gera receita adicional. A soma não pode ultrapassar o total, inclusive em acessos simultâneos.
- POST sales/outflows recebe os campos de colheita, kind (perda, consumo, doacao ou ajuste) e reason obrigatório para ajuste de saída. Exige estoque disponível. Sem efeito financeiro.
- Reutilize o mesmo requestId UUID v4 ao reenviar a mesma operação. Responsável e colaborador ativo podem registrar em roça ativa. Leitores e participantes de roças arquivadas só consultam.
- Cancelar venda é uma revisão do lançamento pelo responsável. Com pagamento conhecido positivo, a primeira tentativa retorna 409 e receivedCents. Só reenviar com checkedCents igual ao valor conferido após confirmação explícita. A baixa devolve o peso ao estoque, preserva a colheita e mantém as parcelas no banco. Não há estorno bancário.

Teste de regressão com dados fictícios em banco descartável. Colher 50 sacos de 60 kg e vender 30 a R$ 200 com R$ 2.000 recebidos. Conferir 1.200 kg e R$ 4.000 em aberto. Repetir a requisição e conferir uma venda. Receber o saldo, repetir e conferir uma parcela. Vender mais 5 sacos e registrar consumo de um. Esperado 840 kg, duas receitas somando R$ 7.000 e nenhuma pendência.

### Pagamentos de despesas

Após a migração 014, aplique 015_expense_payments com a conta migradora antes de reiniciar o serviço. Conceda `GRANT SELECT, INSERT ON TABLE public."ExpensePayment" TO agromanage_app;`. A conta de uso mantém as permissões existentes em Movement. O campo initialPaidCents é nulo para pagamentos desconhecidos e zero para despesas a prazo.

Em /auth/farms/:farmId/movements, consulte GET com season=N e payments=1 para receber {rows} com pagamentos. Sem payments=1 a resposta continua em lista. Ao criar uma despesa, envie requestId e initialPaidCents em centavos entre zero e o total. Pagamento inicial positivo usa a data da despesa. POST /auth/farms/:farmId/movements/:movementId/payments?season=N recebe requestId, date e amountCents. Reenvie o mesmo UUID v4 na mesma tentativa. Cada pagamento exige uma despesa ativa com valor inicial conhecido. Não gera outro lançamento. Leitores e membros de roças arquivadas apenas consultam. O autor identifica quem registrou, sem inferir quem financiou.

O responsável pode corrigir descrição, categoria e total respeitando o montante pago. Com pagamentos, a data permanece fixa. A exclusão lógica pede conferência do total pago com checkedCents no reenvio e preserva o histórico. O aplicativo não executa transferências.
