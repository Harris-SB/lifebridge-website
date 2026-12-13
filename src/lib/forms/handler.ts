/**
 * Contact / partner form handler, used by functions/api/contact.ts (Cloudflare Pages Function).
 * Plain Request/Response/fetch so it can be unit-tested without Wrangler.
 *
 * Steps (CLAUDE.md "Forms"): POST only → same origin → body ≤ 10 KB → honeypot empty →
 * Turnstile verified server-side → fields validated → one email to FORM_TO_EMAIL via SendByte
 * → { ok: true }. Errors return a generic message; input is never echoed back. Nothing is stored.
 */
import { validate, type FormData as Data } from './validate';

export interface Env {
  TURNSTILE_SECRET_KEY?: string;
  SENDBYTE_API_KEY?: string;
  FORM_TO_EMAIL?: string;
  FORM_FROM_EMAIL?: string;
  /** Optional override, e.g. for tests. Defaults to https://api.sendbyte.africa */
  SENDBYTE_BASE_URL?: string;
}

export const MAX_BODY_BYTES = 10 * 1024;
const TURNSTILE_VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Cloudflare's documented always-pass test secret (pairs with the test site key). */
export const TURNSTILE_TEST_SECRET = '1x0000000000000000000000000000000AA';

type Fetch = typeof fetch;

function json(status: number, body: Record<string, unknown>, extra: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

const fail = (status: number, error: string, extra?: HeadersInit) =>
  json(status, { ok: false, error }, extra);

const GENERIC = 'Your message could not be sent. Please try again, or contact us on WhatsApp.';

export async function handleContact(
  request: Request,
  env: Env,
  fetchImpl: Fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'Method not allowed.', { Allow: 'POST' });

  // Same-origin only: browsers always send Origin on a cross-site or fetch() POST.
  const origin = request.headers.get('Origin');
  if (!origin || origin !== new URL(request.url).origin) return fail(403, 'Forbidden.');

  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) return fail(413, 'Message too long.');
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY_BYTES) return fail(413, 'Message too long.');

  const contentType = request.headers.get('Content-Type') ?? '';
  if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)/i.test(contentType)) {
    return fail(415, 'Unsupported content type.');
  }
  let fields: Record<string, unknown>;
  try {
    const parsed = await new Response(raw, { headers: { 'Content-Type': contentType } }).formData();
    fields = Object.fromEntries([...parsed.entries()].filter(([, v]) => typeof v === 'string'));
  } catch {
    return fail(400, GENERIC);
  }

  // Honeypot filled → almost certainly a bot. Pretend success, send nothing.
  if (typeof fields.website === 'string' && fields.website.trim() !== '')
    return json(200, { ok: true });

  if (
    !env.TURNSTILE_SECRET_KEY ||
    !env.SENDBYTE_API_KEY ||
    !env.FORM_TO_EMAIL ||
    !env.FORM_FROM_EMAIL
  ) {
    console.error(
      'contact form: missing TURNSTILE_SECRET_KEY / SENDBYTE_API_KEY / FORM_TO_EMAIL / FORM_FROM_EMAIL',
    );
    return fail(500, GENERIC);
  }

  const token =
    typeof fields['cf-turnstile-response'] === 'string' ? fields['cf-turnstile-response'] : '';
  if (!token || token.length > 2048) return fail(400, 'Security check failed. Please try again.');
  const human = await verifyTurnstile(token, request, env.TURNSTILE_SECRET_KEY, fetchImpl);
  if (!human) return fail(400, 'Security check failed. Please try again.');

  const result = validate(fields);
  if (!result.ok)
    return json(422, {
      ok: false,
      error: 'Please check the highlighted fields.',
      fields: result.fields,
    });

  try {
    await sendEmail(
      result.data,
      {
        apiKey: env.SENDBYTE_API_KEY,
        to: env.FORM_TO_EMAIL,
        from: env.FORM_FROM_EMAIL,
        baseUrl: env.SENDBYTE_BASE_URL ?? 'https://api.sendbyte.africa',
      },
      fetchImpl,
    );
  } catch (error) {
    console.error('contact form: SendByte failed:', error instanceof Error ? error.message : error);
    return fail(502, GENERIC);
  }
  return json(200, { ok: true });
}

async function verifyTurnstile(token: string, request: Request, secret: string, fetchImpl: Fetch) {
  const body = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) body.set('remoteip', ip);
  try {
    const res = await fetchImpl(TURNSTILE_VERIFY, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const outcome = (await res.json()) as { success?: boolean; hostname?: string };
    if (!outcome.success) return false;
    // The token must have been issued on this site. Cloudflare's test secret reports
    // "example.com", which is accepted only with that test secret (previews without keys).
    const host = new URL(request.url).hostname;
    const testSecret = secret === TURNSTILE_TEST_SECRET;
    return outcome.hostname === host || (testSecret && outcome.hostname === 'example.com');
  } catch {
    return false;
  }
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function buildEmail(d: Data) {
  const rows: [string, string][] =
    d.form === 'contact'
      ? [
          ['Name', d.name],
          ['Phone', d.phone],
          ['Email', d.email ?? '(not given)'],
        ]
      : [
          ['Name', d.name],
          ['Organisation', d.organisation],
          ['Role', d.role],
          ['Type', d.type],
          ['Phone', d.phone],
          ['Email', d.email],
        ];
  const subject =
    d.form === 'contact'
      ? `Website enquiry from ${d.name}`
      : `Partner enquiry: ${d.organisation} (${d.type})`;
  const heading = d.form === 'contact' ? 'Contact form' : 'Partner enquiry form';
  const text = [
    `${heading} (lifebridge website)`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Message:',
    d.message,
    '',
    'Reply to this email to answer (reply-to is set to the sender when they gave an email).',
  ].join('\n');
  const html = `<h2 style="font-family:Arial,sans-serif;color:#12314A">${heading}</h2>
<table style="font-family:Arial,sans-serif;border-collapse:collapse">${rows
    .map(
      ([k, v]) =>
        `<tr><th style="text-align:left;padding:4px 12px 4px 0;color:#4E5A61">${k}</th><td style="padding:4px 0">${escapeHtml(v)}</td></tr>`,
    )
    .join('')}</table>
<p style="font-family:Arial,sans-serif;white-space:pre-wrap">${escapeHtml(d.message)}</p>`;
  return { subject: subject.slice(0, 200), text, html };
}

async function sendEmail(
  d: Data,
  cfg: { apiKey: string; to: string; from: string; baseUrl: string },
  fetchImpl: Fetch,
) {
  const { subject, text, html } = buildEmail(d);
  // Same content on the same day = same key, so a double-submit sends one email.
  const day = new Date().toISOString().slice(0, 10);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day}\n${text}`));
  const key = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');

  const base = cfg.baseUrl.replace(/\/$/, '');
  const res = await fetchImpl(`${base}/v1/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      from: `Life Bridge website <${cfg.from}>`,
      to: cfg.to,
      ...(d.email ? { reply_to: d.email } : {}),
      subject,
      text,
      html,
      tags: [`website-${d.form}`],
      idempotency_key: `website-${d.form}-${key}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status !== 200 && res.status !== 201) {
    const err = (await res.json().catch(() => ({}))) as { error?: { code?: string } };
    throw new Error(`HTTP ${res.status} ${err.error?.code ?? ''}`.trim());
  }
}
