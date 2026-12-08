# Plano de migrações

Aplicar os ficheiros de `supabase/migrations` por ordem lexical. A baseline tem 89; o candidato acrescenta:

1. `20261206231544_production_readiness_controls.sql`: pesquisa exata paginada, índices parciais e validação privada de cópias/grupos/locks/rotação. Preserva validadores anteriores e aborta perante definições inesperadas.
2. `20261208140606_rls_statement_identity_plans.sql`: envolve seis helpers STABLE sem argumentos em subconsultas, nas políticas de `budgets`, `budget_items` e `custom_catalog_items`. Preserva papéis, tipo de política e condições dependentes de linhas. O ficheiro local foi renomeado para a versão criada pelo servidor; o conteúdo não mudou. A revisão automática recusou reescrever essa versão no histórico remoto e essa alteração não foi feita.

Instalação limpa: `scripts/test-quotation-studio-sql.mjs` utiliza PostgreSQL descartável sem portas publicadas. Exercita as 84 regressões listadas na CI. Isto também instala a baseline antes das migrações novas; não substitui um upgrade sobre dados alojados representativos.

Staging foi instalado a partir de vazio, não clonado da produção. O histórico dos lotes MCP foi reconciliado para as versões originais apenas após aplicação ordenada bem-sucedida. Preservar SQL e hashes de origem na evidência; comparar nomes não comprova equivalência de DDL.

Antes de produção: testar upgrade numa cópia autorizada e anonimizada, inventariar drift/grants, ensaiar duração e locks, obter backup verificável de DB/Auth/Storage, testar restauro independente e aprovar janela. **Não executar `db reset --linked` em produção.**

Rollback: manter o frontend anterior disponível. As extensões JSON novas são privadas e compatíveis com documentos antigos; reverter frontend antes de remover campos. Para RLS, guardar as expressões anteriores e restaurá-las com ALTER POLICY numa migração revisada; nunca remover políticas para recuperar serviço. Perda de integridade exige restauro ensaiado e reconciliação das alterações posteriores ao snapshot. Não existe rollback de produção aprovado nesta entrega.
