# AgroManage AI

[Preparação e validação da versão piloto para web e Android](docs/piloto.md)

<div align="center">
<img src="assets/logo-agromanage-ai.png" width="150" alt="Logo AgroManage AI">

![Status](https://img.shields.io/badge/Status-Protótipo%20em%20desenvolvimento-236547?style=flat-square) ![HTML](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white) ![CSS](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

**Tecnologia para a gestão financeira agrícola no Semiárido**

[▶ Experimentar demonstração online](https://gabriell-web.github.io/agromanage-ai/)

</div>

## Visão geral

Projeto acadêmico de pesquisa aplicada que investiga como ferramentas digitais podem apoiar a organização de informações financeiras na agricultura familiar e em parcerias agrícolas.

| Funcionalidade | Finalidade |
| --- | --- |
| Cadastro de roças | Organizar atividades agrícolas |
| Receitas e despesas | Registrar e categorizar movimentações |
| Consulta por período | Conferir entradas, saídas e resultado simples |
| Histórico de correções | Revisar alterações nos lançamentos |
| Simulação de partilha | Calcular percentuais e validar a soma |
| Armazenamento local | Preservar registros no navegador |

## Pesquisa e desenvolvimento

O trabalho envolve diagnóstico exploratório, requisitos priorizados, prototipagem, princípios de interação humano-computador e testes com cenários fictícios.

**Participação:** [Gabriel Alves](https://github.com/gabriell-web), graduando em Ciência da Computação e bolsista de pesquisa.

> O demonstrador atual não integra modelos de IA, autenticação real ou banco de dados remoto. A utilidade em campo ainda está em avaliação.


Protótipo do Lab-IA Sertão Twin, na UNIVASF em Salgueiro–PE, para registrar receitas e despesas, consultar o resultado simples e simular a partilha por roça. A demonstração usa a atividade fictícia **Plantio de milho**.

## Experimentar

Baixe ou clone o repositório, abra a pasta no VS Code e abra o arquivo [index.html](index.html) no navegador. Para testar o armazenamento com uma origem HTTP local, execute na pasta do projeto:

~~~sh
python3 -m http.server 8000
~~~

No Windows, use `py -m http.server 8000` caso o Python esteja disponível pelo comando `py`. Abra [localhost:8000](http://localhost:8000). A demonstração roda em HTML, CSS e JavaScript e usa o logo incluído no repositório.

1. Clique em **Entrar com conta de teste**. A entrada é simulada.
2. Abra **Plantio de milho** e filtre de **01/11/2026** a **30/11/2026**. O resumo inclui R$ 650,00 em receitas, R$ 250,00 em despesas e R$ 400,00 de resultado simples.
3. Em **Lançamentos**, consulte os registros do período e a origem. Use **Editar** para corrigir um lançamento. O valor e os demais detalhes anteriores ficam no histórico de correções.
4. Em **Partilha**, experimente os 60% e 40% do exemplo. O cálculo deve mostrar R$ 240,00 e R$ 160,00. Digite 39% no segundo campo para testar a mensagem quando a soma fica em 99%.
5. Para testar um lançamento sem alterar o exemplo, use **Cadastrar roça** e abra a nova roça. Em **Registrar lançamento**, escolha receita ou despesa, confira a categoria, preencha o valor e ajuste a data se precisar. A receita começa com a categoria **Venda**. A descrição é opcional. Em **Outra (criar categoria)**, você pode adicionar uma opção que será lembrada neste navegador. A atividade é selecionada ao abrir a roça.

Os dados ficam no navegador em que foram registrados. Os lançamentos anteriores da roça de exemplo aparecem em **Plantio de milho (registros anteriores)**. Para repetir a demonstração desde o começo, abra uma nova sessão privada.

## Estrutura

| Arquivo | Finalidade |
| --- | --- |
| `index.html` | Estrutura da tela e do formulário |
| `styles.css` | Identidade visual e adaptação para celular |
| `app.js` | Cadastro, filtro, correções, resumo, simulação de partilha e armazenamento local |
| [assets/](assets/) | Logo e identidade visual |
| [docs/requisitos.md](docs/requisitos.md) | Matriz, cenário fictício e resultados dos testes |
| [docs/design.md](docs/design.md) | Decisões de interface, referências de IHC e roteiro de avaliação |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Como colaborar |

## Continuidade

O objetivo é evoluir para um aplicativo instalável com autenticação de verdade. A equipe ainda precisa validar se algum uso futuro exige comprovação de vínculo com uma roça. O banco de dados remoto, a sincronização entre celulares e a integração com a API a ser definida pela TwinCore são etapas futuras. A utilidade do acesso compartilhado também será investigada em campo.
