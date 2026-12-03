# Requisitos do demonstrador de 04/12/2026

As conversas exploratórias de Pau Ferro indicaram o uso de cadernos e recibos. Um produtor relatou que as anotações ajudam a conferir a produção de meia. O demonstrador permite testar as funções com dados fictícios. A utilidade na rotina dos produtores segue em avaliação.

| Requisito | Pista ou hipótese | Usuário e decisão | Dados necessários | Teste e situação |
| --- | --- | --- | --- | --- |
| Registrar receita e despesa | Cadernos e recibos mencionados nas conversas. A inclusão de receitas faz parte do recorte proposto pela orientação. | Responsável pelo caderno da roça. Registrar e localizar o que entrou e o que saiu. | Roça, data, tipo, categoria, descrição, valor e origem. | Inclusão, correção e persistência conferidas com dados fictícios. Uso em campo a avaliar. |
| Consultar resultado do período | Hipótese de que o resumo pode facilitar a conferência dos lançamentos. | Agricultor responsável pela conferência. Saber quanto entrou, saiu e sobrou no período. | Atividade, intervalo de datas, receitas e despesas. | Filtro, totais e gráfico conferidos no cenário fictício. Utilidade em campo a avaliar. |
| Simular a partilha acordada | Relato de anotações para conferir a produção de meia. | Participantes da parceria. Conferir a divisão conforme o acordo informado. | Resultado simples positivo, participantes e percentuais com soma de 100%. | Regra fictícia 60%/40% conferida. Regras reais, interesse e utilidade a avaliar com os envolvidos. |

## Cenário de teste

Movimentações fictícias de novembro de 2026 na roça **Plantio de milho**.

| Data | Tipo | Descrição | Valor |
| --- | --- | --- | ---: |
| 23/11 | Despesa | Compra de sementes | R$ 120,00 |
| 25/11 | Despesa | Transporte de insumos | R$ 80,00 |
| 27/11 | Despesa | Compra de insumos | R$ 50,00 |
| 30/11 | Receita | Venda da produção | R$ 650,00 |

O resultado simples é a soma das receitas menos as despesas lançadas para a roça no período. A simulação usa esse resultado quando ele é positivo. Os percentuais são informados no formulário. Os 60% e 40% pertencem ao exemplo fictício.

## Testes executados em 01/12/2026

| Entrada ou ação | Resultado esperado | Resultado observado |
| --- | --- | --- |
| Abrir Plantio de milho, período de 01/11 a 30/11 | R$ 650,00 de receitas, R$ 250,00 de despesas e R$ 400,00 de resultado | Os três valores apareceram no resumo. |
| Filtrar apenas 30/11 | Encontrar somente a venda de R$ 650,00 | A lista mostrou uma venda e o resultado mudou para R$ 650,00. |
| Informar data final anterior à inicial | Exibir uma mensagem de validação | O filtro informou que a data final precisa ser igual ou posterior. |
| Informar 60% e 40%, depois tentar 60% e 39% | Calcular R$ 240,00 e R$ 160,00 ao somar 100% e barrar 99% | A interface exibiu os valores com 100% e pediu ajuste com 99%. |
| Inserir receita de R$ 650,00 e despesa de R$ 250,00 em uma roça de ensaio | Salvar os lançamentos e calcular R$ 400,00 | Os dois lançamentos apareceram e o resumo calculou R$ 400,00. |
| Corrigir a despesa de R$ 250,00 para R$ 255,00 e reabrir a página | Manter dois lançamentos, histórico e resultado de R$ 395,00 | O histórico exibiu o valor anterior e o resumo após recarregar exibiu R$ 395,00. |
| Tentar valor zero e categoria vazia | Manter o formulário aberto e indicar o que corrigir | O formulário exibiu uma mensagem para cada campo. |
| Abrir a roça de exemplo da versão anterior | Consultar os lançamentos já existentes | O exemplo anterior apareceu separado com R$ 85,00 em despesas. |

## Histórico do primeiro protótipo

A demonstração usa uma atividade fictícia, **Plantio de milho**, e mostra o resumo e a lista de gastos em uma tela. O formulário abre ao adicionar ou editar uma despesa.

| Requisito | Critério para a demonstração |
| --- | --- |
| Entrar na demonstração | Acessar a conta de teste e visualizar as roças |
| Cadastrar roça | Salvar nome, cultura e município obrigatórios, com descrição opcional |
| Excluir roça cadastrada | Confirmar exclusão e remover a roça e seus registros locais |
| Abrir roça | Mostrar apenas as despesas vinculadas à roça selecionada |
| Registrar despesa | Salvar descrição, valor positivo e data na atividade |
| Consultar despesas | Encontrar o lançamento na lista da atividade |
| Corrigir lançamento | Atualizar a própria despesa sem criar uma duplicata |
| Conferir o total | Recalcular o total após adicionar ou corrigir um lançamento |

## Cenário de demonstração

1. Entrar com a conta de teste, abrir **Plantio de milho** e conferir os R$ 20,00 de transporte.
2. Registrar R$ 80,00 de adubo. O total esperado é R$ 100,00.
3. Corrigir o adubo para R$ 65,00. O total esperado é R$ 85,00.

## Decisões técnicas iniciais

O protótipo funciona em uma página web em HTML, CSS e JavaScript, ajustada para telas de celular. Os valores são somados em centavos e os registros são salvos no próprio navegador. Para a avaliação de usabilidade, consulte o [roteiro de avaliação](design.md#avaliação-com-participantes).

## Conta e vínculo com a roça

A entrada simula uma conta de teste. O protótipo salva os dados no navegador, sem autenticação ou verificação de vínculo. Na versão futura, a conta identifica quem entrou. Se houver compartilhamento, o sistema verificará a permissão de acesso a cada roça. A necessidade de comprovação documental depende do caso de uso.

## Proposta a validar

Duas ou mais pessoas poderiam usar seus celulares para registrar e consultar despesas da mesma parceria. A distribuição de responsabilidades e a utilidade desse acesso serão discutidas com os agricultores em campo.
