export const panelCadSteps=[{id:'cabinet',label:'Caixa'},{id:'door',label:'Porta'},{id:'interior',label:'Interior'},{id:'final',label:'Vista final'}] as const;
export type PanelCadStep=typeof panelCadSteps[number]['id'];
