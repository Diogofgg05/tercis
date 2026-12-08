# Correções dos orçamentos e manutenção — 28 de novembro de 2026

As alterações estão divididas abaixo por entrega funcional. O diretório já continha alterações anteriores; não foi criado um commit global que as misturasse com estas correções.

| Entrega | Conteúdo | Instalação e verificação |
| --- | --- | --- |
| 1 — Consistência financeira | Precisão de quatro casas nos acréscimos e descontos; releitura após guardar; cálculo decimal comum ao editor e email; sequência de arredondamento igual no portal; consulta após submissão; unitário com desconto. | Migração `20261128104609_quote_financial_consistency.sql`, já aplicada. Testes de valores no frontend, SQL, documento público/PDF e worker; navegador `quote_financial_consistency.py`. O envio de email continua dependente da instalação e configuração do worker. |
| 2 — Pesquisa e histórico | Portal paginado sem o limite de 500; abertura individual de propostas; pesquisa literal de `%`, `_` e `!`; atalho por ID; clientes inativos nos filtros; diagnóstico distinto dos erros de relações. | Migração `20261128121428_portal_pagination_and_literal_search.sql`, já aplicada. Mantém o endpoint antigo e o filtro canónico dos clientes fundidos. Testes SQL com 507 propostas, frontend com 607 e navegador `maintenance_regressions.py`. Instalar a migração antes deste frontend. |
| 3 — Recuperação e MFA | Proteção global de renderização; recarregamento sem apagar recuperação local; saída no ecrã MFA; vários fatores TOTP, seleção e remoção individual; cancelamento de inscrição incompleta. | Sem nova migração. Navegador `resilience_mfa.py`. A exigência de AAL2 permanece ativa. |
| 4 — Catálogo | 494 referências passam a ter imagem representativa com o selo visível “Imagem de família”. As 398 fotografias verificadas mantêm prioridade. Preservam-se duas imagens antigas e as fotografias próprias dos utilizadores. | Publicar `public/catalog/family`, os registos JSON e o frontend em conjunto. `npm run audit:catalog` confirma 894 referências ilustradas e valida associações e checksums. Os JSON de referência e os custos da base de dados não são alterados por esta entrega. |
| 5 — Ferramentas e integração | Vite, plugin React, PostCSS, esbuild e ferramentas de lint atualizados; requisito de Node declarado; remoção do `BudgetViewer` sem utilização; manifesto de release compatível com ficheiros removidos; correção da regra CSS que reintroduzia blur nos diálogos. | `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test:frontend`, `npm run build`, `npm audit`. CI inclui os novos testes SQL e de navegador. |

## Imagens representativas

`data/family-product-photos.json` contém a lista explícita de fabricante, código e referência autorizados para cada imagem, origem, dimensões e SHA-256. Uma referência desconhecida não recebe automaticamente uma imagem de família. `data/family-photo-assets.json` documenta os novos ficheiros originais, incluindo as imagens extraídas das fichas oficiais sem alterar os seus píxeis. `data/family-legacy-dimensions.json` guarda as dimensões dos ficheiros existentes. `node scripts/build-family-photo-registry.mjs` reconstrói as associações.

O selo aparece nas miniaturas e na ficha; a legenda explica que configuração, dimensões e marcações podem variar. As imagens não certificam uma variante exata nem substituem a documentação técnica. A biblioteca tem filtros separados para fotografia verificada, imagem de família e ausência de imagem.

## Verificação com API real

`scripts/staging-smoke.mjs` utiliza agora os mesmos leitores do frontend (`readBudgetPage`, `readBudgetForOpen`, `readClientQuoteFeed`), incluindo a consulta PostgREST com relações. Assim, um erro de relação não fica escondido por uma consulta simplificada do teste.

Executar pelo workflow existente `tercis-staging.yml` num projeto de staging, com o identificador confirmado e os respetivos segredos. Este teste não foi executado nesta intervenção porque não foram fornecidas credenciais de staging. Os testes locais usam PostgreSQL real com um substituto de Auth/Storage e transportes simulados no navegador; não demonstram uma sessão Auth real no serviço alojado.

## Estado de entrega

As duas migrações de 28 de novembro foram aplicadas ao projeto Supabase associado a este diretório. O frontend e os novos recursos estão preparados localmente; a sua publicação no alojamento não foi feita nesta intervenção. O worker de email permanece preparado em código, sem ativar envios.

Foram verificados 123 testes de frontend, 79 migrações e 69 regressões SQL numa instalação isolada de raiz, os fluxos de navegador afetados, TypeScript, lint, build e a auditoria do catálogo. A auditoria npm terminou com zero vulnerabilidades conhecidas. Isto não equivale a uma auditoria de segurança completa nem elimina os avisos preexistentes do serviço Supabase.
