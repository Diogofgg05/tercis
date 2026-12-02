# TERCIS — refinamento global da interface

Esta revisão corrige os espaços desnecessários dos modais, a anatomia irregular dos cartões e a dispersão do editor. Acrescenta um sistema comum para campos e seleções pesquisáveis, aplicado aos módulos existentes. As alterações estão no código da aplicação; a galeria mostra capturas reais desses componentes.

A revisão pode ser consultada localmente em [output/design-review/refinement.html](../output/design-review/refinement.html). Com o Vite na porta 5174: <http://127.0.0.1:5174/output/design-review/refinement.html>.

## Resultado por área

| Área | Comportamento final |
| --- | --- |
| Campos e opções | Seleção pesquisável com grupos, seleção atual, opções indisponíveis e navegação por teclado. Foco, validação, carregamento, desativação e leitura têm tratamento visual comum. A adoção abrange os filtros, os formulários, a administração e MFA. |
| Modais e fichas | Altura determinada pelo conteúdo, limite do viewport e deslocamento no corpo quando necessário. O rodapé segue o conteúdo. Escape fecha primeiro a lista de opções, preservando o formulário da janela. |
| Catálogo | Componente `ProductCard` comum, imagens maiores, título com espaço previsível, dois destaques técnicos e custos/ações alinhados na mesma fila. As características adicionais abrem a ficha; deixam de expandir um só cartão da grelha. As imagens de família mantêm identificação explícita. |
| Produto | Fotografia e informação lado a lado no desktop, empilhadas no telemóvel. Cabeçalho com referência, separadores de informação, características e documentos, sem repetição desnecessária da marca. |
| Editor | Área principal e resumo financeiro em duas colunas proporcionais no desktop; resumo abaixo do conteúdo quando falta largura. Notas internas integradas no resumo, ações agrupadas e ausência de uma terceira coluna independente. Os totais mantêm uma linha, incluindo montantes extensos. |
| Mensagens | Diretório com pesquisa e filtros Todos/Equipa/Parceiros, pré-visualização e data da última mensagem, histórico com separadores de dia e informação contextual do contacto. Os anexos apresentados são os do histórico carregado. A opção de continuar uma conversa só existe enquanto o contacto continua autorizado. |
| Restantes páginas | Mesmos campos, botões, seleções, foco e semântica de cores em orçamentos, clientes, relatórios, equipa, acessos, definições e autenticação. Os fluxos existentes do portal, página pública e notificações foram verificados. |
| Rascunhos e atualização | Mantidos exclusivamente no sino e na listagem filtrada; nenhum atalho de rascunhos no cabeçalho. As atualizações normais continuam automáticas. |

## Sistema visual reutilizável

As fundações estão em `src/design/controls.css`, com as dimensões em `tokens.css` e as regras de composição em `tercis-ui.css`. `Button`, `PremiumSelect`, `SelectPopup`, `SelectOptions`, `Switch`, `FormField` e `WorkspaceDialog` concentram os comportamentos comuns.

| Token | Valor e finalidade |
| --- | --- |
| Primário | `#2857dc`, ações e seleção |
| Secundário | `#176b61`, identidade e contexto |
| Acento | `#d4e9b5`, destaques da marca |
| Superfície / fundo | `#ffffff` / `#f3f5f8` |
| Texto / secundário | `#1d2b3d` / `#536479` |
| Sucesso / aviso / erro | `#20734e` / `#875714` / `#b73550` |
| Campos | XS 104 px, SM 152 px, MD 232 px, LG 380 px; largura limitada pelo espaço disponível; FULL para texto extenso |
| Tipografia | Manrope local; páginas 24–30 px, secções 16–20 px, corpo 13–14 px, labels 12–13 px, informação secundária a partir de 11 px |
| Interação | Transições curtas; preferência de movimento reduzido respeitada; foco visível e estados selecionados identificáveis |

### Seleções e bibliotecas

Foi adicionado apenas `@radix-ui/react-popover` 1.3.1, compatível com React 18 e com os componentes Radix existentes. A pesquisa usa `cmdk`, já instalado. O menu é carregado ao interagir com o campo; evita acrescentar todo o código ao pacote inicial.

