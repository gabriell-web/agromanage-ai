# AgroManage AI no Expo

O app usa a API do AgroManage para cadastro, confirmação de e-mail, login, perfil, roças e lançamentos. A versão web local depende da API em execução na porta 3000. O backend está na branch `feature/database`. Consulte `backend/AUTH.md` nessa branch para configurar o ambiente local.

## Abrir no notebook

Na pasta `mobile`, execute `npm ci` na primeira instalação após clonar. Rode `npx expo start --localhost --max-workers 1` e abra [a prévia local](http://localhost:8081). Ctrl+C encerra o Expo. A prévia web não comprova funcionamento em aparelhos Android ou iOS.

## Conta e suporte

No primeiro login, informe um nome ou apelido. Depois disso, o app abre em **Minhas roças**. O menu ao lado da saudação mostra o perfil, o e-mail da conta, a edição de nome, a ajuda e a opção de sair.

Para mostrar o contato em **Ajuda e suporte**, configure `EXPO_PUBLIC_SUPPORT_EMAIL` em `mobile/.env.local` antes de iniciar o Expo e no ambiente de cada build. Use apenas o endereço público destinado ao atendimento. Nunca coloque a senha do remetente no aplicativo. O botão **Escrever e-mail** usa o aplicativo de e-mail do dispositivo. A pessoa revisa e envia a mensagem.

## Conferir os lançamentos

1. Entre na conta de teste e selecione uma roça em **Minhas roças**.
2. Toque em **Todo o período** e escolha **Hoje**, **Esta semana** ou **Este mês**. A semana começa na segunda e termina no domingo.
3. Para escolher datas, use dia/mês/ano e toque em **Aplicar filtro**. Os dois dias contam. Deixe uma das datas vazia para consultar somente a partir de um dia ou até um dia. **Limpar** volta a mostrar todos os lançamentos.
4. Confira a lista e os totais. O app calcula receitas menos despesas em centavos com os lançamentos da roça que atendem ao filtro. O filtro vale enquanto essa roça estiver aberta. Um novo lançamento salvo fora das datas escolhidas aparece ao limpar o filtro.

No [cenário fictício de novembro de 2026](../docs/requisitos.md), o mês inteiro resulta em R$ 400,00. Só em 30/11 aparece a venda de R$ 650,00. De 25/11 a 27/11 aparecem duas despesas que somam R$ 130,00. O app não cria esses dados automaticamente.

## Corrigir ou excluir um lançamento

Em uma roça de teste, abra **Corrigir**. Para atualizar os dados, toque em **Salvar correção**. Confira o valor anterior em **Histórico**. Só a versão atual entra no saldo.

Para retirar o lançamento, escolha **Excluir lançamento**. A confirmação mostra o valor e a data salvos. **Cancelar** volta à edição sem excluir. **Confirmar exclusão** retira o lançamento da lista e recalcula o resultado. O banco preserva o histórico, mas não há restauração pelo aplicativo.

Para conferir em uma roça com uma venda de R$ 650,00 e uma única despesa de R$ 255,00, cancele primeiro e confira o resultado de R$ 395,00. Depois confirme a exclusão da despesa e reabra a roça. O resultado deve ser R$ 650,00.

## Verificações

Use `npx tsc --noEmit` para conferir a tipagem e `node --test test/money.test.mjs` para testar datas e cálculos com dados fictícios em uma versão do Node com suporte a TypeScript, como a 26.
