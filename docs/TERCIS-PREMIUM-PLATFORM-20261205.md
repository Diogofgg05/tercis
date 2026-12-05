# TERCIS UI 1.1 — plataforma premium

Revisão histórica do primeiro redesign. A [revisão 1.1.1 de tonalidade](TERCIS-TONALIDADE-20261205.md), feita após feedback de luminosidade excessiva, escurece a navegação e os fundos; as capturas desta revisão inicial permanecem preservadas.

Implementação local na branch `design/premium-workspace-20261205`, a partir da revisão auditada `41e96c3`. A main, as migrações e a base de dados de produção não foram alteradas.

## Resultado implementado

- Paleta central: verde profundo `#203D31`, secundário `#427557`, acento suave `#CDE5B5`, canvas neutro `#F4F6F3`, texto `#202823`. Os tokens geram o CSS; os 14 pares de contraste declarados passam.
- Texto principal e valores financeiros neutros. O verde deixa de ser a cor de todo o conteúdo e passa a distinguir ações, seleção e informação relevante.
- Sidebar clara, largura expandida de 224 px, seleção discreta, ícones mais leves, contagens legíveis e perfil com contraste corrigido. Navegação recolhível e drawer mobile mantidos.
- Topbar sem blur, pesquisa com atalho adequado ao sistema operativo, notificações e estado de sincronização consultável.
- Dashboard reorganizado: indicadores primeiro; ação de novo orçamento no cabeçalho; proposta em destaque e decisões numa faixa compacta. O bloco promocional anterior foi removido.
- Campos e seletores com limites visuais consistentes, foco visível e estados existentes de erro, disabled e readonly preservados.
- Botões, badges, segmented controls, tabs, menus, tabelas, cartões, modais e drawers com as mesmas fundações. Retiradas exceções locais que pintavam os botões do editor de outra cor.
- Toasts com sombra e raios dos tokens, indicação de estado discreta e movimento curto.
- Estados vazios compactos com ações existentes; recuperação de erro continua disponível.
- Dashboard, orçamentos, clientes, catálogo, equipa, mensagens, relatórios, acessos, definições, administração e portal recebem os mesmos papéis visuais.
- Login mais compacto, com um painel informativo sobre os fluxos reais, em lugar da cena decorativa. Landing com tipografia, espaçamento e superfícies mais contidos.
- As quatro imagens da landing em `public/preview/` foram regeneradas a partir de componentes reais, com dados sintéticos e identificação de demonstração preservada.

## Sincronização e recuperação

`SyncIndicator.tsx` apresenta estados reais fornecidos pelo leitor existente. Antes da primeira consulta confirmada mostra **Automático**, sem afirmar que os dados estão sincronizados. Depois pode mostrar **Sincronizado**, com a hora da última consulta. Distingue leitura de listas da gravação do documento.

O painel expõe a descrição dos estados offline, atualização em curso, pausa e erro. **Tentar novamente só aparece após erro**. A ação fecha o próprio painel antes de despertar o leitor, para respeitar a proteção que impede refresh com um diálogo aberto. Usa o evento local `tercis:retry-sync`, removido no cleanup do hook, sem alterar políticas, scopes ou operações de escrita.

No portal, a confirmação aguarda o feed público já existente, em vez de confirmar apenas a emissão do evento de refresh. O ensaio verifica atualização do título de uma proposta sem consultar as tabelas brutas de orçamentos ou artigos.

Os controlos manuais de recuperação existentes foram mantidos. A pesquisa no código não encontrou botões de atualizar normalmente visíveis que fosse necessário conservar ou recriar. Ícones de refresh usados para carregamento, gerar palavras-passe e recuperação não são ações redundantes de atualização de listas.

Rascunhos continuam no sino de notificações. Não foi acrescentada uma faixa de rascunhos ao topo. A gravação automática existente, controlo de versões, confirmação de abandono e recuperação local foram preservados.

## Movimento e acessibilidade

Transições comuns: 120/180/240 ms dos tokens. Mudanças de página e reveals têm deslocação reduzida; o gráfico deixa de desenhar a linha durante 700 ms e usa a duração curta partilhada. Valores monetários não são animados como contagens.

`prefers-reduced-motion` desativa animações do painel de sincronização, spinner, toasts e deslocações adicionadas. Os componentes Motion existentes continuam a usar a preferência do utilizador. Os alvos táteis mantêm o mínimo de 44 px quando a regra de toque se aplica.

Popover de sincronização: foco gerido por Radix, Escape, clique exterior e retorno do foco. Não foi criado outro gestor de foco que concorra com os modais existentes.

