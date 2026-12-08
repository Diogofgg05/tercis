# Backups e recuperação — relatório

**Restauro alojado independente não executado nesta entrega. RPO e RTO não comprovados.** Resultados locais anteriores permanecem nos relatórios históricos; não são uma prova nova de recuperação do Supabase alojado.

Novo ensaio local: o runner instalou 91 migrações, executou 84 regressões e restaurou um dump com proprietários/ACLs preservados numa base nova do mesmo cluster descartável. Comparou proprietários, permissões efetivas normalizadas, flags/expressões RLS, funções e contagens Auth/Storage de suporte sintético. Passou; evidência em `output/production-readiness-20261206/logs/postgres-restore.log`. Não utilizou um host independente, GoTrue real ou bytes de Storage remoto. Foram corrigidos finais de linha Windows, compatibilidade mktemp e comparação de ACLs por significado, sem retirar grants para fazer o teste passar.

Ferramentas existentes: `scripts/local-postgres-restore.mjs`, `local-independent-recovery.mjs`, `verify-backup-restore.sh`, `staging-full-db-recovery-audit.sh`, `staging-full-storage-recovery-audit.mjs`, `staging-storage-recovery.mjs`.

O script `staging-full-db-recovery-audit.sh` compara uma origem quiescida com um alvo já restaurado: **não executa o restauro**. O auditor de Storage compara inventário e bytes depois da reposição; não basta verificar que o bucket existe. Não apresentar a execução de um comparador sobre uma base vazia como restauro de dados reais.

Ensaio exigido: snapshot com instante e versão; dump cifrado e acesso restrito; preservação de utilizadores/identidades/fatores Auth, schema, ACL/RLS e dados; inventário/bytes de buckets privados e metadados; restauro num projeto independente; login e MFA reais; downloads autorizados e recusas cruzadas; comparação de hashes e contagens; ensaio de revogação de sessões/chaves e reconciliação pós-snapshot.

Medir RPO como a diferença entre o último registo recuperado e a falha simulada; RTO entre o início do incidente e o serviço funcional confirmado, incluindo Auth/Storage. Registar volume, duração, operador, comandos revisados, falhas e hashes sem publicar dados pessoais ou segredos. Objetivos e frequência precisam de aceitação do proprietário e validação do plano do fornecedor.
