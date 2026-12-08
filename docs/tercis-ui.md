# TERCIS UI — revisão local

O foco desta revisão é dar estrutura ao trabalho comercial: navegação escura com identidade da empresa, superfícies minerais, formulários proporcionais e consulta contextual. As alterações estão na branch local `design/tercis-ui-premium-20261130`. A cópia anterior foi preservada em `.tools.local/tercis-ui-baseline`.

## Alterações implementadas

| Área | Resultado |
| --- | --- |
| Orçamentos | Tabela, cartões e agrupamento por estado; seleção mantida entre vistas e exportação apenas dos documentos selecionados; consulta lateral ao escolher o assunto; menus com teclado e posicionamento conforme o viewport. |
| Rascunhos | Atalho retirado do topo. O sino reúne rascunhos guardados, documento em edição, falhas de cópia local e recuperação. A consulta é limitada a cinco registos recentes, com contagem total e ligação à listagem filtrada. Recuperar exige gravação manual, independentemente do texto apresentado na interface. |
| Editor | Campos com dimensões XS/SM/MD/LG/FULL, assunto limitado à largura útil, resumo financeiro persistente, notas proporcionais ao conteúdo, duplicação e ordenação de linhas, Ctrl/Cmd+S e Alt+I. O atalho de gravação confirma primeiro os valores decimais em edição. |
| Pesquisa global | Páginas e até cinco resultados de propostas, clientes e artigos por área. Usa os endpoints autenticados existentes, debounce e descarte de respostas antigas. A mudança de utilizador, organização ou perfil desmonta a pesquisa anterior. |
| Clientes | Ficha lateral compacta, contactos e histórico em separadores, logótipo no cabeçalho, remoção de ações repetidas e criação de proposta para o cliente por administradores autorizados. |
| Catálogo | Ficha lateral, fotografia, características e documentos; grelha compacta e filtros preservados. Os custos continuam sujeitos às permissões existentes. As fotografias de família mantêm identificação explícita. |
| Portal | Página própria com propostas publicadas e valores do cliente, sem indicadores internos de gestão. Navegação e filtros adequados ao perfil, com consulta através do RPC do portal. |
| Página pública | Apresentação original do produto, pré-visualizações reais com dados ilustrativos, navegação interativa entre áreas e acesso ao login, registo e recuperação existentes. Sem preços, testemunhos ou certificações inventados. |
| Restantes áreas | Sistema visual aplicado a equipa, relatórios, mensagens, permissões, definições, administração, autenticação e estados de erro. As capturas distinguem alterações estruturais dos módulos que mantêm os seus fluxos. |
| Base técnica | Fonte Manrope e favicon próprios no projeto, remoção das referências visuais ao template e dos pedidos ao CDN de fontes, carregamento diferido da listagem e pesquisa, estilos novos formatados e regras sem utilização removidas. |

Os cálculos, arredondamentos, versões, recibos de gravação, RLS e migrações não foram alterados nesta revisão. Nenhuma operação de publicação ou envio de email foi executada.

## Componentes e investigação

Foram integrados `cmdk@1.1.1` e `@radix-ui/react-dropdown-menu@2.2.1`, ambos MIT e compatíveis com React 18. O projeto reutiliza Motion, Lucide, Tailwind, o motor financeiro e os componentes de formulários e janelas existentes. A instalação terminou com zero vulnerabilidades conhecidas no npm audit.

A auditoria de 1 de dezembro detetou entretanto [GHSA-ghv9-86vm-4v8m / CVE-2026-137199](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) em `cross-spawn@7.0.6`, dependência de desenvolvimento do ESLint. O lockfile foi atualizado para `7.1.2`, dentro da gama compatível já permitida. Foram verificados argumentos normais, tentativa de quebra de aspas, variáveis de ambiente, nomes alternativos de batch e rejeição de CR/LF: seis verificações passaram em Windows; o nome terminado em ponto foi recusado pelo sistema. A auditoria posterior voltou a zero alertas. Esta é uma correção local das ferramentas, sem alteração do bundle do cliente ou publicação. A análise seguiu as skills `resolve-dependency-alert` e `fix-finding`, em modo standard; não representa uma auditoria integral de segurança do repositório.

