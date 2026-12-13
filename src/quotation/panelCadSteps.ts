export const panelCadSteps=[{id:'cabinet',label:'Caixa'},{id:'door',label:'Porta'},{id:'interior',label:'Interior'},{id:'requirements',label:'Requisitos'},{id:'final',label:'Vista final'},{id:'request',label:'Pedido'}] as const;
export type PanelCadStep=typeof panelCadSteps[number]['id'];
