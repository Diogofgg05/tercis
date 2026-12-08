export function createRequestGuard() {
  let currentRequest = 0;
  return {
    begin: () => ++currentRequest,
    isCurrent: (request: number) => request === currentRequest,
    invalidate: () => { currentRequest++; },
  };
}
