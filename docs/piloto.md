# Piloto do AgroManage AI

A branch `release/piloto` reúne o aplicativo Expo e a API NestJS. O site do GitHub Pages continua sendo o demonstrador. Uma instalação no celular precisa de uma API HTTPS acessível sem o notebook.

## Conferência local

Na raiz deste checkout, use PowerShell com Node compatível com as versões travadas (a imagem do piloto usa Node 24).

```powershell
Set-Location backend
npm ci
npm run build
npm test
npm run test:e2e
npm run lint
npm audit
Set-Location ../mobile
npm ci
npx tsc --noEmit
node --test test/*.test.mjs
npm audit
npm run site
```

O último comando inclui o manifesto e os ícones em `backend/web`. O diretório é gerado e fica fora do Git. Os scripts de produção usam os nomes das tabelas com diferenciação de maiúsculas. Para iniciar o piloto com a configuração abaixo, execute `node dist/pilot.js` dentro de `backend`. O comando `npm run start:prod` inicia outro ponto de entrada.

## Banco separado e fotos

1. Crie PostgreSQL exclusivo para testes e dois usuários distintos, um migrador e um usuário de execução chamado `agromanage_app`. Mantenha as senhas no gerenciador de segredos. Verifique o destino antes de aplicar migrações. Não importe o banco pessoal.
2. Em `backend`, com `DATABASE_URL` temporariamente configurada para o migrador, execute `npx prisma migrate deploy`. Confira as 18 migrações e rode `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`. O código de saída esperado é 0. Aplique `prisma/pilot-grants.sql` nesse mesmo banco como proprietário das tabelas. Não publique as credenciais do migrador no serviço.
3. Configure a aplicação para usar somente o usuário de execução. Separe as credenciais entre ambientes. A migração 017 armazena as sessões do piloto. O fluxo local de desenvolvimento continua usando sessões em memória.
4. A migração 018 guarda uma foto JPEG de perfil por conta no PostgreSQL em produção. A foto é removida na exclusão da conta. O desenvolvimento local mantém as fotos no disco. Nenhuma foto local é importada automaticamente. O piloto exige armazenamento persistente apenas para o banco. Mantenha uma instância do servidor no piloto, pois códigos pendentes de cadastro e recuperação ficam em memória. Se houver reinício durante a confirmação, solicite novo código.

## Servidor e e-mail

Use o Dockerfile da raiz. A imagem serve a web e a API na mesma origem. Configure o domínio HTTPS antes da primeira publicação. O arquivo `.railway/railway.ts` configura apenas o serviço `agromanage`. O banco e as variáveis ficam fora dessa configuração. O servidor usa o Dockerfile da raiz, verifica `/ready` por até 120 segundos e permite até três tentativas de reinício em caso de falha. A construção da imagem não executa migrações.

Para revisar a configuração do Railway, abra a raiz do repositório com a conta conectada ao projeto `agromanage-piloto`. O ambiente do piloto chama-se `production` no Railway. O comando de planejamento mostra uma prévia, sem publicar a aplicação.

```powershell
npm ci --prefix .railway --ignore-scripts
npx.cmd --yes @railway/cli@5.91.2 status
npx.cmd --yes @railway/cli@5.91.2 config plan --environment production
```

Confira projeto, serviço e mudanças antes de executar `config apply`. O plano deve manter as variáveis fora do gerenciamento e preservar o banco, o volume e o endereço. Se o Windows não localizar a versão da ferramenta, use o executável `railway.exe` no PATH da sessão.

O teste gratuito do Railway restringe SMTP. Para os códigos de cadastro e recuperação, configure o remetente verificado em `SMTP_FROM` e uma chave da API da Brevo em `BREVO_API_KEY` nas variáveis privadas do serviço web. Não use valores fictícios para liberar o acesso. Após a publicação, teste o envio e a recuperação com destinatário autorizado antes de distribuir o aplicativo.

