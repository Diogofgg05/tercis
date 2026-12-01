# Tercis — segunda revisão de design, local

28 de novembro de 2026. Esta revisão responde à rejeição da primeira proposta visual. As alterações estão no projeto local; a versão publicada e a base de dados não foram alteradas nesta revisão.

Correção após a revisão do utilizador: foram removidos os controlos permanentes de atualização do painel, orçamentos, catálogo, relatórios, mensagens, notificações, anexos, consulta de propostas, estado de email e configuração operacional. A recuperação de rascunhos e os avisos das cópias locais passam a estar no sino de notificações, também disponível no editor. As ações de tentar novamente aparecem apenas quando existe uma falha.

A atualização dos orçamentos preserva as páginas já carregadas, incluindo listas com mais de 100 documentos, e pausa durante edição, diálogos e menus abertos. A biblioteca de anexos consulta automaticamente o estado dos ficheiros e preserva as páginas carregadas; a leitura pausa durante seleção/envio e pré-visualização de ficheiros. O teste `automatic_workspace_notifications.py` comprova 200 orçamentos preservados, atualização por temporizador de 100 anexos sem interação, isolamento das cópias locais e acesso móvel pelo sino sem perder a edição.

## O que mudou

A nova composição usa uma navegação lateral clara e compacta, métricas sem caixas repetidas, cobalto para ação e tons minerais para contexto. O monograma em SVG é partilhado entre navegação, autenticação e documento. Os tokens continuam centralizados, sem acrescentar dependências.

| Área | Resultado desta revisão |
| --- | --- |
| Navegação | Rail com rótulos visíveis, indicador animado, expansão persistida e navegação móvel com foco protegido. A preferência anterior de navegação expandida é respeitada. |
| Visão geral | Proposta real em destaque, com acesso direto ao editor/consulta, camadas técnicas interativas e prioridades separadas das métricas. Distribuição calculada a partir dos estados reais. |
| Orçamentos | Tabela compacta, filtros e ações contextuais com a fundação visual comum; editor com cabeçalho mais curto e escolha de quadro compacta. |
| Clientes | Diretório apresentado antes das relações comerciais, contagens mais leves, identidade dos clientes e criação/edição em drawer. |
| Catálogo | Fotografias com mais presença; fabricantes em faixa clara; fornecedor/custo recolhíveis, preservando os filtros; características adicionais progressivas. A imagem acompanha a abertura da ficha. |
| Relatórios | Volume orçamentado em destaque e evolução mensal interativa. Cada ponto abre os documentos reais do mês, também por teclado. |
| Equipa e acessos | Métricas leves, identificação dos membros e estados com tipografia e controlos comuns. As permissões continuam a determinar as ações disponíveis. |
| Definições | Faixa de identidade mineral, formulários e secções com contraste e hierarquia revistos. |
| Mensagens | Mantém a composição própria da comunicação com a tipografia, controlos, foco e transições comuns. |
| Autenticação e estados | Acesso com composição editorial e ilustração técnica própria; tratamento comum para recuperação, MFA, aprovação pendente, erros e rede. |
| Janelas | Fundos opacos legíveis, abertura breve, foco contido e reposto ao fechar; rodapés de ação e confirmação destrutiva distinta. |

O movimento serve a navegação, a continuidade entre produto e ficha e a leitura de prioridades. O efeito de inclinação da proposta só responde ao rato; o movimento reduzido remove deslocações sem eliminar a geometria responsiva. Os valores monetários aparecem completos, sem contadores financeiros animados nem indicadores de negócio inventados.

A atualização do painel mantém os valores confirmados durante uma consulta da mesma identidade. Uma falha apresenta recuperação explícita; mudar de utilizador, organização ou âmbito remove imediatamente o resumo anterior. Esta proteção tem um percurso de regressão próprio.

## Evidência local

