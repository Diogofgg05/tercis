# Tercis Studio — direção e auditoria do redesign

## Auditoria inicial

A plataforma tem regras comerciais, recuperação e permissões implementadas. O trabalho visual incide sobre o frontend; os serviços externos ainda por configurar não são apresentados como funcionalidades prontas.

| Área | Problema observado | Intervenção |
| --- | --- | --- |
| Estrutura global | Treze folhas CSS sobrepostas; três páginas excluídas da linguagem comum. | Tokens partilhados, uma camada visual final e linguagem comum em todas as páginas. |
| Navegação | Hierarquia de grupos pouco evidente e superfícies semelhantes ao conteúdo. | Navegação escura compacta, seleção explícita, pesquisa por teclado e identidade de contexto. |
| Dashboard | Cartões quase iguais; prioridades misturadas com métricas. | Composição assimétrica para decisões, prazos e leitura dos documentos reais. |
| Orçamentos e detalhes | Interface densa; distinção pouco clara entre documento, navegação e ações. | Superfície de documento, controlo contextual e continuidade entre lista e detalhe. |
| Clientes e catálogo | Cards e filtros com níveis visuais semelhantes. | Identidade comercial dos clientes e exposição de produtos com imagens e legendas. |
| Relatórios | Hierarquia próxima de uma lista de gestão. | Cabeçalho analítico, métricas e leitura progressiva dos resultados. |
| Equipa, acessos e administração | Tratamento visual menos integrado. | Componentes comuns, estados semânticos e hierarquia de permissões preservada. |
| Formulários e diálogos | Diferentes estilos de cabeçalho, foco e densidade. | Variantes compactas, transições, foco e tipografia coerentes. |
| Autenticação e estados | Apresentação pouco expressiva; carregamentos sobretudo textuais. | Composição editorial de acesso, skeletons e feedback integrado. |
| Atualização | Várias listas dependem do botão de atualização. | Atualização em segundo plano e recuperação de rede, mantendo a edição protegida. |

## Direção criativa

**Precisão, com espaço para decidir.** Uma identidade original para trabalho técnico e comercial: cobalto, verde mineral, tinta escura e superfícies claras ligeiramente quentes. Tipografia de sistema com hierarquia expressiva nos contextos certos, sem títulos desproporcionados em formulários. Linhas de construção e pequenos detalhes gráficos remetem para desenho técnico, sem imitar uma interface de sistema operativo.

Os cartões variam com a função: prioridade, prazo, métrica, documento, produto e identidade. A cor ajuda a distinguir ação de informação. Os dados financeiros mantêm a sua designação de volume orçamentado, sem os converter em faturação.

## Sistemas partilhados

Os tokens centralizam cores, espaços, raios, sombras, duração e curvas. O movimento usa o Motion já instalado e CSS; não são acrescentadas bibliotecas. As transições não bloqueiam cliques nem mantêm duas páginas interativas montadas. O movimento reduzido remove deslocações e animações de layout. Não há parallax em tabelas nem animação repetitiva decorativa.

## Implementação e cobertura

| Superfície | Tratamento implementado |
| --- | --- |
| Estrutura | Navegação escura, contexto no topo, foco visível, estados de rede e sincronização; linguagem comum nas nove áreas e na administração. |
| Visão geral | Prioridades assimétricas em cobalto e verde mineral; contadores animados; métricas financeiras exatas; contexto de clientes e distribuição de propostas na coluna lateral. |
| Orçamentos | Filtros, estados selecionados, menus por linha, leitura compacta e componentes comuns. |
| Editor | Documento e resumo financeiro distintos; separadores com continuidade; campos públicos e notas internas alinhados; itens com scroll próprio e notas compactas em telemóvel. |
| Consulta | Metadados, histórico, documento público, anexos e fluxo de aprovação com a linguagem partilhada. |
| Clientes | Identidade de cada cliente, estados explícitos e criação/edição num drawer com rodapé de ações fixo. |
| Catálogo | Filtro de fabricantes numa superfície escura; fotografia e referência em destaque; duas características imediatas e restantes por expansão; edição num drawer. As imagens representativas continuam identificadas como imagens de família. |
| Relatórios | Contexto do período, métrica prioritária escura, gráficos interativos, comparação, listagens de documentos e exportação existentes preservados. |
| Equipa e acessos | Hierarquia de contas, contraste reforçado e região de comparação de permissões acessível por teclado. |
| Definições | Identidade de conta em verde mineral, navegação por secção e formulários agrupados. |
| Mensagens | Navegação de canais, leitura de estados, diretório e superfícies de conversa coerentes com o sistema. |
| Administração | Área global distinta do espaço empresarial, resumo escuro, métricas e navegação por secções. |
| Autenticação e recuperação | Composição editorial no login; painéis consistentes para MFA, conta pendente, recuperação de palavra-passe e recuperação de um erro de renderização. |
| Janelas e estados | Fundação comum para confirmações, criação, edição, detalhes e notificações; pesquisa por teclado; skeleton de carregamento; mensagens de erro e rede. |

