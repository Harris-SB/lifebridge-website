/**
 * Cloudflare Pages Function: POST /api/contact (contact and partner forms).
 * All logic lives in src/lib/forms/handler.ts (unit-tested). Env vars: see .env.example.
 * https://developers.cloudflare.com/pages/functions/
 */
import { handleContact, type Env } from '../../src/lib/forms/handler';

export const onRequest = (context: { request: Request; env: Env }): Promise<Response> =>
  handleContact(context.request, context.env);
