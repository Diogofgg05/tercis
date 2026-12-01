import {createContext,useContext} from 'react';

export type DraftRecoveryNotice={
  count:number;
  error:string;
  onOpen:()=>void;
  current?:{name:string;detail?:string;onOpen:()=>void};
};

export const DraftRecoveryContext=createContext<DraftRecoveryNotice|null>(null);
export const useDraftRecoveryNotice=()=>useContext(DraftRecoveryContext);
