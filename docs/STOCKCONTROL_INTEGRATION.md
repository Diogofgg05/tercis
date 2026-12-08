# StockControl — contrato opcional v1

Sem ligação real, credenciais, disponibilidade inventada ou reservas externas. O funcionamento do TERCIS continua independente.

`src/quotation/stockControlContract.ts` define pedido versão 1: empresa, orçamento/versão, UUID de idempotência e linhas de materiais incluídos com referência/fabricante/unidade/quantidade. Não exporta custo, margem ou notas. A futura fronteira de servidor deve derivar a empresa e autorização da sessão/DB; nunca confiar num `organizationId` enviado pelo browser.

Disponibilidade tem de corresponder a todas as linhas, empresa, identidade e unidade, com instante observado. `null` significa desconhecido e nunca é convertido em stock zero ou disponibilidade confirmada. O parser recusa faltas, duplicações, valores negativos e dados de outra empresa.

Política de retry testável: 429/502/503/504, até três retries com backoff 1/2/4 segundos; conservar a mesma chave idempotente e respeitar Retry-After no adaptador real. Não repetir automaticamente operações 401/403 ou uma reserva sem idempotência.

Os testes de contrato são **simulados**, sem fornecedor. Ainda faltam adaptador servidor, autenticação por organização, outbox persistente/idempotência, webhooks assinados com proteção replay/deduplicação, reconciliação, auditoria, cancelamentos e homologação pelo StockControl. Nenhuma reserva real foi solicitada.