- [Comparação interativa com a versão anterior](../output/design-review/revision-2.html): nove áreas, em 1440, 768 e 390 px, mais autenticação, editor, consulta, produto, pesquisa, notificações e administração.
- 50 capturas das áreas e estados, mais cinco capturas dos percursos de atualização e recuperação nas notificações. As capturas usam os componentes reais com transporte e dados sintéticos de teste.
- 49 verificações axe das áreas e estados, acrescidas das duas verificações das notificações com rascunhos. Os JSON preservam os resultados inconclusivos para revisão humana.
- Build, TypeScript e ESLint aprovados; 130 testes de frontend aprovados.
- Regressões no navegador aprovadas: dashboard, orçamentos, catálogo/CRM, comunicação/equipa/relatórios, consistência financeira, novos percursos desta revisão, estados e teclado, experiência comercial, manutenção, itens do orçamento e fotografias de produto.
- Verificações específicas: proposta móvel sem corte nem sobreposição da ação principal; filtros preservados ao recolher; abertura do documento destacado; acesso mensal aos documentos; troca de identidade sem exposição do resumo anterior; fotografias verificadas e imagens de família identificadas, em DPR 2.
- Formulários e itens verificados entre 320 e 1440 px; controlos editáveis do orçamento têm dimensão de toque e texto adequados no telemóvel.

Para repetir a comparação: `npm run build`, construir as fixtures locais, executar `redesign_review.py` com `TERCIS_DESIGN_PASS=revision-2`, executar `design_states.py` com `TERCIS_DESIGN_STATES=revision-2-states`, e executar `python scripts/design-review-gallery.py --local-revision`. A galeria anterior fica preservada.

## Avaliação provisória, 0–20

Estas notas são uma autoavaliação técnica da implementação. A aprovação da direção estética depende da revisão do utilizador; os testes não demonstram preferência visual.

| Categoria | Nota | Evidência e limite |
| --- | ---: | --- |
| Direção artística | 17 | Composição técnica e comercial própria; comparar as nove áreas na galeria. |
| Identidade visual | 17 | Monograma, paleta, materiais e hierarquia partilhados. |
| Originalidade | 16 | Ilustração em SVG/camadas e documento real; aprovação estética pendente. |
| Qualidade das animações | 17 | Continuidade de imagem, navegação, janelas, gráfico e proposta; não validada em todos os equipamentos. |
| Microinterações | 17 | Filtros recolhíveis, estados de atualização, pontos do gráfico e ações de produto. |
| Experiência de navegação | 18 | Rail com rótulos, pesquisa, atalhos e acesso direto aos documentos. |
| Qualidade dos modais | 18 | Foco, sobreposição, fecho, continuidade e rodapé testados. |
| Qualidade dos componentes | 17 | Fundação comum e variantes por finalidade; permanecem folhas CSS de fases anteriores. |
| Destaques cromáticos | 18 | Cobalto, verde mineral, coral e tinta com funções distintas. |
| Minimalismo | 17 | Métricas sem caixas, menos controlos permanentes e detalhes progressivos. |
| Autonomia | 16 | Atualização, reconexão e gravação existentes; serviços externos continuam pendentes. |
| Consistência | 17 | Tokens, monograma, controlos, janelas e foco comuns em todas as áreas. |
| Responsividade | 18 | Capturas a três larguras e percursos entre 320 e 1440 px; falta hardware físico. |
| Acessibilidade | 17 | Axe e teclado aprovados; falta avaliação completa com leitores de ecrã. |
| Desempenho | 16 | Sem novas dependências, lazy loading e movimento contido; mantém-se um chunk grande de fabricantes. |
| Integridade funcional | 18 | Testes e regressões locais aprovados; staging com API e contas reais permanece pendente. |

## Limitações reais

Os testes de navegador usam Edge headless com transporte isolado. Não validam RLS, entrega de emails nem serviços alojados. Não foram usados NVDA, VoiceOver, Safari ou telemóveis físicos nesta revisão. As verificações automáticas não equivalem a certificação WCAG.

A amostra local de 90 frames está em [motion-performance.json](../output/design-review/revision-2-states/motion-performance.json). É uma observação deste equipamento e cenário, sem garantia de 60 FPS em produção. O JavaScript principal tem cerca de 148,3 kB gzip, o fornecedor React 45,5 kB gzip e o CSS 51,7 kB gzip. A biblioteca de fabricantes continua lazy, com 506,73 kB minificado / 30,70 kB gzip e o respetivo aviso de build.

O redesign é a entrega desta revisão. As pendências de staging, remetente/email, acesso final de clientes e validação operacional alojada continuam documentadas em [Operação e publicação](operacao-publicacao-2026-11-28.md).