O sistema usa `src/design/tokens.css`, `studio.css`, `motionTokens.ts` e `motion.tsx`. As cores de apoio das folhas existentes passam a referenciar os tokens; foi removida a paleta local divergente do editor. As folhas de composição existentes continuam a organizar os fluxos, evitando uma reescrita das regras comerciais.

O movimento inclui entrada de página de 220 ms, revelação única de prioridades ao entrar na área visível, respostas de botões, contadores não financeiros e entrada/saída de diálogos com spring. Os separadores do editor mantêm a transição partilhada existente. A navegação guarda a posição de scroll por área. Um diálogo em saída fica imediatamente inerte e deixa de intercetar cliques; numa confirmação sobreposta, apenas o diálogo superior fica disponível à interação e à tecnologia de apoio.

## Autonomia efetiva

O novo leitor de segundo plano consulta os dados a cada 60 segundos em separadores visíveis e com rede, reage ao foco/reconexão e subscreve alterações Supabase filtradas pela organização. Os eventos são agrupados; não existem leituras concorrentes do mesmo controlador. Falhas transitórias usam esperas de 3 a 60 segundos e apresentam o estado de recuperação.

As alterações de empresa/conta eliminam o controlador anterior e os carregadores mantêm as suas proteções contra respostas antigas. Os pulsos de atualização pedem novos dados ao catálogo, relatórios e administração, sem remontar os formulários. As métricas do dashboard voltam a consultar o servidor quando os diretórios são atualizados.

A sincronização pausa durante edição de propostas, alterações pendentes, gravação, abertura de documentos e janelas. Uma lista de propostas com páginas adicionais carregadas também pausa a reposição automática para preservar a página e o contexto. Os botões manuais de recuperação permanecem disponíveis. Os rascunhos automáticos, recuperação local, preferências e notificações existentes foram preservados.

