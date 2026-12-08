/** Parallel operations stay valid together until their originating scope ends. */
export function createOperationScope(){
  let generation=0;
  return {
    capture(){const captured=generation;return ()=>captured===generation;},
    invalidate(){generation++;},
  };
}
