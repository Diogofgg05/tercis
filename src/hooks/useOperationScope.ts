import {useLayoutEffect,useRef} from 'react';
import {createOperationScope} from '../lib/operationScope';

export function useOperationScope(){
  const scope=useRef<ReturnType<typeof createOperationScope>>();
  if(!scope.current)scope.current=createOperationScope();
  const current=scope.current;
  useLayoutEffect(()=>()=>current.invalidate(),[current]);
  return current;
}
