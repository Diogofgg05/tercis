# TERCIS UI — contrato de implementação

Revisão local de 5 de dezembro de 2026, TERCIS UI 1.1.1, branch `design/premium-workspace-20261205`. O [ajuste de tonalidade](TERCIS-TONALIDADE-20261205.md) substitui a navegação clara da revisão inicial.
Este documento descreve o código disponível; a validação atual e as capturas estão em [revisão premium](TERCIS-PREMIUM-PLATFORM-20261205.md). A [validação anterior](tercis-ui-validacao-20261203.md) e a [auditoria funcional](TERCIS-AUDITORIA-INTEGRAL-20261205.md) conservam os seus resultados históricos.

## Fonte de verdade

`src/design/tercis-ui.tokens.json` define cores semânticas, famílias/pesos/tamanhos de letra, espaçamento, raios, alturas, larguras, bordas, sombras, duração, curvas, breakpoints, níveis de sobreposição, opacidades e densidade. Executar `npm run ui:tokens` gera `tercis-ui.tokens.css`; `npm run ui:check` verifica sincronização e os 22 pares de contraste declarados. Nunca editar o CSS gerado.

| Fundação | Contrato |
| --- | --- |
| Marca | Primary `#203D31`, hover `#162E24`, secondary `#365F46`, accent `#CDE5B5`. Accent não serve de fundo para texto branco pequeno. |
| Superfícies | Canvas `#E1E6E0`, cartões `#F7F9F5`, superfícies secundárias `#D9E1D8`. Texto principal `#202823` e secundário `#4C5B50`. Navegação verde profundo `#172D23`, com papéis próprios de texto, hover, seleção e borda. |
| Estados | Success `#298451`, warning `#B45309`, danger `#C34747`, info `#2563EB`, com pares ink/soft próprios. Texto e ícone devem acompanhar a cor. |
| Tipografia | Manrope local; números tabulares para valores financeiros. Preço unitário conserva quatro casas quando necessário; totais monetários usam duas. |
| Espaço | 4, 8, 12, 16, 20, 24, 32, 40 e 48 px. |
| Dimensão | Campos XS 104, SM 160, MD 240 e LG 380 px, limitados à largura disponível; FULL para conteúdo extenso. |
| Densidade | Compacta 32, confortável 36, espaçosa 44 px nos controlos comuns. Guardada por dispositivo, aplicada antes do primeiro render. Áreas táteis mantêm o mínimo de 44 px quando a regra de toque se aplica. |
| Movimento | 120, 180 e 240 ms para interações comuns; skeleton 1400 ms. Respeitar `prefers-reduced-motion`. Springs partilhadas em `motionTokens.ts`. |

Alguns módulos antigos ainda têm regras de geometria específicas. Os tokens de breakpoint são documentação consumível por código; não se usam custom properties diretamente nas condições CSS de media queries. O suporte atual é tema claro, sem um seletor fictício de tema escuro.

## Anatomia dos componentes

| Componente | Variantes e responsabilidade |
| --- | --- |
| `Button` | primary, secondary/outline, ghost, subtle, destructive; sm/md/icon. `busy` desativa a ação e expõe `aria-busy`; botão de ícone exige nome acessível. |
| `Input`, `Textarea`, `Checkbox`, `Radio`, `FileInput`, `Switch` | Elementos nativos, referências e eventos preservados. Os campos date mantêm o seletor acessível existente. |
| `FormField`, `FormGrid`, `FormSection` | Label, hint, erro e sucesso associados ao controlo; `error` tem precedência. Tamanhos xs/sm/md/lg/full; validação continua na camada de domínio. |
| `PremiumSelect` | Seleção nativa com melhoria progressiva, pesquisa, opções desativadas, teclado e popup em portal; falha do carregamento regressa à seleção do dispositivo. |
| `BaseCard`, `CardGrid` | Título/descrição/ícone/ações, corpo flexível, rodapé. compact/small/medium/large/featured; altura natural, sem cortes financeiros. Mesma dimensão numa linha para alinhar os rodapés. |
| `MetricCard`, `StatCard` | Número tabular, rótulo completo e detalhe; escala limitada para valores longos. Métricas do editor continuam a vir do endpoint autorizado, com os filtros atuais. |
| Cartões semânticos | Customer, Quote, Product, Activity, Analytics, Action, Settings, Notification, EmptyState e Skeleton partilham a anatomia. Os wrappers novos não significam que todos os módulos antigos já os importam. |
| Cartões existentes | Os cartões operacionais de cliente e produto adotam os papéis `tc-card` conservando handlers e estrutura especializada. O `WorkspaceUI.MetricCard` mantém a possibilidade de ação com semântica de botão. |
| `WorkspaceDialog` | dialog/drawer, sm/md/lg/xl/wide; foco contido, Escape, retorno do foco, bloqueio de scroll, sobreposições empilhadas e estado busy. Não duplicar gestores de foco por página. |
| `Badge`, `SegmentedControl`, `NotificationItem` | Tons semânticos e estados existentes partilhados pelos módulos. Rascunhos/recuperação continuam no sino. |
| Tabelas e tabs | Preservam os componentes especializados e os padrões partilhados de foco, borda, seleção e estado. Não substituir dados reais por métricas de demonstração. |

