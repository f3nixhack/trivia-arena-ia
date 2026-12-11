/**
 * Cloudflare Pages Function — Enruta automáticamente todo `/api/*`
 * al mismo dominio HTTPS de tu Mini App (0 problemas de CORS, $0/mes).
 */
import { handleApiRequest } from '../../server/api.js';

export async function onRequest(context) {
  return handleApiRequest(context.request, context.env);
}