| Referência consultada | Decisão aplicada |
| --- | --- |
| [Apple — layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Fluent — layout](https://fluent2.microsoft.design/layout), [Linear — redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) | Hierarquia, proximidade, densidade e divulgação progressiva; composição original em CSS, sem copiar identidade ou componentes proprietários. |
| [Geist](https://vercel.com/geist/introduction), [StyleX](https://stylexjs.com/docs/learn/) | Tokens partilhados e variantes previsíveis. Mantido o sistema CSS/Tailwind existente para evitar uma migração de estilos e novo compilador. |
| [Radix Dropdown Menu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu), [código e licença](https://github.com/radix-ui/primitives) | Menu acessível importado, com portal, colisões, navegação por teclado e devolução de foco. |
| [cmdk — documentação e licença](https://github.com/dip/cmdk) | Motor de pesquisa por teclado importado, apresentado na janela do projeto e ligado aos leitores autorizados. |
| [Base UI](https://base-ui.com/react/overview/about), [React Aria](https://react-aria.adobe.com/), [shadcn/ui](https://ui.shadcn.com/docs) | Alternativas consideradas. Evitada a coexistência de várias bases de componentes e a substituição dos formulários e janelas já verificados. |
| [Magic UI — Bento Grid](https://magicui.design/docs/components/bento-grid), [Motion Primitives](https://github.com/ibelick/motion-primitives) | Referências para composição e movimento; mantida a implementação própria sobre Motion instalado. Não foram importados blocos comerciais nem efeitos decorativos pesados. |

O tamanho inicial e os resultados exatos do build estão em `.tools.local/tercis-ui-build.log`. O catálogo de fabricantes mantém um chunk diferido acima do aviso de 500 kB; não foi escondido o aviso nem carregado esse catálogo na página pública.

## Verificação

A [galeria antes/depois](../output/design-review/tercis-ui.html) abre sem conta. Os [totais de verificação](../output/design-review/tercis-ui-verification.json) são gerados dos relatórios existentes. As capturas usam componentes de produção, dados fictícios e transporte isolado; não representam uma sessão com dados empresariais reais.

Foram previstos no ensaio 1920×1080, 1440×900, 1366×768, 1280×800, 1024×768, 768×1024, 430×932, 390×844 e 360×800. Os relatórios junto às imagens registam erros do navegador, largura do documento, dimensões, violações e resultados inconclusivos do axe.

Os testes funcionais cobrem seleção e CSV, três vistas, menus, foco dos drawers, pesquisa e mudança de perfil, notificações, recuperação sem gravação automática, valores decimais, duplicação e ordem de linhas, formulários, anexos, comunicação, relatórios e navegação pública. Os ficheiros `.tools.local/tercis-ui-*.log` guardam cada execução; um ensaio que falhe deve ser corrigido e repetido antes de considerar o respetivo requisito validado.

## Avaliação e limites

| Critério | Evidência e limite da avaliação |
| --- | --- |
| Qualidade visual e identidade | Capturas antes/depois e TERCIS UI aplicado. A estética requer avaliação do utilizador; não é atribuída uma nota artificial de 19/20. |
| Aproveitamento e densidade | Grelhas adaptativas, estados proporcionais, cartões menores, ficha lateral e revisão de formulários. Capturas com dados, sem registos e com textos extensos. |
| Inputs e sobreposições | Tamanhos declarados, medições dos campos, bounding boxes e ensaio nos nove viewports. Sobreposições de modal e da imagem pública são intencionais. |
| UI/UX, consistência e movimento | Componentes partilhados, menus importados, navegação por teclado, foco e movimento reduzido. Não constitui uma medição universal de 60 FPS. |
| Autonomia e funcionalidade | Atualização automática existente preservada, novas invalidações após operações e regressões verificadas com transporte isolado. |
| Responsividade e acessibilidade | Capturas, navegação por teclado e axe. Falta validação com leitores de ecrã e dispositivos físicos; não é uma certificação WCAG. |
| Performance | Rotas e pesquisa diferidas, imagens WebP, fonte local, dependências selecionadas e build inspecionado. Falta medição em equipamentos reais e rede móvel. |
| Segurança e código | Endpoints existentes, filtros de organização, descarte de resultados antigos, isolamento por perfil e checks locais. As permissões reais continuam a exigir ensaio no ambiente alojado. |

Funcionalidades que continuam dependentes de trabalho próprio de produto/infraestrutura: envio de email real e Resend, staging com contas reais, ensaio operacional alojado e upload privado de fotografias do catálogo. Esta revisão não apresenta controlos fictícios para essas tarefas. Também não inventa métricas de conversão histórica ou produtos mais usados quando o resumo existente não fornece esse histórico.

Não foi criada uma PR remota nesta entrega local. As alterações anteriores do checkout foram preservadas; não foram incluídas num commit alheio nem enviadas para um serviço externo.

Para executar a aplicação no projeto: `npm run dev -- --host 127.0.0.1 --port 5174`. A raiz apresenta a página pública quando não existe sessão; `?page=login` abre o acesso. A galeria contém as capturas das áreas autenticadas sem exigir credenciais.