`cards.css` é a única definição da anatomia dos cartões. `tercis-components.css` contém os estados e variantes de superfície. Foram retiradas as definições duplicadas de padding no cabeçalho/corpo que ampliavam os espaços.

`premium-workspace.css` aplica a composição global da versão 1.1: navegação escura e fundos neutros, hierarquia neutra, densidade dos módulos, painel de sincronização e apresentação pública. Não contém regras de permissões ou cálculo. As antigas exceções que forçavam cores inversas na sidebar, gradiente na autenticação e um verde distinto nos botões do editor foram retiradas na origem. Os restantes estilos especializados continuam disponíveis; a limpeza não equivale a uma reescrita completa do CSS histórico.

## Composição das páginas

`Layout.tsx` disponibiliza `PageContainer`, `PageHeader`, `PageToolbar`, `SectionHeader`, `ResponsiveGrid`, `ContentSection`, `SplitView`, `DetailPanel` e `StickyActions`. O container principal do App e os cabeçalhos dos módulos operacionais já adotam as primitivas; não se deve aninhar outro `main` dentro de `PageContainer`.

`ResponsiveGrid` fornece 12 colunas e exige que a composição atribua spans apropriados. `SplitView` adapta duas colunas para uma até 1024 px. Os componentes de composição que ainda não têm consumidor de produção são uma API disponível, não uma migração concluída de todas as páginas.

Nos orçamentos, a área Quadros separa identificação/seriação e configuração dimensional. A configuração seleciona um quadro, conserva os restantes no documento e permite duplicar características sem copiar o número de série. A identificação mantém carrossel horizontal, botões e teclado.

## Estados interativos

| Estado | Implementação esperada |
| --- | --- |
| default/filled | Superfície neutra; não usar apenas uma cor para distinguir preenchimento. |
| hover/active | Tokens de fundo/borda; preservar contraste do texto. |
| focus | Indicador visível; não remover o outline sem substituição. |
| selected | Fundo selected-soft, estado nativo/ARIA, texto legível. |
| disabled | Sem interação; atributo nativo, estilo e cursor correspondentes. |
| loading | `busy`/`aria-busy`, indicação textual e prevenção de ações repetidas. Skeleton reserva espaço na grelha. |
| error/success | Mensagem associada por `aria-describedby`, texto e cor semântica; erro com anúncio, sucesso com status. |
| read-only | Conteúdo selecionável e acessível; não confundir com disabled. |

## Laboratório e utilização

Em `npm run dev -- --host 127.0.0.1 --port 5174`, abrir <http://127.0.0.1:5174/__tercis-ui>. O laboratório contém dados ilustrativos, todas as categorias de cartão, botões, campos e diálogos. O import está dentro de `import.meta.env.DEV`; o laboratório não constitui uma rota de produção.

Exemplo de composição:

```tsx
<CardGrid>
  <CustomerCard size="medium" title={customer.name}
    footer={<Button onClick={openCustomer}>Consultar cliente</Button>}>
    {customer.email}
  </CustomerCard>
  <SkeletonCard size="medium" aria-label="A carregar cliente" />
</CardGrid>
```

Não adicionar cores hexadecimais a componentes de negócio. Usar `--tc-color-*`, os aliases Tailwind ou variantes. Imagens de catálogo representativas devem manter a identificação explícita de família. Não adicionar botões de atualizar quando a subscrição/invalidação existente já atualiza os dados; manter ações de recuperação de erros.

## Decisões de bibliotecas

A pesquisa de versões, licenças e peer dependencies foi guardada em `output/design-review/global-system/dependencies.json`, consultada em 3 de dezembro. `unpackedSize` do npm não é tamanho de bundle.

Mantêm-se React 18, Tailwind 3, Radix, cmdk, Lucide e Motion já utilizados. Não se instalou uma segunda infraestrutura de seletores, tabelas ou queries para o redesign. Foram removidos `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` e `recharts`, sem imports no código; o npm retirou 44 pacotes, incluindo transitivos. Não se atualizaram majors durante a revisão visual.

| Referência | Decisão |
| --- | --- |
| [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout) | Hierarquia, leitura e adaptação ao espaço; sem imitar os componentes nativos. |
| [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) e [Vercel Geist](https://vercel.com/geist/introduction) | Navegação previsível e densidade consistente. |
| [Radix Primitives](https://www.radix-ui.com/primitives) | Reutilizar a infraestrutura acessível já presente. |
| [Base UI](https://base-ui.com/react/overview/about) e [React Aria](https://github.com/adobe/react-spectrum/blob/main/packages/react-aria-components/README.md) | Alternativas avaliadas; duplicariam a camada de componentes atual. |
| [shadcn](https://ui.shadcn.com/docs/installation/manual) | Referência de composição, sem importar um tema genérico sobre o TERCIS. |
| [TanStack Table](https://tanstack.com/table/latest/docs/overview) | Considerar numa futura mudança funcional de tabelas; não necessária para normalizar a aparência. |
| [Polaris](https://shopify.dev/docs/api/polaris) | Referência de padrões; não é uma dependência React integrada nesta entrega. |

Efeitos decorativos de bibliotecas de animações não foram adicionados à aplicação. Licenças não verificadas de snippets externos não autorizam a sua incorporação.
