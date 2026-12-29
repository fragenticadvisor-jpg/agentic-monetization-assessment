// Still Hired: checks an access code, then returns the lessons. Lessons are stored encrypted because this repository is public.
// Vercel settings needed: SH_KEY (long random text), SH_ADMIN (password for /still-hired/codes), SH_BLOCKED (optional, emails separated by commas)
const c = require('crypto');
const sub = use => Buffer.from(c.hkdfSync('sha256', process.env.SH_KEY, 'still-hired', use, 32));
const clean = e => String(e || '').trim().toLowerCase();
const same = (a, b) => c.timingSafeEqual(c.createHash('sha256').update(String(a)).digest(), c.createHash('sha256').update(String(b)).digest());
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeFor = email => [...c.createHmac('sha256', sub('codes')).update(clean(email)).digest().subarray(0, 16)].map(b => ABC[b % 32]).join('').match(/.{4}/g).join('-');
function lessons() {
  const b = Buffer.from(require('./_lessons.js'), 'base64');
  const d = c.createDecipheriv('aes-256-gcm', sub('lessons'), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const no = (s, error) => res.status(s).json({ error });
  if (req.method !== 'POST') return no(405, 'Not allowed.');
  if (!process.env.SH_KEY || process.env.SH_KEY.length < 32) return no(503, 'The course is not switched on yet.');
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}; } catch { return no(400, 'Something went wrong. Try again.'); }
  const email = clean(b.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return no(400, 'Enter the email address you gave at checkout.');
  if (b.admin !== undefined) {
    if (!process.env.SH_ADMIN || process.env.SH_ADMIN.length < 16 || !same(b.admin, process.env.SH_ADMIN)) return no(401, 'That password is not right.');
    return res.status(200).json({ code: codeFor(email) });
  }
  const given = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const off = (process.env.SH_BLOCKED || '').split(',').map(clean).includes(email);
  if (off || !same(given, codeFor(email).replace(/-/g, ''))) return no(401, "That email and code don't match. Check both and try again.");
  try { return res.status(200).json(lessons()); } catch { return no(500, 'The lessons could not be opened. Please contact us.'); }
};
