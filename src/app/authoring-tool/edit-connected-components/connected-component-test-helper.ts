export function createConnectedComponentObject(
  nodeId: string,
  componentId: string,
  type: string = 'importWork'
): any {
  return {
    nodeId: nodeId,
    componentId: componentId,
    type: type
  };
}
