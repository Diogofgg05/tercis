# Antivírus — evidência real e limites

Foi executado ClamAV **1.5.5**, imagem oficial fixada por digest:

`clamav/clamav:1.5.5_base@sha256:548d1393f9623108e24867107d0efe13ff29b9bff6a2a52efe7d9541f8d10a2b`.

Assinaturas observadas: `28205`, 8 de dezembro de 2026; ficheiros `main.cvd`, `daily.cvd`, `bytecode.cvd`. [Release oficial](https://github.com/Cisco-Talos/clamav/releases/tag/clamav-1.5.5) e [documentação Docker](https://docs.clamav.net/manual/Installing/Docker.html).

`scripts/test-clamav-local.mjs` iniciou o daemon limitado a 2 CPU / 2 GiB, expôs apenas loopback e exercitou o gateway real de produção. O contentor foi removido no final; segredo gerado só em memória.

Passaram oito verificações: autenticação recusada, texto limpo, bytes PDF limpos, PNG limpo, assinatura **EICAR inofensiva** detetada, tamanho excessivo recusado, MIME do transporte recusado e daemon indisponível devolvendo 503. Evidência: `output/production-readiness-20261206/antivirus.json` e `logs/clamav.log`.

Não é um ensaio alojado Storage→worker→ClamAV→download. O PDF do teste de scanner é conteúdo inofensivo com cabeçalho PDF, não prova de validade estrutural do documento. O gateway deteta malware; MIME e estrutura são responsabilidades complementares do pipeline. Não foram usados ficheiros de malware real.

Antes do lançamento: alojar gateway HTTPS privado, configurar segredo/URL, atualizar assinaturas, monitorizar versão/idade/saúde, agendar worker e testar ficheiros reais autorizados, corrompidos, MIME falso, limites, indisponibilidade, retries concorrentes e download só após CLEAN. Preservar quarentena em qualquer erro. Não publicar a porta clamd.