| Variável | Onde configurar | Uso |
| --- | --- | --- |
| EXPO_PUBLIC_SUPPORT_EMAIL | Construção web e ambiente preview do Expo | Contato público em Ajuda e Privacidade |
| APP_ORIGIN | Servidor | Origem HTTPS exata do site, sem barra final |
| DATABASE_URL | Servidor | Conexão do usuário de execução |
| SMTP_FROM | Servidor | E-mail de remetente verificado |
| BREVO_API_KEY | Servidor | Envio por HTTPS, se selecionado |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | Servidor | Alternativa quando não se usa Brevo e a rede permite SMTP |
| EXPO_PUBLIC_API_URL | Ambiente preview do Expo | Mesma origem HTTPS, sem barra final, para Android |

A imagem define NODE_ENV=production e HOST=0.0.0.0 e aceita a porta definida pela plataforma. O serviço exige suporte público na construção e valida os parâmetros de e-mail na inicialização. Confirme o domínio, os custos e o remetente antes de habilitar o acesso externo. Os segredos não pertencem ao aplicativo, à imagem nem ao Git.

## Monitoramento e recuperação

- Consulte `/health` para o processo e `/ready` para a leitura das tabelas de sessões e fotos. Configure alertas para indisponibilidade e erros repetidos. Não registre corpos, senhas, cookies ou códigos.
- Configure backups automáticos do PostgreSQL, incluindo as fotos. Restrinja e proteja o acesso às cópias e defina retenção. Para uma cópia lógica, use `pg_dump -Fc --no-owner --exclude-table-data='public."LoginSession"' -f piloto.dump` com o destino de origem conferido via variáveis PG. Guarde o arquivo fora do checkout.
- Restaure em outro banco vazio com `pg_restore --exit-on-error --no-owner -d banco_de_conferencia piloto.dump`. Prepare os papéis antes. Compare migrações, totais e vínculos e confira se não há sessões restauradas. Confira o conteúdo das fotos no banco restaurado. Ao restaurar snapshots completos, invalide sessões antes de voltar a receber tráfego e reconcilie pedidos de exclusão.
- Em caso de falha de versão, interrompa as gravações e volte para a imagem anterior compatível com o esquema. Não apague migrações ou reverta dados automaticamente.

## Validação antes de convidar pessoas

O teste `backend/scripts/pilot-smoke.mjs` usa uma base local descartável na porta 53071 e cria dados fictícios. Ele inicia e encerra dois processos na porta 3108. Exige a versão compilada, as migrações e permissões, servidor em modo production, HOST=127.0.0.1, PORT=3108, APP_ORIGIN=https://piloto.example.invalid, remetente de teste e configuração fictícia de e-mail. Não envia mensagens. Testa conta sem vínculos, proteção de contas vinculadas, reinício, logout, isolamento e o ciclo de vida das fotos. Não execute com dados reais.

- Antes de abrir o piloto, concluir a identificação do responsável pelos dados, as finalidades, bases legais, os fornecedores, prazos de retenção, canal de atendimento, análise dos termos e procedimento de exclusão de históricos compartilhados. O texto do app é preliminar. Contas sem vínculos exigem senha e confirmação explícita para exclusão. Contas com roça, convite ou histórico seguem para o suporte.
- Testar cadastro, confirmação, recuperação de senha e convites com remetente real e destinatários autorizados. Validar perfis de responsável, colaborador e leitor em contas distintas.
- No iPhone, abrir a origem HTTPS no Safari e adicionar à tela inicial. No Android, em `mobile`, confirmar `npx eas-cli@latest whoami`, conferir a conta e o projeto, configurar o ambiente preview e preparar a assinatura. Gerar com `npx eas-cli@latest build --platform android --profile piloto`. Verificar a cota antes da geração. Um pacote de JavaScript exportado não é um APK.
- Testar no celular com o notebook desligado e em rede móvel. Conferir foto, vencimento de sessão, lançamentos, estoque, pagamentos, perda de rede e reenvio sem duplicação. O piloto depende de internet. Fazer uma restauração de ensaio antes de incluir dados reais.

O cálculo de reembolsos e a evolução da partilha continuam adiados.
