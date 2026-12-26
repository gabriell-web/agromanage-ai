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

## Convites e roças compartilhadas

Use a API com a migração 008_movement_authors aplicada. Em **Minhas roças**, abra uma roça que você administra e escolha **Pessoas e acessos**. Informe o e-mail, escolha **Leitor** ou **Colaborador** e toque em **Revisar convite**. Só a confirmação **Enviar convite por e-mail** cria o convite e tenta enviar uma mensagem real. Confira os pendentes na mesma tela. Cancelar um convite pendente impede o aceite. O responsável vê os participantes ativos, com função e nome, no início de Pessoas e acessos. A lista inclui o próprio responsável e mostra o e-mail dos convidados aceitos. A tela consulta as duas listas a cada 15 segundos enquanto estiver ativa e fora da revisão do convite. Use **Atualizar** para conferir imediatamente.

No menu **⋮** ao lado do participante, escolha a outra função ou **Remover acesso**. Confira o nome, o e-mail e a roça antes de confirmar. Cancelar preserva o vínculo. A remoção mantém os lançamentos e exige novo convite para voltar. A API verifica o vínculo nas próximas consultas. Com a roça compartilhada aberta, o aplicativo confere as permissões ao voltar ao primeiro plano e a cada 15 segundos enquanto ativo.

Na outra conta, entre com o e-mail confirmado do convite. Em **Minhas roças → Convites**, confira a roça, a permissão e o remetente. Ao aceitar, a lista é recarregada e a roça aparece em **Compartilhadas comigo**. Use **Atualizar** na caixa de convites para consultar mudanças. O convite dura sete dias.

Os dois perfis convidados podem consultar os lançamentos ativos e filtrar o resultado. O colaborador também pode registrar receitas e despesas quando a API retorna canCreate. Só o responsável pode corrigir e excluir. O resumo mostra o nome atual de quem registrou cada lançamento quando disponível. Atualiza ao abrir, voltar ao app e a cada 30 segundos com o resumo ativo. Use **Atualizar** para antecipar a consulta. Para testar sem enviar mensagens, use uma API isolada com VerificationMail substituído por uma simulação.

## Simular partilha

Abra uma roça, selecione o período e toque em **Partilha da roça** e depois em **Simular partilha**. Informe nomes ou apelidos distintos e percentuais de 0 a 100 com até duas casas decimais. A soma deve ser 100%. **Calcular partilha** distribui o saldo positivo em centavos, com sobras pelas maiores frações e desempate pela ordem da lista. O cálculo acompanha o saldo exibido. Qualquer perfil com acesso pode simular. O rascunho é privado. Só o responsável pode tocar em **Salvar partilha** para compartilhar nomes e percentuais com todos os membros ativos da roça. A regra mais recente vale para qualquer período consultado. Os demais perfis podem simular outros percentuais localmente. A partilha não cria pagamentos nem altera permissões ou lançamentos. Requer API com migração 009_farm_split. Teste com `node --test test/*.test.mjs`.

## Se a conexão cair ao salvar

Para uma nova receita ou despesa, toque em salvar novamente no mesmo formulário sem mudar os dados. A API atual reconhece o reenvio. Sair do formulário, recarregar o app ou começar outro lançamento descarta a identificação da tentativa. Nesses casos, confira o resumo antes de lançar de novo.

## Esqueci minha senha

Na tela de login, escolha **Esqueci minha senha** e informe o e-mail da conta. Mantenha a tela aberta enquanto consulta a caixa de entrada. Use o último código de recuperação em até dez minutos, escolha uma senha de 8 a 128 caracteres e confirme. Após a troca, entre novamente. Um novo código pode ser solicitado depois de um minuto. Os códigos de cadastro e de recuperação são independentes.