O controlo mantém um `<select>` real, as opções autorizadas, as referências, os nomes de formulário e o evento `change`. Escolher uma opção aciona o filtro/handler original. A seleção é novamente validada contra as opções atuais, incluindo estados desativados. Se o ficheiro do menu falhar, o formulário e os valores são preservados e esse campo passa temporariamente a usar o menu do dispositivo.

Os campos de data mantêm o calendário nativo com o tratamento visual comum. Não foi introduzida seleção múltipla onde a aplicação não a utiliza.

Referências primárias consultadas: [Radix Popover](https://www.radix-ui.com/primitives/docs/components/popover), [Radix Dropdown Menu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu), [cmdk](https://github.com/pacocoursey/cmdk), [Base UI Dialog](https://base-ui.com/react/components/dialog) e [coss UI](https://coss.com/ui). A implementação conserva a identidade TERCIS e os fluxos existentes.

## Evidência visual

Os pares abaixo foram capturados no navegador a partir da aplicação, com a mesma preparação dos dados. As molduras mostram a parte indicada do viewport; os ficheiros originais permanecem íntegros na galeria local.

![Ficha do produto antes e depois](assets/ui-refinement/product-1440.png)

![Editor antes e depois](assets/ui-refinement/editor-info-1440.png)

![Catálogo antes e depois](assets/ui-refinement/catalog-1440.png)

![Mensagens antes e depois](assets/ui-refinement/chat-idle-1440.png)

![Ficha no telemóvel antes e depois](assets/ui-refinement/product-390.png)

![Controlos e estados de validação](assets/ui-refinement/controls.png)

## Verificação

A matriz principal contém nove áreas nos dez ecrãs seguintes, com registos, sem registos e com textos/montantes extensos: 1920×1080, 1728×1117, 1440×900, 1366×768, 1280×800, 1024×768, 768×1024, 430×932, 390×844 e 360×800.

Os testes medem alturas e alinhamento dos cartões, posição do rodapé dos modais, proporção do resumo, colisões dos botões, valores financeiros extensos, foco de diálogos aninhados, pesquisa e seleção com teclado. Os fluxos de gravação, recuperação, paginação, permissões, anexos privados e isolamento dos destinatários são novamente executados. O teste de zoom utiliza a preferência real de página de um perfil Chromium temporário e confirma `devicePixelRatio`, a 125%, 150% e 200%.

A execução final passou no typecheck, lint e build, nos 131 testes de frontend, nos 6 testes de empacotamento e nos 14 programas de verificação do navegador. Foram feitas 463 verificações axe, sem violações automáticas, e a auditoria das dependências encontrou zero alertas conhecidos. O build mantém um aviso de tamanho no módulo diferido da biblioteca de fabricantes (cerca de 507 kB); o pacote principal ficou em cerca de 470 kB, sem incorporar antecipadamente o menu de seleção.

Os resultados e contagens finais estão no [relatório guardado com a revisão](assets/ui-refinement/verification.json). As verificações podem ser repetidas com:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:frontend
npm.cmd run build
node tests/e2e/build-notification-fixture.mjs
node tests/e2e/build-design-states-fixture.mjs
node tests/e2e/build-controls-network-fixture.mjs
```

Os testes de navegador usam Python Playwright, Microsoft Edge e axe-core locais. `layout_refinement.py`, `premium_controls.py`, `browser_zoom_review.py`, `refinement_comparison.py` e `redesign_review.py` produzem as medições e capturas; `scripts/refinement-review.py` agrega os resultados e recusa gerar uma verificação bem-sucedida quando as execuções finais falham.

### Limites

Os dados são sintéticos e o transporte da API é isolado. Esta revisão não comprova o funcionamento do ambiente Supabase alojado, envio de emails ou operação em dispositivos físicos. A verificação automática de acessibilidade tem regras que exigem revisão manual; não representa certificação WCAG. A aprovação estética cabe ao utilizador.

Os cálculos, arredondamentos, versões, migrações, MFA, RLS e regras de acesso não foram alterados. Não foi efetuada publicação da aplicação nem envio de emails.

## Entrega independente

A base `review/tercis-local-baseline-20261201` preserva o trabalho local anterior no commit `5b777ad11fc8fdb3fd425502c98899ca804451b1`. A branch `design/tercis-global-ui-20261201` reúne apenas a diferença desta revisão. O PR destina-se a essa base para permitir uma revisão isolada, sem misturar as alterações locais anteriores com o redesign. Nenhuma integração em `main` é efetuada automaticamente.
