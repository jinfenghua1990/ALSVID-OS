// A missing publication is a valid state; a failed upstream is not.
export async function readPublishedResponse<T>(response: Response): Promise<T | null> {
  if (response.status === 204) return null;
  if (response.status === 404 && !response.headers.get('content-type')?.includes('text/html')) return null;
  if (!response.ok) throw new Error(`Published content API returned HTTP ${response.status}`);
  // Fastify may serialize an absent publication as an empty body or JSON null.
  const body = await response.text();
  return body.trim() ? JSON.parse(body) as T | null : null;
}
