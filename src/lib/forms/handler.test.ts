import { describe, expect, it, vi } from 'vitest';
import { buildEmail, handleContact, MAX_BODY_BYTES, type Env } from './handler';
import { validate } from './validate';

const ORIGIN = 'https://lifebridge.example';
const env: Env = {
  TURNSTILE_SECRET_KEY: 'real-secret',
  SENDBYTE_API_KEY: 'sk_test_abc',
  FORM_TO_EMAIL: 'enquiries@lifebridge.example',
  FORM_FROM_EMAIL: 'website@lifebridge.example',
};

const contact = {
  form: 'contact',
  name: 'Ada Obi',
  phone: '+234 803 000 0000',
  email: 'ada@example.org',
  message: 'Do you do thyroid tests?',
  'cf-turnstile-response': 'tok',
};
const partner = {
  form: 'partner',
  name: 'Dr Bello',
  organisation: 'Bello Clinic',
  role: 'Medical director',
  type: 'clinic',
  phone: '08030000000',
  email: 'bello@clinic.example',
  message: 'We would like to refer patients.',
  'cf-turnstile-response': 'tok',
};

function post(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
  method = 'POST',
) {
  const body = new URLSearchParams(fields);
  return new Request(`${ORIGIN}/api/contact`, {
    method,
    headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: method === 'GET' ? undefined : body,
  });
}

