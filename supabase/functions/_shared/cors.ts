// Only the auth site calls these functions from a browser.
const ALLOWED_ORIGINS = new Set([
  'https://auth.praneeth-rdy.com',
  'http://localhost:5180',
  'http://127.0.0.1:5180',
])

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://auth.praneeth-rdy.com',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}
