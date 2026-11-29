const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);

export function supportsApiProxyMethod(method) {
  return ALLOWED_METHODS.has(method);
}
