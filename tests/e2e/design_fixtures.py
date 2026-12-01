"""Shared, synthetic datasets for rendering the production design components."""
import json
from pathlib import Path

def seed_design_workspace(page):
 refs=[]
 for file in ['reference-details','additional-components','abb-expanded-components']:refs+=json.loads(Path('data/'+file+'.json').read_text(encoding='utf8'))
 products=[]
 for brand in dict.fromkeys(row['brand'] for row in refs):products+=next(([row] for row in refs if row['brand']==brand),[])
 page.evaluate("""products=>{
    const q=window.__qa;q.companies=[{id:'atlas',name:'Atlas Engenharia',sector:'Indústria',city:'Aveiro',email:'atlas@example.test',tax_id:'500000001',active:true},{id:'norte',name:'Norte Energia',sector:'Energia',city:'Porto',active:true},{id:'oficina',name:'Oficina do Futuro',sector:'Automação',city:'Lisboa',active:true}];
    q.workspaceBudgets=Array.from({length:8},(_,i)=>({id:'design-'+i,ref:'ORC-2026-'+String(i+1).padStart(4,'0'),name:['Quadro geral de baixa tensão','Automação da linha de produção','Instalação fotovoltaica','Modernização do quadro de comando','Sistema de distribuição','Manutenção técnica','Proteção e monitorização','Iluminação industrial'][i],organization_id:'org-a',company_id:q.companies[i%3].id,company:q.companies[i%3],created_by:'00000000-0000-4000-8000-000000000001',assigned_to:null,status:['rascunho','pendente_aprovacao','enviado','aceite','aprovado','em_execucao','pedido_alteracoes','concluido'][i],version:1,date:'2026-11-28',valid_until:'2026-12-04',created_at:'2026-11-28T12:00:00Z',include_tax:true,tax_rate:23,panels:[],commercial_document:{issuer_name:'Tercis Engenharia',issuer_address:'Aveiro',issuer_tax_id:'PT500000001',payment_terms:'30 dias'},items:[{id:'line-'+i,code:'PART-'+i,description:'Equipamento e instalação',quantity:i+1,unit_cost:400,margin:20,discount:0}]}));
    q.workspaceBudgets.forEach(b=>q.versions[b.id]=b.version);
    const by_status={};q.workspaceBudgets.forEach(b=>by_status[b.status]=(by_status[b.status]??0)+1);
    const recent=q.workspaceBudgets.map((b,i)=>({...b,amount:590.4*(i+1)}));
    q.dashboardSummary={quote_count:8,pending_count:3,approved_count:3,client_count:3,companies_count:3,quote_volume:21254.4,approval_count:1,expiring_count:1,by_status,recent:recent.slice(0,7)};
    q.reportRows=recent.map(b=>({...b,company_name:b.company.name}));
    q.catalogItems=products.map((row,i)=>({...row,id:'component-'+i,unit_cost:25+i*8,price_pending:false,price_updated_at:'2026-11-28T12:00:00Z',supplier:row.brand,active:true}));
    q.changeProfile({full_name:'Diogo Ferreira'});
   }""",products)
