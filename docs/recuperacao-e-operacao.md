# Recuperação, alertas e rollback

Procedimento revisto em 23-11-2026. Responsabilidades a atribuir pelo proprietário:
responsável de incidente, operador de recuperação e segundo verificador de identidade.
Não há serviço de prevenção ou compromisso de RPO/RTO contratado nesta candidata.

## Prova local disponível

```powershell
node scripts/local-independent-recovery.mjs
```

Requer Docker e a imagem `public.ecr.aws/supabase/postgres:17.12.0.000` já disponível.
Cria dois clusters descartáveis com `--network none`, sem portas publicadas,
com nomes e labels exclusivos da execução. Aplica todas as migrações e regressões
SQL na origem, faz dump e restauro completo da base na segunda instância e
compara todas as tabelas de aplicação, Auth/Storage de teste e esquemas privados,
políticas, funções, proprietários, privilégios efetivos e flags RLS. Compara
também dois ficheiros de teste por SHA-256 e injeta corrupção para verificar
que é detetada. Remove os containers que criou, verificando primeiro a label.
Falhas ficam com código de saída diferente de zero.

Relatório: `.tools.local/recovery/independent-clusters.json`.
São clusters distintos **na mesma máquina**, com stand-ins SQL de Auth e Storage.
Os ficheiros são um arquivo local de teste; não são objetos da API Storage.
Este ensaio não demonstra recuperação integral de Supabase nem outro servidor.

## Ensaio futuro num servidor separado

1. Reservar um projeto de recuperação separado, com referência e URL próprios.
   Não reutilizar a origem como destino. Registar responsáveis, timestamp UTC do
   backup, hash do dump, hash do inventário de ficheiros e versão da aplicação.
2. Suspender escritas e workers do ambiente de teste durante a captura e a
   comparação. Registar início/fim da indisponibilidade. Uma comparação de
   bases em movimento não prova que o restauro corresponde ao mesmo instante.