## Evidência e capturas

[Abrir galeria antes/depois](../output/premium-platform-20261205/index.html).

A galeria permite escolher página, desktop/telemóvel e comparação ou vista individual. As capturas são de navegador Edge real, com os componentes de produção e transporte sintético. Não são mockups ou imagens geradas por IA. Os exemplos nunca são apresentados como dados de clientes reais.

- **Antes:** nove áreas operacionais, 1440 e 390 px; mais autenticação, landing, portal, administração e diálogos, a partir de uma worktree isolada da revisão `41e96c3`.
- **Depois:** nove áreas operacionais, 1440, 768 e 390 px; estados vazios em desktop/mobile; login, recuperação, aprovação, MFA, landing, pesquisa, notificações, editor, preview comercial, administração, portal, documento do cliente e sincronização.
- Os estados novos de sincronização não têm uma imagem anterior equivalente; a galeria identifica esse caso em vez de fabricar uma comparação.

No cenário sintético de 1440 px, o início da lista recente no dashboard passou de aproximadamente **515 px para 404 px**. A medição vem de `layout-metrics.json`, sem alterar os valores dos indicadores nem a seleção de documentos.

O ensaio captura e avalia contraste com axe, mas isso não substitui testes manuais com leitores de ecrã nem cobre todos os estados possíveis.

## Verificações

Os resultados e limites estão nos JSON e logs de [output/premium-platform-20261205](../output/premium-platform-20261205).

- `npm run ui:check`: 43 cores semânticas e 14 pares de contraste.
- `npm run lint`, `npm run typecheck`, `npm run build`.
- `npm run test:frontend`: 171 testes.
- Revisão operacional: nove áreas, três larguras, sem erros JavaScript, overflow horizontal ou violações axe nos estados exercitados.
- Revisão suplementar: 28 capturas e verificações de offline/reconexão, recuperação manual, Escape/foco, reduced motion, pesquisa por teclado e sidebar.
- Estados vazios: nove áreas, duas larguras.
- Conteúdo extenso: nomes longos e valores financeiros extensos, nove áreas em desktop/mobile, sem overflow horizontal ou violações axe nos estados exercitados.
- Regressões da auditoria: exclusão comercial ao duplicar linhas, downloads após mudança de empresa e permissões do colaborador.
- Quotation Studio: 12 verificações funcionais e 62 auditorias de acessibilidade, oito viewports.

Os problemas de contraste encontrados nas primeiras iterações da sidebar, autenticação e landing foram corrigidos antes da validação final. Não houve nova validação de produção, envio de emails externos ou reexecução de todos os ensaios PostgreSQL: esta alteração não modifica SQL, RLS ou contratos financeiros.

## Ficheiros e responsabilidades

| Fonte | Responsabilidade |
| --- | --- |
| `src/design/tercis-ui.tokens.json` | Valores semânticos, tipografia, dimensões e cores. |
| `src/design/tercis-ui.tokens.css` | Geração automática; não editar à mão. |
| `src/design/premium-workspace.css` | Composição visual global, superfícies, estados e adaptação responsive. |
| `src/design/tercis-ui.css`, `cards.css`, `public.css` | Exceções históricas em conflito removidas; base especializada preservada. |
| `src/components/SyncIndicator.tsx` | Estado e explicação da atualização automática; recuperação contextual. |
| `src/hooks/useWorkspaceSync.ts` | Evento de retry no leitor existente, com cleanup. |
| `src/design/OverviewSurface.tsx` | Nova composição do dashboard com as mesmas métricas e ações. |
| `src/auth/LoginView.tsx` | Painel informativo de acesso; lógica de autenticação preservada. |
| `src/design/motion.tsx`, `MonthlyTrend.tsx` | Movimento curto e preferência de redução. |
| `tests/e2e/premium_platform_review.py` | Capturas, acessibilidade e interações da revisão. |
| `scripts/build-premium-review.mjs` | Galeria autónoma com imagens reais. |

O novo ensaio foi integrado no workflow existente; a branch `design/**` também passa a ativar o CI. Não foi feito push nem alegado um resultado remoto do workflow.

## Executar localmente

```text
npm run dev -- --host 127.0.0.1
```

O comando arranca a aplicação real com a configuração local existente. As fixtures de QA são independentes, não fornecem autenticação real nem substituem a API. Para repetir a revisão, construir primeiro a aplicação e as fixtures com `build-notification-fixture.mjs` e `build-design-states-fixture.mjs`, executar os scripts Playwright e gerar a galeria com `node scripts/build-premium-review.mjs`.
