# Composição industrial — implementação de 4 de dezembro de 2026

Esta revisão conclui as cinco lacunas funcionais identificadas na auditoria industrial: suborçamentos consolidados, opcionais, alternativas, secções comerciais e ajustes globais independentes. O código e a migração estão preparados e testados localmente. Instalação alojada, contas reais e entrega real de email continuam a ser etapas próprias, descritas abaixo.

## Funcionalidades

O editor tem uma área **Composição comercial**, separada das classificações internas de custo. Permite:

- Criar secções comerciais e suborçamentos dentro da proposta, com até oito níveis. Cada artigo tem uma única atribuição; subtotais dos descendentes são consolidados nos pais sem adicionar novamente esses subtotais ao total geral.
- Marcar artigos individuais ou secções inteiras como opcionais e escolher explicitamente a sua inclusão.
- Criar alternativas com duas a vinte secções e escolher uma única opção. As restantes continuam na proposta com os seus preços, identificadas como não incluídas no total contratado.
- Aplicar acréscimo e desconto globais sem substituir os valores por artigo. Os custos originais continuam disponíveis apenas na área interna.
- Classificar e selecionar artigos entre páginas de 100 linhas; manter até 5 000 artigos no documento.

Os suborçamentos são unidades hierárquicas **dentro da mesma proposta**, com subtotais próprios e uma revisão/aprovação conjunta. Não são documentos independentes que se possam publicar separadamente. A escolha de opcionais/alternativas é feita pela equipa e fica congelada na publicação; o cliente usa as respostas existentes para aceitar, rejeitar ou pedir alteração da versão recebida.

## Contrato de cálculo

`commercial_config` guarda o contrato: secções, hierarquia, atribuições, opcionais, alternativas e percentagens globais. `commercial.ts` fornece validação/projeção e o motor decimal à aplicação e ao worker.

1. Custo unitário × acréscimo por artigo; arredondar a quatro casas.
2. Desconto por artigo; arredondar a quatro casas.
3. Acréscimo global; arredondar a quatro casas.
4. Desconto global; arredondar a quatro casas.
5. Quantidade × preço unitário final; arredondar a cêntimos por linha.
6. Somar apenas linhas incluídas; aplicar IVA ao subtotal contratado.

Os ajustes globais são distribuídos pelo preço unitário das linhas, seguindo esta ordem. Não são um desconto monetário adicional aplicado depois de arredondar a soma. Com globais a zero e sem exclusões, os resultados anteriores são preservados.

Exemplo verificado em frontend, PostgreSQL, portal, PDF e email: base de custo 100 €, acréscimo por artigo 20%, desconto por artigo 10%, global +10% e −5% resulta em 112,86 €. Uma alternativa incluída de custo 30 € resulta em 31,35 €. Total contratado: **144,21 € sem IVA / 177,38 € com IVA de 23%**. Um opcional de 104,50 € e a alternativa não selecionada de 41,80 € são apresentados separadamente e excluídos da soma.

## Backend e confidencialidade

Migração: `20261204130056_industrial_commercial_composition.sql`.

- Gravação pelo RPC `save_quotation_composition`, com o percurso atómico, locks, controlo de versão, MFA e RLS existentes.
- Validação de formato, limites, referências, ciclos, profundidade, opções repetidas, exclusividade e precisão das percentagens. Um editor antigo que omita a composição de um documento que já a usa recebe erro; não a apaga silenciosamente.
- Derivação dos preços, inclusão e hierarquia pelo servidor. Valores derivados enviados pelo cliente são ignorados/recalculados pelos triggers.
- Alterações de composição exigem rascunho não arquivado e incremento de versão. Composição submetida/aprovada/publicada não pode ser alterada diretamente.
- Agregados existentes são atualizados preservando funções, filtros, ACLs e predicados de organização. O feed antigo de clientes continua a paginar sem truncar o histórico.
- A projeção pública inclui somente preço final, hierarquia comercial e indicação de inclusão. Não devolve o contrato privado, custos, acréscimos internos ou notas privadas.
- PDF, consulta e email identificam explicitamente as linhas não incluídas. Os subtotais públicos de suborçamentos usam as identidades da hierarquia, não uma comparação textual de nomes.
- Cópias locais, duplicação, modelos completos, reconciliação de conflitos e comparação de versões preservam a composição e remapeiam as identidades dos artigos.