3. Guardar o backup da base e **os bytes de todos os objetos Storage**, cifrados,
   fora da máquina de origem. O backup SQL inclui metadados Storage, não os
   ficheiros. Consultar as [limitações oficiais dos backups Supabase](https://supabase.com/docs/guides/platform/backups).
4. Restaurar a base no destino segundo o procedimento suportado pela versão
   Supabase. Repor objetos, buckets privados, limites, configurações Auth,
   URLs de redirecionamento, funções e segredos pelo gestor de segredos.
   Os segredos não entram no dump publicado, no ZIP ou neste relatório.
5. Com variáveis protegidas de staging, executar:

   ```bash
   bash scripts/staging-full-db-recovery-audit.sh
   node scripts/staging-full-storage-recovery-audit.mjs
   ```

   Os scripts existentes exigem duas referências distintas e confirmadas.
   O primeiro compara dados e políticas; o segundo percorre buckets e objetos
   e confere todos os bytes por SHA-256. Conferir também os esquemas privados,
   funções, owners e ACLs; o comparador remoto histórico ainda não cobre tudo
   o que o novo ensaio local verifica. Não substituir esta etapa por um único ficheiro.
6. No destino, testar login/MFA com identidades de teste, acesso de organização
   A e recusa de B, abertura/gravação de orçamento e download privado autorizado.
   Não enviar emails reais nem iniciar workers de produção no destino.
7. Medir RPO pelo instante do último dado recuperado e RTO pelo tempo até esses
   percursos funcionarem. Guardar o resultado, falhas, hashes e revisão dos dois
   operadores. Não marcar o ponto fechado enquanto este ensaio não existir.

## Autenticador perdido

Aplica-se às contas **da aplicação**, não à conta do painel Supabase.
Não existe recuperação automática de MFA através de um email de palavra-passe.

1. Abrir um registo de incidente privado. Validar a identidade por dois meios
   independentes já conhecidos da organização; uma mensagem do email afetado
   isoladamente não basta. Um segundo operador confirma conta, organização,
   pedido e motivo. Guardar só a evidência necessária, sem códigos TOTP.
2. Se houver suspeita de intrusão, suspender a conta pelo fluxo administrativo
   existente e verificar que a API recusa operações, mesmo com JWT antigo.
   Não alterar cargos, empresa ou permissões para facilitar a recuperação.
3. Um operador de infraestrutura, fora do browser e com credencial de serviço
   protegida, lista os fatores e remove apenas o fator perdido, pelo ID exato:
   `auth.admin.mfa.deleteFactor({userId,id})`. A [API oficial](https://supabase.com/docs/reference/javascript/auth-admin-deletefactor)
   indica que remover um fator verificado termina as sessões ativas. Não tratar
   isto como revogação instantânea de todos os access tokens já emitidos;
   manter a suspensão e verificar a recusa pela aplicação/API. Confirmar que
   as sessões/refresh tokens anteriores estão revogados e registar o maior prazo
   de validade de access tokens configurado no projeto. Manter a conta suspensa
   até esse prazo terminar após a revogação, a menos que exista verificação de
   sessão revogada no servidor comprovadamente aplicada a todos os acessos.
   Reativar antes pode tornar um access token antigo novamente utilizável.
4. Após esse prazo e após resolver qualquer suspeita de intrusão, o operador autorizado repõe
   `active=true` pelo fluxo normal, conservando o cargo. A conta administrativa
   sem fator passa pelo `MFAGate`, que exige inscrição e confirmação do novo
   autenticador antes do workspace. Políticas e RPCs administrativos continuam
   a exigir AAL2; não as desativar durante a recuperação.
5. Confirmar novo login AAL2, recusa de um token AAL1 numa operação privilegiada
   e ausência de alterações ao cargo/organização. Registar ator, segundo
   verificador, IDs dos fatores, horas e resultado; fechar apenas após validação.
6. Se o único administrador perder o fator, encaminhar ao proprietário de
   infraestrutura com segundo verificador; não criar uma exceção de primeiro
   registo nem promover outra conta pela API pública.

O procedimento está definido, mas o ensaio completo de perda e reposição de MFA
com o serviço Auth ainda falta. Os testes anteriores de recuperação de palavra-passe
não são prova deste procedimento.

## Alertas

`operations-health` aceita POST com segredo de worker e lê oito contadores
operacionais. Recusa respostas incompletas, negativas, fracionárias ou inválidas;
uma falha de medição não aparece como estado saudável. Um contador positivo
envia apenas nome e contagem ao webhook HTTPS. Falhas de entrega devolvem 500.

Os testes `tests/frontend/operational-health.test.mjs` executam o handler real
com transporte controlado: autorização, estado saudável, alerta, contador inválido
e falha do recetor. **Não demonstram entrega a um destinatário real.**

Para operacionalizar: configurar agendamento de cinco minutos e heartbeat externo
que alerte se faltar uma execução por dez minutos; o próprio endpoint não consegue
avisar quando deixa de executar. Configurar deduplicação por métrica e janela no
recetor e enviar a uma pessoa responsável. Num ambiente de teste, produzir uma
fila atrasada, confirmar receção e reconhecimento, resolver a causa e confirmar
o regresso a zero. Registar horários; não publicar payloads com dados de clientes.
Os intervalos são configuração proposta, ainda sem agendamento/recetor comprovados.

## Rollback da aplicação

1. Antes de publicar, preservar ZIP anterior e novo, respetivos SHA-256,
   `release.json`, versão do backend e inventário de migrações. Verificar ambos
   com `python scripts/package-release.py --verify caminho.zip`.
2. Ensaiar em staging a troca do diretório `web/` pela versão anterior. Não
   recompilar o código antigo durante o incidente. Verificar versão carregada,
   login, lista, abertura, gravação e consulta pelo cliente; limpar caches do
   alojamento quando necessário.
3. As adições de `conversation_preview_batch` são compatíveis com a interface
   anterior. Num rollback de frontend mantê-las instaladas. O frontend novo
   usa a leitura anterior apenas quando a RPC está ausente (`PGRST202`).
   Permissões e respostas inválidas nunca disparam esse fallback.
4. Não executar down migrations destrutivas como resposta automática. Se dados
   tiverem sido corrompidos, congelar escritas, preservar o estado atual e usar
   o procedimento de recuperação com ponto temporal e autorização específicos.
5. Guardar tempos de deteção, decisão e recuperação e os testes efetuados.
   A candidata local foi empacotada e verificada; a troca no alojamento e a
   recuperação de produção continuam por ensaiar.
