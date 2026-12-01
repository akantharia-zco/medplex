// Vercel serverless function: receives the contact form and emails it via Resend.
// Env vars (Vercel -> Project -> Settings -> Environment Variables):
//   RESEND_API_KEY  required
//   LEADS_TO        required, address that receives leads (comma-separated for several)
//   LEADS_FROM      optional, e.g. "MedPlex Leads <leads@yourdomain.com>" (domain verified in Resend)
const hits = new Map();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : '');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body || {};

  // Honeypot: bots fill the hidden field; pretend success.
  if (body.company_website) return res.status(200).json({ ok: true });

  // Best-effort rate limit (per warm instance): 5 requests / 10 min / IP.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 600000);
  if (recent.length >= 5) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  hits.set(ip, [...recent, now]);

  const name = clean(body.name, 120);
  const email = clean(body.email, 200);
  const phone = clean(body.phone, 40);
  const role = clean(body.role, 40);
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter your name and a valid email address.' });
  }

  const { RESEND_API_KEY, LEADS_TO } = process.env;
  if (!RESEND_API_KEY || !LEADS_TO) {
    console.error('Missing RESEND_API_KEY or LEADS_TO');
    return res.status(500).json({ error: 'Contact form is not configured yet.' });
  }

  const html = `<h2>New MedPlex Physician Network inquiry</h2>
<p><b>Name:</b> ${esc(name)}<br><b>Email:</b> ${esc(email)}<br><b>Phone:</b> ${esc(phone) || '-'}<br><b>I am a:</b> ${esc(role) || '-'}</p>
<p><b>Message:</b></p><p>${esc(message).replace(/\n/g, '<br>') || '-'}</p>`;
  const text = `New MedPlex Physician Network inquiry\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || '-'}\nI am a: ${role || '-'}\n\n${message || '-'}`;

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.LEADS_FROM || 'MedPlex Leads <onboarding@resend.dev>',
        to: LEADS_TO.split(',').map((s) => s.trim()).filter(Boolean),
        reply_to: email,
        subject: `New inquiry: ${name}${role ? ' (' + role + ')' : ''}`,
        html,
        text,
      }),
    });
    if (!r.ok) {
      console.error('Resend error', r.status, await r.text());
      return res.status(502).json({ error: 'Could not send your message. Please try again shortly.' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'Could not send your message. Please try again shortly.' });
  }
};

function safeParse(s) { try { return JSON.parse(s); } catch { return {}; } }
