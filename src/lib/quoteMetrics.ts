export type QuoteMetricsData={count:number;total:number;negotiation:number;approved:number;pending:number;expired:number;conversion:number|null};
export function parseQuoteMetrics(value:unknown):QuoteMetricsData{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Indicadores não confirmados pelo servidor.');
 const row=value as Record<string,unknown>;
 for(const key of ['count','total','negotiation','approved','pending','expired'])if(typeof row[key]!=='number'||!Number.isFinite(row[key])||row[key]<0)throw Error('Indicadores não confirmados pelo servidor.');
 for(const key of ['count','pending','expired'])if(!Number.isSafeInteger(row[key])||Number(row[key])>Number(row.count))throw Error('Contagens de indicadores inválidas.');
 if(row.conversion!==null&&(typeof row.conversion!=='number'||!Number.isFinite(row.conversion)||row.conversion<0||row.conversion>100))throw Error('Taxa de conversão inválida.');
 return row as QuoteMetricsData;
}