/** Fake upstreams: Turnstile siteverify + SendByte. */
function upstream(opts: { human?: boolean; hostname?: string; sendStatus?: number } = {}) {
  const calls: { url: string; body: unknown; headers: Headers }[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const headers = new Headers(init?.headers);
    if (u.includes('turnstile')) {
      calls.push({
        url: u,
        body: Object.fromEntries(new URLSearchParams(String(init?.body))),
        headers,
      });
      return Response.json({
        success: opts.human ?? true,
        hostname: opts.hostname ?? 'lifebridge.example',
      });
    }
    calls.push({ url: u, body: JSON.parse(String(init?.body)), headers });
    const status = opts.sendStatus ?? 201;
    return Response.json(
      status < 300 ? { id: 'em_1', status: 'queued' } : { error: { code: 'validation_error' } },
      { status },
    );
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

describe('handleContact', () => {
  it('sends one email for a valid contact form, with reply_to', async () => {
    const { fetchImpl, calls } = upstream();
    const res = await handleContact(
      post(contact, { 'CF-Connecting-IP': '102.89.0.1' }),
      env,
      fetchImpl,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body).toMatchObject({
      secret: 'real-secret',
      response: 'tok',
      remoteip: '102.89.0.1',
    });
    const email = calls[1]!;
    expect(email.url).toBe('https://api.sendbyte.africa/v1/emails');
    expect(email.headers.get('Authorization')).toBe('Bearer sk_test_abc');
    expect(email.body).toMatchObject({
      from: 'Life Bridge website <website@lifebridge.example>',
      to: 'enquiries@lifebridge.example',
      reply_to: 'ada@example.org',
      subject: 'Website enquiry from Ada Obi',
      tags: ['website-contact'],
    });
    expect((email.body as { idempotency_key: string }).idempotency_key).toMatch(
      /^website-contact-[0-9a-f]{64}$/,
    );
  });

  it('sends a partner enquiry', async () => {
    const { fetchImpl, calls } = upstream();
    const res = await handleContact(post(partner), env, fetchImpl);
    expect(res.status).toBe(200);
    expect(calls[1]!.body).toMatchObject({
      subject: 'Partner enquiry: Bello Clinic (clinic)',
      reply_to: 'bello@clinic.example',
    });
  });

  it('omits reply_to when no email was given', async () => {
    const { fetchImpl, calls } = upstream();
    await handleContact(post({ ...contact, email: '' }), env, fetchImpl);
    expect(calls[1]!.body).not.toHaveProperty('reply_to');
  });

  it('rejects anything but POST', async () => {
    const res = await handleContact(post(contact, {}, 'GET'), env, upstream().fetchImpl);
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST');
  });

  it('rejects other origins and missing Origin', async () => {
    const { fetchImpl, calls } = upstream();
    expect(
      (await handleContact(post(contact, { Origin: 'https://evil.example' }), env, fetchImpl))
        .status,
    ).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(contact),
    });
    expect((await handleContact(noOrigin, env, fetchImpl)).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('rejects bodies over 10 KB', async () => {
    const res = await handleContact(
      post({ ...contact, message: 'x'.repeat(MAX_BODY_BYTES) }),
      env,
      upstream().fetchImpl,
    );
    expect(res.status).toBe(413);
  });

  it('pretends success but sends nothing when the honeypot is filled', async () => {
    const { fetchImpl, calls } = upstream();
    const res = await handleContact(
      post({ ...contact, website: 'http://spam.example' }),
      env,
      fetchImpl,
    );
    expect(await res.json()).toEqual({ ok: true });
    expect(calls).toHaveLength(0);
  });

  it('rejects a failed or missing Turnstile check', async () => {
    const bot = upstream({ human: false });
    expect((await handleContact(post(contact), env, bot.fetchImpl)).status).toBe(400);
    expect(bot.calls).toHaveLength(1); // no email
    const noToken: Record<string, string> = { ...contact };
    delete noToken['cf-turnstile-response'];
    expect((await handleContact(post(noToken), env, upstream().fetchImpl)).status).toBe(400);
  });

  it('rejects a token issued for another hostname', async () => {
    const res = await handleContact(
      post(contact),
      env,
      upstream({ hostname: 'other.example' }).fetchImpl,
    );
    expect(res.status).toBe(400);
  });

  it('accepts the test hostname only with the test secret', async () => {
    const real = await handleContact(
      post(contact),
      env,
      upstream({ hostname: 'example.com' }).fetchImpl,
    );
    expect(real.status).toBe(400);
    const testEnv = { ...env, TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' };
    const test = await handleContact(
      post(contact),
      testEnv,
      upstream({ hostname: 'example.com' }).fetchImpl,
    );
    expect(test.status).toBe(200);
  });

  it('returns 422 with field names (not values) for invalid fields', async () => {
    const { fetchImpl, calls } = upstream();
    const res = await handleContact(
      post({ ...contact, phone: 'call me', email: 'nope' }),
      env,
      fetchImpl,
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { fields: string[] };
    expect(body.fields.sort()).toEqual(['email', 'phone']);
    expect(JSON.stringify(body)).not.toContain('call me');
    expect(calls).toHaveLength(1); // Turnstile only
  });

  it('returns a generic error if SendByte fails, and when not configured', async () => {
    const res = await handleContact(post(contact), env, upstream({ sendStatus: 422 }).fetchImpl);
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toMatch(/could not be sent/);
    const unconfigured = await handleContact(
      post(contact),
      { ...env, SENDBYTE_API_KEY: '' },
      upstream().fetchImpl,
    );
    expect(unconfigured.status).toBe(500);
  });

  it('accepts multipart/form-data (what the browser sends)', async () => {
    const fd = new FormData();
    Object.entries(contact).forEach(([k, v]) => fd.append(k, v));
    const req = new Request(`${ORIGIN}/api/contact`, {
      method: 'POST',
      headers: { Origin: ORIGIN },
      body: fd,
    });
    expect((await handleContact(req, env, upstream().fetchImpl)).status).toBe(200);
  });
});

describe('buildEmail', () => {
  it('escapes HTML so form input cannot inject markup', () => {
    const r = validate({
      ...contact,
      name: 'Eve <script>x</script>',
      message: '<img src=x onerror=alert(1)>',
    });
    if (!r.ok) throw new Error('should be valid');
    const { html } = buildEmail(r.data);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('validate', () => {
  it('cleans control characters and whitespace', () => {
    const r = validate({
      ...contact,
      name: '  Ada\u0000  Obi ',
      message: 'Line 1\n\n\n\nLine 2\u0007',
    });
    expect(r.ok && r.data.name).toBe('Ada Obi');
    expect(r.ok && r.data.message).toBe('Line 1\n\nLine 2');
  });

  it('requires email for partners but not for contact', () => {
    expect(validate({ ...contact, email: '' }).ok).toBe(true);
    expect(validate({ ...partner, email: '' })).toEqual({ ok: false, fields: ['email'] });
  });

  it('rejects an unknown partner type and an unknown form', () => {
    expect(validate({ ...partner, type: 'pharmacy' })).toEqual({ ok: false, fields: ['type'] });
    expect(validate({ ...contact, form: 'other' }).ok).toBe(false);
  });
});
