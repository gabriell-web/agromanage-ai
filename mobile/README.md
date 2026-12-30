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

## Editar e arquivar roças

Com a API atualizada pela migração 010, abra uma roça própria e escolha **Editar roça**. Altere o nome, a cultura, o município ou a descrição e toque em **Salvar alterações**. Para arquivar, use **Arquivar roça** e confira o nome antes de confirmar. Salve eventuais edições antes de arquivar.

A seção **Arquivadas** mantém o resultado e os lançamentos para consulta. Os convites pendentes são cancelados. Só o responsável pode reabrir a roça. Quem continuar com acesso volta a ter as permissões anteriores.

### Evolução mensal por roça

O gráfico usa os mesmos lançamentos e dias do resumo. Cada página mostra até quatro meses entre o primeiro e o último registro filtrado, com escala própria. Selecione um mês para conferir receitas, despesas e diferença antes da partilha. Um traço indica mês sem registros. O filtro pode abranger apenas parte de um mês.

Ao tocar em um mês, “Variação” compara a mesma roça com o mês anterior, inclusive se a referência estiver fora do filtro. Meses completos usam o calendário inteiro. Recortes usam os dias comuns até hoje. As datas aparecem na tela. Sem lançamentos em um dos intervalos, a comparação fica indisponível. Valores anteriores iguais a zero não geram porcentagens. O resultado é comparado em reais antes da partilha.

Setas indicam alta ou queda. Verde indica maior receita, menor despesa ou melhora do resultado. “Detalhar variação” mostra valores anteriores e atuais e as barras de despesas por categoria. Reduções ficam à esquerda e aumentos à direita. Categorias sem variação ficam ocultas. Quando só um período tem lançamentos, não há comparação. A seção “Onde gastei mais?” continua resumindo o período completo do filtro.

### Margem do período

O resumo usa (receitas − despesas) ÷ receitas, antes da partilha. Exibe a porcentagem e o equivalente em reais por R$ 100 de receita registrada. Sem receitas, a margem fica indisponível. O cálculo considera apenas os lançamentos do filtro e não representa saldo bancário ou lucro líquido apurado.

### Produção e recebimentos

A versão completa requer a migração 014_production_flow e a API correspondente. Na prévia com a API anterior, Colhi e Vendi continuam separados e o pagamento fica a conferir.

- **Colhi** guarda a quantidade informada. Em **Vendeu na hora?**, escolha **Não** para guardar tudo sem receita, **Parte** para vender uma fração ou **Tudo** para vender toda a colheita. Informe o peso real de cada saco ou caixa. Confira a unidade sugerida.
- **Vendi** registra uma entrega do estoque. Use **Incluir colheita** somente se ela ainda não foi anotada. Uma venda gera a receita uma única vez. Estoque insuficiente exige confirmar a falta ou revisar os dados.
- **A receber** acompanha os pagamentos iniciais e posteriores por venda. Registre o valor efetivamente recebido e a data. Vendas de pagamento desconhecido ficam fora da soma. Cancelar uma venda em Lançamentos devolve o produto ao estoque e mantém a colheita. Confira valores recebidos antes de cancelar.
- **Gastei** registra a despesa. **Mais** permite outra receita ou uma saída sem venda por consumo, perda, doação ou ajuste de saída justificado.
- **Diário da safra** agrupa operações do período. Estoque e pendências abrangem toda a safra selecionada. A contagem de sacos ou caixas exige embalagens uniformes. O resultado financeiro considera vendas, inclusive a prazo. O caixa efetivo exige contabilizar os pagamentos das despesas e o saldo inicial.

### Safras por roça
A migração 013 reúne os registros anteriores na Safra inicial, sem tentar dividi-los por data. Cada roça nova recebe sua primeira safra automaticamente. Ao abrir a roça, a safra mais recente aparece primeiro. Use o seletor para trocar ou, como responsável, criar uma safra com nome e cultura. Trocar a safra redefine o filtro de período. Permissões e percentuais de partilha são da roça. Cada safra mantém seus próprios lançamentos, colheitas, vendas e estoque, mesmo quando as datas coincidem. As anteriores continuam disponíveis para registros tardios.

### Pesquisa nos formulários

Abra o campo com a lupa, pesquise e escolha o resultado. Fechar preserva o valor anterior. A busca aceita partes do nome, ignora acentos e sugere grafias próximas quando não há resultados diretos. Sugestões aproximadas exigem seleção. A digitação filtra dados locais. O envio do cadastro continua dependendo da API.

- Município na criação e edição da roça usa a [lista de localidades do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome), consultada em 28/12/2026. São 5.571 entradas e 27 UFs. Pesquise por nome ou sigla e selecione a opção com UF. O texto gravado segue o formato Cabrobó - PE. Registros antigos são mantidos até que o município seja trocado.
- Cultura da roça e da safra usa 129 sugestões e nomes regionais. A seleção é própria do app, inspirada na [PAM do IBGE](https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/66/pam_2023_v50_br_notas_tecnicas.pdf) e em [hortaliças da Embrapa](https://www.embrapa.br/web/hortalicas/hortalica-nao-e-so-salada/publicacoes/cccc). O botão Usar permite uma variedade local.
- Categoria de despesa ou de outra receita considera o tipo e o histórico da safra. Busque adubo para encontrar Fertilizantes. A receita de venda de produção usa Vendi. Compradores sugeridos vêm somente das vendas ativas da mesma safra e roça. O nome é opcional e pode ser visto pelos demais participantes.
- Nomes de roças e safras, descrições e observações continuam livres. Não há migração ou restrição nova na API. A seleção é uma ajuda no formulário.

O componente `CatalogField.tsx` apresenta as opções de `catalog.ts` e `municipios.json`. Para atualizar apenas a lista pública, execute `node scripts/update-municipalities.mjs` em mobile. Confira as mudanças em `git diff -- municipios.json` e rode `node --test test/catalog.test.mjs` antes de versionar.

### Despesas a pagar

Com a API e a migração 015 ativas, escolha Gastei, informe o total, a data e quanto pagou. Tudo quita a despesa, Parte pede um valor menor que o total e Depois deixa o saldo integral em aberto. Em pagamentos imediatos a data é a da despesa. Na máscara monetária, digitar 50000 representa R$ 500,00.

A pagar · safra reúne os saldos conhecidos da safra inteira, inclusive fora do período filtrado. Abra Pagar dívida, confirme ou reduza o saldo e informe a data. A despesa entra no resultado uma única vez. Em Lançamentos, toque em Pago ou A pagar para consultar o histórico. Despesas anteriores sem informação de pagamento ficam a conferir, fora da soma. O autor é quem digitou o pagamento. Em Gastei (Tudo ou Parte) e Pagar dívida, escolha Da roça, Do meu bolso ou, se houver outra pessoa ativa, De outro participante. Cada parcela tem sua própria origem. A opção Depois dispensa essa escolha. O histórico indica quem registrou e a origem, sem deduzir quem pagou nos registros antigos. Requer a migração 016 e a API atualizada. A origem não altera a partilha nem gera reembolsos.

Quem pagou · safra soma pagamentos iniciais e parcelas de despesas válidas da safra inteira. O cartão aparece quando há pagamentos registrados. Nomes iguais recebem números para distinguir contas. Valores pagos sem origem ficam separados. Despesas sem informação de pagamento ficam fora do total.
