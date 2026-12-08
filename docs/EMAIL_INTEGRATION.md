# Email — integração e pendências

O proprietário indicou não ter conta Resend. Indicou um destinatário de teste autorizado na conversa; o endereço não precisa de ser publicado no repositório. **Nenhum envio real foi comprovado.**

O código existente inclui outbox, claim/attempts, idempotência e webhook HMAC com timestamp e deduplicação no PostgreSQL. As funções foram instaladas no staging, mas sem configuração de fornecedor devem permanecer fechadas/desativadas.

Configuração necessária: conta do fornecedor, domínio controlado pelo proprietário, remetente autorizado, SPF/DKIM e política DMARC ajustada à operação; `RESEND_API_KEY`, `TERCIS_EMAIL_FROM`, `TERCIS_APP_URL`, `RESEND_WEBHOOK_SECRET` e segredo de worker no cofre do ambiente. Não usar um endereço Gmail como domínio de envio empresarial verificável.

Separar SMTP de Supabase Auth (convites/recuperação) do envio comercial Resend. Testar ambos com o destinatário autorizado. Autoconfirmação de contas sintéticas não prova que um convite ou recuperação chegou.

Fecho: enviar versão publicada imutável, comparar valores/documento com preview/PDF, confirmar entrega por webhook e caixa real, provocar falha/retry e repetir webhook. Confirmar também bouncing, destinatário errado, revisão e reenvio sem duplicação. Não há evidência nesta entrega de anexo PDF binário real gerado/enviado pelo worker; essa exigência continua aberta.