O Supabase Realtime depende das publicações configuradas no servidor; a consulta periódica continua a funcionar quando uma tabela não está publicada. Referência técnica: [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes). O movimento respeita a preferência de redução: [MotionConfig](https://motion.dev/docs/react-motion-config).

## Evidências e testes

A [galeria interativa](../output/design-review/index.html) permite escolher área e dimensão e comparar a composição anterior com a atual. Contém 27 capturas atuais das nove áreas em 1440, 768 e 390 px, mais 23 capturas de autenticação, estados, drawers, detalhes, editor e administração. Existem ainda 18 capturas de referência anteriores. Os dados sintéticos das capturas foram tornados consistentes durante a revisão; a comparação serve para avaliar a composição, não a evolução de valores comerciais.

As capturas e os testes usam componentes reais com transporte isolado e dados sintéticos. Não escrevem em produção.

| Verificação | Resultado |
| --- | --- |
| TypeScript e ESLint | Sem erros. |
| Testes de frontend | 130 passaram, incluindo pausa offline/edição, agrupamento de eventos, ausência de leituras sobrepostas, backoff e destruição do controlador. |
| Testes de navegador | 16 suites de revisão e regressão: navegação/paginação, integridade financeira, clientes, catálogo, MFA/recuperação, mensagens, notificações, fotografias, editor, itens, documentos e janelas. |
| Responsividade | Nove áreas em 390/768/1440 px; editor e itens também em 320, 520, 600, 820, 901 e 1024 px. Sem overflow horizontal nos cenários verificados. |
| Acessibilidade automática | 49 verificações com axe-core 4.11.0, regras WCAG A/AA 2.0/2.1/2.2, sem violações detetadas nos cenários cobertos. [Áreas](../output/design-review/after/accessibility.json), [estados](../output/design-review/states/accessibility.json). |
| Teclado e foco | Pesquisa por Ctrl/⌘ K, Escape, foco no drawer, confirmação sobreposta, devolução do foco, proteção de campos editados e scroll da tabela de permissões. |
| Movimento e rede | Uma página interativa de cada vez; navegação durante transições; redução de movimento; leitor automático, pausa de edição e reconexão exercitados no navegador. |
| Desempenho | Compilação com divisão por páginas e imagens locais de carregamento progressivo; sem dependências novas de runtime. [Amostra de 90 frames](../output/design-review/states/motion-performance.json) recolhida em Edge headless nesta máquina. |

Os testes antigos que dependiam de confirmações nativas, do seletor de estados removido ou do RPC anterior dos relatórios foram atualizados para os controlos e contratos atuais. Continuam a verificar preservação dos formulários, submissão revista, recuperação e recusa de respostas incompletas.

## Avaliação final — 0 a 20

Esta é uma autoavaliação de implementação e revisão, não uma classificação externa ou certificação.

| Categoria | Nota | Evidência e limite |
| --- | ---: | --- |
| Direção artística | 18 | Composição, superfícies e hierarquia próprias; galeria de todas as áreas. |
| Identidade visual | 18 | Cobalto, verde mineral e navegação escura com tokens partilhados. |
| Originalidade | 17 | Identidade orientada ao trabalho técnico e comercial; sem copiar uma marca. |
| Animações | 16 | Sistema transversal com propósito; movimento contido nos fluxos de trabalho. |
| Microinterações | 17 | Resposta de botões, campos, separadores, filtros e contadores. |
| Navegação | 18 | Contexto, permissões, atalhos, posição de scroll e menus por documento. |
| Modais | 18 | Variantes de diálogo e drawer, spring, foco e confirmações sobrepostas. |
| Componentes | 17 | Fundação comum; variantes de prioridade, métrica, produto e identidade. |
| Destaques cromáticos | 18 | Cores distintas para ação, prazo, volume, contexto e estado. |
| Minimalismo | 16 | Divulgação de características e ações contextuais; mantêm-se controlos manuais de recuperação. |
| Autonomia | 16 | Atualização efetiva, reconexão e recuperação; edição e paginação adicional protegidas. |
| Consistência | 17 | Tokens e fundações comuns; permanecem módulos de composição de várias fases. |
| Responsividade | 18 | Capturas e testes entre 320 e 1440 px; tablets e telefones emulados. |
| Acessibilidade | 17 | 49 verificações sem violações automáticas; falta avaliação completa com leitores de ecrã. |
| Desempenho | 16 | Lazy loading e movimento breve; biblioteca de fabricantes mantém um chunk acima de 500 kB. |
| Integridade funcional | 18 | 130 testes e regressões no navegador; falta validação completa em staging com contas reais. |

## Limitações reais

Os resultados axe incluem verificações inconclusivas que exigem revisão humana, nomeadamente superfícies com gradientes; a inspeção visual e os testes de teclado não equivalem a certificação WCAG 2.2 AA. Não foram usados VoiceOver, NVDA, Safari nem aparelhos móveis físicos nesta sessão.

A amostra de frames é local, com API simulada e navegador headless; não comprova 60 FPS em todos os equipamentos ou redes. O bundle inicial tem cerca de 145 kB gzip, acrescido do fornecedor React (45 kB gzip) e do CSS (47 kB gzip). A biblioteca de fabricantes continua a ser carregada apenas quando necessária, mas conserva o aviso de chunk de 506,73 kB (30,70 kB gzip).

A validação por API real em staging e a configuração dos serviços externos continuam separadas desta entrega visual. O site mantém o acesso privado do proprietário. As pendências operacionais estão em [Operação e publicação](operacao-publicacao-2026-11-28.md).
