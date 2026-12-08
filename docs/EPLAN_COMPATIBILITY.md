# EPLAN — fronteira de compatibilidade

**Compatibilidade real não validada.** O proprietário indicou não ter instalação licenciada nem ficheiro exportado disponível. Não foram executados EPLAN nem exportação/importação nativa.

Existe intercâmbio neutro BOM por CSV UTF-8/semicolon e importação CSV/XLSX com mapeamento e revisão. O motor procura identificações exatas no catálogo, agora com paginação por cursor e deteção de alterações entre páginas; custos e referências têm confirmação explícita. A exportação comercial não inclui custos internos.

Não chamar «compatível com EPLAN» a um CSV sintético que só passa no importador TERCIS. Para fechar: obter exportação autorizada com versão/origem, separador, encoding, unidades, referências, variantes e quantidades; registar mapeamento; importar e reconciliar com a BOM de origem; exportar e validar na instalação real. Não inferir equivalência elétrica nem referências em falta.

Mapeamentos de colunas reutilizáveis estão implementados para CSV/XLSX: até dez por empresa e utilizador neste navegador. O importador rejeita reutilização quando os cabeçalhos, a sua ordem ou os separadores mudam; mantém a revisão explícita de referências e custos. A preferência local não substitui um template partilhado no servidor nem representa um perfil EPLAN certificado. Testes unitários verificam estes contratos e o teste de navegador guarda e reaplica o mapeamento antes da confirmação.

A validação bidirecional com um ficheiro EPLAN real continua pendente. O formato neutro existente é preservado sem inventar esquema nativo.