## Validação concluída localmente

- **161 testes frontend passaram**, incluindo arredondamentos, alterações de seleção, hierarquias inválidas, duplicação, recuperação, privacidade de PDF/email e ausência de fallback que descarte a composição.
- **84 migrações e 74 ficheiros de regressão SQL passaram** num PostgreSQL isolado. O novo teste verifica totais da listagem/indicadores/publicação, recusa de ciclos e referências órfãs, preço derivado não falsificável e bloqueio após submissão.
- Novo fluxo Playwright passou nas oito resoluções usadas pelo projeto, com zero erros JavaScript, overflow de página e violações axe detetadas. Inclui suborçamento com descendentes, opcionais, troca de alternativa, globais sem substituir condições por linha, gravação e PDF público.
- Regressões existentes passaram: 12 fluxos do Studio e 62 auditorias, conflitos/recuperação, PDF publicado, três respostas de cliente e modelos completos.
- Ensaio com **5 000 artigos e globais ativos** passou: 100 linhas montadas, pesquisa da última referência, seleção entre páginas e payload integral.
- PDF de exemplo de uma página renderizado e inspecionado visualmente. Não é uma certificação geral para qualquer conteúdo arbitrário.
- TypeScript, ESLint e build passaram; o aviso preexistente de chunk grande do Vite foi conservado.

[Galeria de capturas e PDF](assets/commercial-composition-20261204/index.html), [resultados do fluxo](assets/commercial-composition-20261204/results.json) e [manifesto SHA-256](assets/commercial-composition-20261204/manifest.json). Dados e transporte dos ensaios de interface são sintéticos; as regressões SQL correm num PostgreSQL real descartável.

Os logs de texto preservados têm espaços finais e linhas vazias finais normalizados; não se alteraram resultados. O diretório conserva os bytes em checkouts de diferentes plataformas para permitir verificar os hashes.

## Estado alojado e dependências externas

A inspeção read-only encontrou o projeto `tercis` saudável, 77 entradas de migração alojadas e nenhum staging/branch existente. O histórico alojado usa nomes/versões antigos; uma implantação deve reconciliar nomes e estrutura, não repetir migrações por comparação direta de timestamps.

A comparação pelos nomes normalizados identificou estas sete migrações locais sem entrada correspondente no histórico alojado, pela ordem local:

1. `20261120194218_optimize_rls_statement_identity.sql`
2. `20261123184224_conversation_preview_batch.sql`
3. `20261202211516_quotation_studio_3.sql`
4. `20261203185815_quote_numeric_input_contract.sql`
5. `20261203233214_industrial_quote_scale.sql`
6. `20261203234033_full_quote_templates.sql`
7. `20261204130056_industrial_commercial_composition.sql`

A consulta read-only a `pg_proc` confirmou a ausência dos RPCs `save_quotation_composition`, `save_quotation_studio`, `tercis_quote_studio_metrics` e `tercis_validate_studio` nesse projeto. Esta é uma verificação de inventário, não uma comparação integral de DDL. Depois de autorizado, o staging deve receber a estrutura atual, reconciliar estas dependências e executar os testes alojados antes de qualquer promoção. Não se deve publicar apenas o frontend e tratar funcionalidades novas como instaladas no backend.

A criação de staging foi solicitada ao serviço, que não criou o recurso: exigiu um `confirm_cost_id`. A estimativa devolvida foi **US$ 0,01344/hora de compute**, aproximadamente US$ 0,32/dia ou US$ 9,68 por 30 dias, acrescida de utilização que se aplique. Falta a aceitação desse custo antes de criar o ambiente. [Faturação oficial de branches](https://supabase.com/docs/guides/platform/manage-your-usage/branching).

Nenhuma migração foi aplicada a produção nesta revisão. Falta validação Auth/MFA/RLS através da API alojada com contas reais. A inspeção de advisors do projeto existente indicou avisos de execução de funções SECURITY DEFINER e de proteção de palavras-passe comprometidas; estes não foram alterados por uma revisão local de funcionalidade. [Proteção de palavras-passe](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

O worker e a composição de email foram testados localmente. A entrega real continua a exigir conta/fornecedor, domínio/remetente verificado, segredo instalado por canal seguro e destinatário de teste autorizado. Não foram enviadas mensagens nem inventado sucesso de entrega.
