# AgroManage AI no Expo

Primeira tela com o cenário fictício de [novembro de 2026](../docs/requisitos.md). A prévia ainda não faz login nem consulta o backend.

Na pasta mobile, use `npm ci` na primeira instalação após clonar. Execute `npx expo start --localhost --max-workers 1` e abra o endereço local indicado no terminal. Ctrl+C encerra o servidor.

Confira R$ 650,00 em receitas, R$ 250,00 em despesas e R$ 400,00 de resultado simples. Selecione **Ver despesas** para conferir R$ 120,00, R$ 80,00 e R$ 50,00. **Ocultar despesas** recolhe a lista.

O arquivo `index.ts` registra o componente principal. Em `App.tsx`, os valores são somados em centavos e convertidos para reais na exibição. A verificação de tipos usa `npx tsc --noEmit`. A prévia web não verifica a instalação em Android.
