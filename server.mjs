import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DOWNLOADS_DIR = path.join(ROOT_DIR, 'downloads');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const LEADS_FILE = path.join(DATA_DIR, 'solicitudes_descarga.json');

const PORT = Number(process.env.PORT || 4350);
const HOST = '0.0.0.0';

const BRAND_NAME = 'Slyce PRO';
const SUPPORT_EMAIL = 'support@slycepro.com';
const DEFAULT_CLOUD_API_ORIGIN = 'https://slyce-cloud.up.railway.app';
const CLOUD_API_ORIGIN = String(process.env.CLOUD_API_ORIGIN || DEFAULT_CLOUD_API_ORIGIN).trim().replace(/\/+$/, '');
const CLOUD_PANEL_URL = String(process.env.CLOUD_PANEL_URL || CLOUD_API_ORIGIN).trim().replace(/\/+$/, '');
const GITHUB_PACK_REPO = String(process.env.GITHUB_PACK_REPO || 'TCGVash/Webslyce').trim();
const GITHUB_RELEASE_TOKEN = String(process.env.GITHUB_RELEASE_TOKEN || '').trim();
const RESEND_API_KEY = String(process.env.RESEND_API_KEY || '').trim();
const RESEND_FROM = String(process.env.RESEND_FROM || 'Slyce PRO <downloads@slycepro.com>').trim();
const WEB_LEAD_SECRET = String(process.env.WEB_LEAD_SECRET || '').trim();
const DOWNLOAD_LINK_SECRET = String(
  process.env.DOWNLOAD_LINK_SECRET
  || process.env.INTERNAL_LINK_SECRET
  || RESEND_API_KEY
  || 'slyce-download-dev-secret-2026'
).trim();
const INTERNAL_LINK_SECRET = String(
  process.env.INTERNAL_LINK_SECRET
  || RESEND_API_KEY
  || DOWNLOAD_LINK_SECRET
).trim();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.exe': 'application/vnd.microsoft.portable-executable',
  '.txt': 'text/plain; charset=utf-8',
};

const RATE_BUCKETS = new Map();

function checkRateLimit(req, key, maxHits = 20, windowMs = 10 * 60 * 1000) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || req.socket?.remoteAddress || 'local';
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();
  const prev = RATE_BUCKETS.get(bucketKey);
  if (!prev || now > prev.resetAt) {
    RATE_BUCKETS.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  prev.count += 1;
  return prev.count <= maxHits;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendHtml(res, statusCode, html, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(html);
}

async function parseJsonBody(req, limitBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeLang(raw, fallback = 'en') {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'es' || val.startsWith('es-')) return 'es';
  if (val === 'en' || val.startsWith('en-')) return 'en';
  return fallback;
}

function getPublicOrigin(req) {
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  const proto = protoHeader || (hostHeader.includes('localhost') || hostHeader.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${hostHeader}`;
}

function safeEqualSecret(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorizedInternal(req) {
  const auth = String(req.headers.authorization || '').trim();
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const headerSecret = String(req.headers['x-internal-secret'] || bearer || '').trim();
  if (!headerSecret) return false;
  const accepted = [INTERNAL_LINK_SECRET, DOWNLOAD_LINK_SECRET, RESEND_API_KEY].filter(Boolean);
  return accepted.some((secret) => safeEqualSecret(headerSecret, secret));
}

function signTokenPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', DOWNLOAD_LINK_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyDownloadToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'missing_or_malformed' };
  }
  const dotIdx = token.lastIndexOf('.');
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return { valid: false, reason: 'malformed' };

  const expectedSig = crypto
    .createHmac('sha256', DOWNLOAD_LINK_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!safeEqualSecret(sig, expectedSig)) {
    return { valid: false, reason: 'invalid_signature' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const exp = Number(parsed?.exp || 0);
    if (!Number.isFinite(exp) || Date.now() > exp) {
      return { valid: false, reason: 'expired', payload: parsed };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'invalid_payload' };
  }
}

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readLeads() {
  try {
    if (!fs.existsSync(LEADS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LEADS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLeads(list) {
  ensureDataDir();
  const tmp = `${LEADS_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
  fs.renameSync(tmp, LEADS_FILE);
}

function findLocalInstallerExe() {
  try {
    if (!fs.existsSync(DOWNLOADS_DIR)) return null;
    const files = fs
      .readdirSync(DOWNLOADS_DIR)
      .filter((f) => /\.exe$/i.test(f) && /slyce/i.test(f))
      .sort()
      .reverse();
    if (!files.length) return null;
    const fileName = files[0];
    const fullPath = path.join(DOWNLOADS_DIR, fileName);
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size <= 0) return null;
    return { fileName, fullPath, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '—';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatExpirationText(expMs, lang = 'en') {
  const iso = new Date(expMs);
  if (lang === 'es') {
    return iso.toLocaleString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      hour12: false,
    }) + ' UTC';
  }
  return iso.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    hour12: true,
  }) + ' UTC';
}

function buildTrialEmailHtml({ workshopName, managerName, downloadUrl, expiresText, origin, lang = 'en' }) {
  const isEs = lang === 'es';
  const logoUrl = `${origin}/assets/slyce-logo-hd.png`;
  const title = isEs
    ? 'Tu enlace de descarga de Slyce PRO (Prueba Gratis 7 Días)'
    : 'Your Slyce PRO Installer & 7-Day Free Trial Link';
  const greeting = isEs
    ? `Hola <strong>${escapeHtml(managerName)}</strong>,`
    : `Hello <strong>${escapeHtml(managerName)}</strong>,`;
  const intro = isEs
    ? `Tu solicitud para <strong>${escapeHtml(workshopName)}</strong> ha sido registrada. Usa el siguiente botón para descargar el instalador oficial de Windows y activar tu prueba completa de 7 días.`
    : `Your download request for <strong>${escapeHtml(workshopName)}</strong> is ready. Click below to download the official Windows installer and activate your full 7-day trial.`;
  const cta = isEs ? 'Descargar Slyce PRO para Windows' : 'Download Slyce PRO for Windows';
  const stepsTitle = isEs ? 'Cómo activar tu prueba de 7 días:' : 'How to activate your 7-day trial:';
  const steps = isEs
    ? [
        '1. Ejecuta <strong>Slyce_PRO_Setup.exe</strong> en tu PC con Windows 10/11 (64-bit).',
        '2. Abre <strong>Slyce PRO</strong> y entra al icono de <strong>Cuenta</strong> en la barra izquierda.',
        '3. Haz clic en <strong>Iniciar Prueba 7 Días</strong> para habilitar PPF Exterior, Interior y Polarizado al instante.',
      ]
    : [
        '1. Run <strong>Slyce_PRO_Setup.exe</strong> on your Windows 10/11 (64-bit) PC.',
        '2. Launch <strong>Slyce PRO</strong> and open the <strong>Account</strong> panel on the left sidebar.',
        '3. Click <strong>Start 7-Day Trial</strong> to unlock Exterior PPF, Interior PPF, and Window Tint immediately.',
      ];
  const expiryLine = isEs
    ? `Este enlace privado expira el <strong>${escapeHtml(expiresText)}</strong>.`
    : `This private link expires on <strong>${escapeHtml(expiresText)}</strong>.`;
  const footerLine = isEs
    ? `¿Necesitas ayuda configurando tu plotter? Escríbenos a <a href="mailto:${SUPPORT_EMAIL}" style="color:#38BDF8;text-decoration:none;">${SUPPORT_EMAIL}</a>.`
    : `Need help connecting your plotter? Contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#38BDF8;text-decoration:none;">${SUPPORT_EMAIL}</a>.`;

  return {
    subject: title,
    html: `<!doctype html>
<html lang="${isEs ? 'es' : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:28px 14px;background:#040507;color:#f3f5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#0b0d13;border:1px solid rgba(255,255,255,0.1);border-radius:18px;overflow:hidden;">
    <tr>
      <td style="padding:26px 28px 18px;border-bottom:1px solid rgba(255,255,255,0.08);background:radial-gradient(circle at top right,rgba(56,189,248,0.16),transparent 60%);">
        <img src="${escapeHtml(logoUrl)}" alt="${BRAND_NAME}" height="34" style="display:block;height:34px;width:auto;">
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#38BDF8;font-weight:700;margin-bottom:10px;">${isEs ? 'PRUEBA OFICIAL 7 DÍAS' : 'OFFICIAL 7-DAY FREE TRIAL'}</div>
        <h1 style="margin:0 0 14px;font-size:21px;line-height:1.25;color:#ffffff;">${escapeHtml(title)}</h1>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">${greeting}</p>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#cbd5e1;">${intro}</p>
        <p style="margin:0 0 24px;">
          <a href="${escapeHtml(downloadUrl)}" style="display:inline-block;padding:13px 24px;background:#38BDF8;color:#051018;font-weight:700;font-size:14px;text-decoration:none;border-radius:999px;">${escapeHtml(cta)}</a>
        </p>
        <div style="padding:16px 18px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:12px;margin-bottom:18px;">
          <div style="font-size:12px;font-weight:700;color:#ffffff;margin-bottom:8px;">${escapeHtml(stepsTitle)}</div>
          ${steps.map((s) => `<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#b8c0d4;">${s}</p>`).join('')}
        </div>
        <p style="margin:0 0 10px;font-size:12px;color:#8f96ad;">${expiryLine}</p>
        <p style="margin:0;font-size:12px;color:#8f96ad;">${footerLine}</p>
      </td>
    </tr>
  </table>
</body>
</html>`,
  };
}

async function sendResendEmail({ to, subject, html }) {
  if (!RESEND_API_KEY) {
    return { sent: false, reason: 'RESEND_API_KEY not configured' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [to],
        subject,
        html,
      }),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { sent: false, reason: `Resend HTTP ${resp.status}: ${text.slice(0, 180)}` };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err?.message || 'Resend error' };
  } finally {
    clearTimeout(timer);
  }
}

async function notifyCloudTrialLead(leadPayload) {
  if (!CLOUD_API_ORIGIN) return { forwarded: false };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (WEB_LEAD_SECRET) headers['x-web-lead-secret'] = WEB_LEAD_SECRET;
    const resp = await fetch(`${CLOUD_API_ORIGIN}/api/v1/leads/trial-request`, {
      method: 'POST',
      headers,
      body: JSON.stringify(leadPayload),
      signal: ctrl.signal,
    });
    return { forwarded: resp.ok, status: resp.status };
  } catch {
    return { forwarded: false };
  } finally {
    clearTimeout(timer);
  }
}

function renderDownloadPage({ valid, reason, payload, token, lang, req }) {
  const isEs = lang === 'es';
  const installer = findLocalInstallerExe();
  const sizeLabel = installer ? formatBytes(installer.sizeBytes) : 'Windows x64';
  const fileName = installer?.fileName || 'Slyce_PRO_Setup_v1.0.0.exe';
  const origin = getPublicOrigin(req);
  const directDownloadHref = token
    ? `/api/installer-pack?token=${encodeURIComponent(token)}`
    : '/api/installer-pack';
  const altLang = isEs ? 'en' : 'es';
  const switchHref = token
    ? `/descarga?token=${encodeURIComponent(token)}&lang=${altLang}`
    : `/descarga?lang=${altLang}`;
  const expiresText = payload?.exp ? formatExpirationText(payload.exp, lang) : '';
  const shopLabel = payload?.workshopName ? escapeHtml(payload.workshopName) : (isEs ? 'Taller Autorizado' : 'Authorized Workshop');

  const pageTitle = valid
    ? (isEs ? 'Descargar Slyce PRO para Windows' : 'Download Slyce PRO for Windows')
    : (isEs ? 'Enlace de Descarga Expirado o Inválido' : 'Download Link Expired or Invalid');

  const css = `
    :root { --bg:#040507; --card:#0b0d13; --border:rgba(255,255,255,0.1); --text:#f3f5fa; --muted:#9aa3b8; --accent:#38BDF8; --accent-ink:#051018; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; background:radial-gradient(circle at 50% -15%, rgba(56,189,248,0.16), transparent 48%), var(--bg); color:var(--text); font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; display:flex; align-items:center; justify-content:center; padding:24px 16px; }
    .card { width:100%; max-width:580px; background:var(--card); border:1px solid var(--border); border-radius:22px; padding:32px; box-shadow:0 24px 60px rgba(0,0,0,0.6); }
    .top { display:flex; align-items:center; justify-content:space-between; gap:16px; padding-bottom:20px; border-bottom:1px solid var(--border); margin-bottom:24px; }
    .logo { height:32px; width:auto; display:block; }
    .lang-pill { display:inline-flex; align-items:center; gap:6px; padding:6px 12px; border-radius:999px; border:1px solid var(--border); color:var(--muted); text-decoration:none; font-size:12px; font-weight:600; transition:all .2s; }
    .lang-pill:hover { border-color:var(--accent); color:#fff; }
    .eyebrow { font-size:11px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:var(--accent); margin-bottom:10px; }
    h1 { margin:0 0 12px; font-size:26px; line-height:1.18; letter-spacing:-0.02em; }
    p { margin:0 0 16px; font-size:14px; line-height:1.65; color:var(--muted); }
    .meta { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:20px 0 24px; }
    .meta-box { background:rgba(255,255,255,0.03); border:1px solid var(--border); border-radius:12px; padding:12px 14px; }
    .meta-k { font-size:11px; text-transform:uppercase; letter-spacing:0.08em; color:var(--muted); margin-bottom:4px; }
    .meta-v { font-size:13px; font-weight:600; color:#fff; word-break:break-all; }
    .btn { display:inline-flex; align-items:center; justify-content:center; gap:10px; width:100%; padding:15px 24px; border-radius:999px; background:var(--accent); color:var(--accent-ink); font-weight:700; font-size:15px; text-decoration:none; transition:transform .2s, background .2s; }
    .btn:hover { background:#5ccbfa; transform:translateY(-1px); }
    .steps { margin-top:24px; padding:16px 18px; border-radius:14px; background:rgba(56,189,248,0.06); border:1px solid rgba(56,189,248,0.2); }
    .steps h2 { margin:0 0 10px; font-size:13px; text-transform:uppercase; letter-spacing:0.08em; color:#fff; }
    .steps ol { margin:0; padding-left:18px; color:#d2daf0; font-size:13px; line-height:1.65; }
    .back { display:inline-block; margin-top:20px; font-size:13px; color:var(--accent); text-decoration:none; }
    .warn { color:#f87171; }
  `;

  if (!valid) {
    return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(pageTitle)} — ${BRAND_NAME}</title>
  <link rel="icon" type="image/x-icon" href="/assets/slyce-badge.ico">
  <style>${css}</style>
</head>
<body>
  <main class="card">
    <div class="top">
      <a href="/"><img class="logo" src="/assets/slyce-logo-hd.png" alt="${BRAND_NAME}"></a>
      <a class="lang-pill" href="${escapeHtml(switchHref)}">${isEs ? 'Switch to EN' : 'Cambiar a ES'}</a>
    </div>
    <div class="eyebrow warn">${escapeHtml(reason === 'expired' ? (isEs ? 'Enlace Expirado' : 'Link Expired') : (isEs ? 'Token Inválido' : 'Invalid Token'))}</div>
    <h1>${escapeHtml(pageTitle)}</h1>
    <p>${isEs
      ? 'Este enlace de descarga caducó o no es válido. Solicita una nueva descarga gratuita de 7 días desde nuestra página principal.'
      : 'This private installer link has expired or is no longer valid. Request a fresh 7-day trial link from the home page.'}</p>
    <a class="btn" href="${escapeHtml(origin)}/#planes">${isEs ? 'Solicitar Nuevo Enlace' : 'Request New Installer Link'}</a>
  </main>
</body>
</html>`;
  }

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(pageTitle)} — ${BRAND_NAME}</title>
  <link rel="icon" type="image/x-icon" href="/assets/slyce-badge.ico">
  <style>${css}</style>
</head>
<body>
  <main class="card">
    <div class="top">
      <a href="/"><img class="logo" src="/assets/slyce-logo-hd.png" alt="${BRAND_NAME}"></a>
      <a class="lang-pill" href="${escapeHtml(switchHref)}">${isEs ? 'English' : 'Español'}</a>
    </div>
    <div class="eyebrow">${isEs ? 'Instalador Oficial Windows x64' : 'Official Windows x64 Installer'}</div>
    <h1>${escapeHtml(pageTitle)}</h1>
    <p>${isEs
      ? `Listo para <strong>${shopLabel}</strong>. Descarga el instalador de Windows e inicia tu prueba oficial gratuita de 7 días directamente dentro de la app.`
      : `Prepared for <strong>${shopLabel}</strong>. Download the Windows installer and activate your official 7-day free trial right inside the software.`}</p>
    <div class="meta">
      <div class="meta-box">
        <div class="meta-k">${isEs ? 'Archivo' : 'Installer File'}</div>
        <div class="meta-v">${escapeHtml(fileName)}</div>
      </div>
      <div class="meta-box">
        <div class="meta-k">${isEs ? 'Tamaño / Plataforma' : 'Size / Platform'}</div>
        <div class="meta-v">${escapeHtml(sizeLabel)} · Win 10/11</div>
      </div>
      ${expiresText ? `<div class="meta-box" style="grid-column:span 2;">
        <div class="meta-k">${isEs ? 'Vigencia del enlace' : 'Link expires'}</div>
        <div class="meta-v">${escapeHtml(expiresText)}</div>
      </div>` : ''}
    </div>
    <a class="btn" href="${escapeHtml(directDownloadHref)}">
      ${isEs ? 'Descargar Instalador (.exe)' : 'Download Windows Installer (.exe)'}
    </a>
    <div class="steps">
      <h2>${isEs ? 'Siguientes pasos' : 'Quick start'}</h2>
      <ol>
        <li>${isEs ? 'Ejecuta el instalador en tu PC del taller (Windows 10/11 64-bit).' : 'Run the installer on your shop Windows 10/11 (64-bit) PC.'}</li>
        <li>${isEs ? 'Abre Slyce PRO, entra a Cuenta y selecciona Prueba Oficial 7 Días (o pega tu clave SLY-...).' : 'Open Slyce PRO, click Account and start your 7-Day Free Trial (or paste your SLY-... license key).'}</li>
        <li>${isEs ? 'Conecta tu plotter por USB COM, Wi-Fi/LAN o cola Windows y calibra X/Y en 100 mm.' : 'Connect your plotter via USB COM, Wi-Fi/LAN, or Windows spooler and verify your 100 mm XY calibration.'}</li>
      </ol>
    </div>
    <a class="back" href="/">← ${isEs ? 'Volver al sitio web' : 'Back to Slyce PRO home'}</a>
  </main>
</body>
</html>`;
}

function renderLegalStandalonePage(kind, lang = 'en') {
  const isEs = lang === 'es';
  const isPrivacy = kind === 'privacy';
  const title = isPrivacy
    ? (isEs ? 'Política de Privacidad — Slyce PRO' : 'Privacy Policy — Slyce PRO')
    : (isEs ? 'Términos y Condiciones — Slyce PRO' : 'Terms & Conditions — Slyce PRO');
  const otherLangHref = isPrivacy
    ? `/privacy?lang=${isEs ? 'en' : 'es'}`
    : `/terms?lang=${isEs ? 'en' : 'es'}`;

  const sections = isPrivacy
    ? (isEs
        ? [
            ['1. Recopilación Mínima de Datos', 'Solo recopilamos información operativa del taller (nombre comercial, encargado, correo, teléfono, ciudad, Machine ID y telemetría básica de seguridad).'],
            ['2. Uso Exclusivo del Servicio', 'Usamos los datos para enviar enlaces de descarga, habilitar pruebas de 7 días, gestionar claves SLY-... y actualizar moldes vía OTA.'],
            ['3. Protección y Contacto', 'Comunicaciones cifradas con TLS/HTTPS y almacenamiento seguro AES-256-GCM. Escribe a support@slycepro.com para actualizar o eliminar tu cuenta.'],
          ]
        : [
            ['1. Strict Data Minimization', 'We collect only operational workshop fields: shop name, manager name, email, phone/WhatsApp, city, Windows Machine ID, and security/cut telemetry.'],
            ['2. Purpose of Processing', 'Workshop data is used exclusively to dispatch trial links, validate single-use 7-day trials and paid SLY-... licenses, and deliver OTA vault updates.'],
            ['3. Encryption & Contact Rights', 'All traffic uses TLS/HTTPS and AES-256-GCM vault security. We never sell workshop lists. Email support@slycepro.com to update or delete records.'],
          ])
    : (isEs
        ? [
            ['1. Licencia Comercial B2B', 'Slyce LLC otorga una licencia temporal, no exclusiva e intransferible para operar Slyce PRO en una estación Windows autorizada por clave.'],
            ['2. Planes y Prueba de 7 Días', 'Acceso Completo All-Access (PPF Exterior, PPF Interior y Polarizado): $80 USD / 1 Mes, $400 USD / 6 Meses (1 Mes Gratis) o $800 USD / 12 Meses (2 Meses Gratis). La prueba de 7 días aplica una vez por equipo/correo.'],
            ['3. Propiedad Intelectual y Descargo Técnico', 'Patrones, bytecode y bóveda AES-256-GCM están protegidos por derechos de autor y DMCA. El taller es responsable de calibrar plotter y cuchilla antes de cortar film real.'],
          ]
        : [
            ['1. B2B Commercial Software License', 'Slyce LLC grants a limited, revocable, non-transferable license to run Slyce PRO on one authorized Windows workstation per active key (SLY-...).'],
            ['2. Subscriptions & 7-Day Free Trial', 'Slyce PRO All-Access covers Exterior PPF, Interior PPF, and Window Tint: $80 USD / 1 Month, $400 USD / 6 Months (1 Month Free), or $800 USD / 12 Months (2 Months Free). One 7-day free trial per workstation, email, and phone.'],
            ['3. Intellectual Property & Installer Disclaimer', 'All vector geometry and AES-256-GCM vault assets are protected under US copyright & DMCA law. Installers must verify plotter calibration (100 mm XY scale), blade depth, and film alignment before production cuts.'],
          ]);

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" type="image/x-icon" href="/assets/slyce-badge.ico">
  <style>
    body{margin:0;background:#040507;color:#f3f5fa;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.65;padding:36px 20px}
    .wrap{max-width:780px;margin:0 auto;background:#0b0d13;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:32px}
    .hdr{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:18px;margin-bottom:24px}
    img{height:30px}
    .links a{color:#38BDF8;text-decoration:none;font-size:13px;font-weight:600;margin-left:14px}
    h1{margin:0 0 8px;font-size:26px}
    .sub{color:#8f96ad;font-size:13px;margin-bottom:24px}
    section{margin-bottom:20px}
    h2{color:#38BDF8;font-size:15px;margin:0 0 6px}
    p{margin:0;color:#cbd5e1;font-size:14px}
  </style>
</head>
<body>
  <article class="wrap">
    <div class="hdr">
      <a href="/"><img src="/assets/slyce-logo-hd.png" alt="${BRAND_NAME}"></a>
      <div class="links">
        <a href="${isPrivacy ? `/terms?lang=${lang}` : `/privacy?lang=${lang}`}">${isPrivacy ? (isEs ? 'Términos' : 'Terms') : (isEs ? 'Privacidad' : 'Privacy')}</a>
        <a href="${escapeHtml(otherLangHref)}">${isEs ? 'EN' : 'ES'}</a>
        <a href="/">← ${isEs ? 'Inicio' : 'Home'}</a>
      </div>
    </div>
    <h1>${escapeHtml(title)}</h1>
    <div class="sub">${isEs ? 'Versión 2026.1-SLYCE · Actualizado 2026-12-01' : 'Version 2026.1-SLYCE · Updated 2026-12-01'} · ${SUPPORT_EMAIL}</div>
    ${sections.map(([h, p]) => `<section><h2>${escapeHtml(h)}</h2><p>${escapeHtml(p)}</p></section>`).join('')}
  </article>
</body>
</html>`;
}

async function fetchGithubReleaseAsset(assetName) {
  if (!GITHUB_PACK_REPO) return null;
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'slyce-web-installer-proxy',
  };
  if (GITHUB_RELEASE_TOKEN) headers.Authorization = `Bearer ${GITHUB_RELEASE_TOKEN}`;
  const relResp = await fetch(`https://api.github.com/repos/${GITHUB_PACK_REPO}/releases/latest`, { headers });
  if (!relResp.ok) return null;
  const rel = await relResp.json().catch(() => null);
  const assets = Array.isArray(rel?.assets) ? rel.assets : [];
  const hit = assets.find((a) => !assetName || a.name === assetName)
    || assets.find((a) => /\.exe$/i.test(a.name));
  if (!hit?.url) return null;
  const binResp = await fetch(hit.url, {
    headers: { ...headers, Accept: 'application/octet-stream' },
  });
  if (!binResp.ok) return null;
  return {
    name: hit.name,
    buffer: Buffer.from(await binResp.arrayBuffer()),
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname || '/');

    if (req.method === 'GET' && pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        service: 'slyce-web',
        version: '1.0.0',
        cloudOrigin: CLOUD_API_ORIGIN,
        installerReady: Boolean(findLocalInstallerExe()),
        time: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && (pathname === '/terms' || pathname === '/terminos')) {
      const fallbackLang = pathname === '/terminos' ? 'es' : 'en';
      const lang = reqUrl.searchParams.has('lang') ? normalizeLang(reqUrl.searchParams.get('lang'), fallbackLang) : fallbackLang;
      return sendHtml(res, 200, renderLegalStandalonePage('terms', lang));
    }

    if (req.method === 'GET' && (pathname === '/privacy' || pathname === '/privacidad')) {
      const fallbackLang = pathname === '/privacidad' ? 'es' : 'en';
      const lang = reqUrl.searchParams.has('lang') ? normalizeLang(reqUrl.searchParams.get('lang'), fallbackLang) : fallbackLang;
      return sendHtml(res, 200, renderLegalStandalonePage('privacy', lang));
    }

    if (req.method === 'GET' && pathname === '/descarga') {
      const token = String(reqUrl.searchParams.get('token') || '').trim();
      const check = token ? verifyDownloadToken(token) : { valid: true, payload: { lang: 'en' }, publicFallback: true };
      const lang = normalizeLang(reqUrl.searchParams.get('lang') || check.payload?.lang || 'en');
      const html = renderDownloadPage({
        valid: check.valid,
        reason: check.reason,
        payload: check.payload,
        token: check.valid && !check.publicFallback ? token : '',
        lang,
        req,
      });
      return sendHtml(res, check.valid ? 200 : 410, html);
    }

    if (req.method === 'GET' && pathname === '/api/installer-pack') {
      const token = String(reqUrl.searchParams.get('token') || '').trim();
      if (token) {
        const check = verifyDownloadToken(token);
        if (!check.valid) {
          return sendJson(res, 410, { ok: false, error: 'Download token expired or invalid.' });
        }
      }
      const localExe = findLocalInstallerExe();
      if (localExe) {
        res.writeHead(200, {
          'Content-Type': MIME_TYPES['.exe'],
          'Content-Length': String(localExe.sizeBytes),
          'Content-Disposition': `attachment; filename="${localExe.fileName}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        return fs.createReadStream(localExe.fullPath).pipe(res);
      }
      const remoteExe = await fetchGithubReleaseAsset().catch(() => null);
      if (remoteExe) {
        res.writeHead(200, {
          'Content-Type': MIME_TYPES['.exe'],
          'Content-Length': String(remoteExe.buffer.length),
          'Content-Disposition': `attachment; filename="${remoteExe.name}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.end(remoteExe.buffer);
      }
      return sendJson(res, 404, { ok: false, error: 'Installer binary not found.' });
    }

    if (req.method === 'POST' && pathname === '/api/internal/license-download-link') {
      if (!isAuthorizedInternal(req)) {
        return sendJson(res, 401, { ok: false, error: 'Unauthorized internal secret.' });
      }
      const body = await parseJsonBody(req);
      const ttlMinutesRaw = Number(body.ttlMinutes || 0);
      const ttlHoursRaw = Number(body.ttlHours || 48);
      const ttlMs = ttlMinutesRaw > 0
        ? Math.min(720 * 3600000, Math.max(60000, ttlMinutesRaw * 60000))
        : Math.min(720 * 3600000, Math.max(300000, ttlHoursRaw * 3600000));
      const exp = Date.now() + ttlMs;
      const lang = normalizeLang(body.lang, 'en');
      const token = signTokenPayload({
        kind: 'admin_link',
        email: String(body.email || '').trim(),
        workshopName: String(body.note || body.workshopName || 'Slyce PRO Client').trim(),
        lang,
        exp,
      });
      const origin = getPublicOrigin(req);
      const downloadUrl = `${origin}/descarga?token=${encodeURIComponent(token)}`;
      return sendJson(res, 200, {
        ok: true,
        downloadUrl,
        token,
        expiresAt: new Date(exp).toISOString(),
      });
    }

    if (req.method === 'POST' && pathname === '/api/solicitar-software') {
      if (!checkRateLimit(req, 'trial_request', 15, 10 * 60 * 1000)) {
        return sendJson(res, 429, { ok: false, error: 'Too many requests. Please try again in a few minutes.' });
      }
      const body = await parseJsonBody(req);
      const lang = normalizeLang(body.lang, 'en');
      const workshopName = String(body.workshopName || '').trim().slice(0, 140);
      const managerName = String(body.managerName || '').trim().slice(0, 140);
      const phone = String(body.phone || '').trim().slice(0, 60);
      const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
      const address = String(body.address || '').trim().slice(0, 200);
      const city = String(body.city || '').trim().slice(0, 120);
      const termsAccepted = Boolean(body.termsAccepted && (body.termsAccepted === true || body.termsAccepted.accepted === true));

      if (!workshopName || !managerName || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, {
          ok: false,
          error: lang === 'es'
            ? 'Completa Nombre del Taller, Responsable, Teléfono y Correo válido.'
            : 'Please complete Shop Name, Manager, Phone, and a valid Email.',
        });
      }
      if (!termsAccepted) {
        return sendJson(res, 400, {
          ok: false,
          error: lang === 'es'
            ? 'Debes aceptar los Términos y la Política de Privacidad.'
            : 'Please accept the Terms & Conditions and Privacy Policy.',
        });
      }

      const id = `lead_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
      const expMs = Date.now() + 72 * 3600 * 1000;
      const downloadExpiresAt = new Date(expMs).toISOString();
      const token = signTokenPayload({ id, email, workshopName, lang, exp: expMs });
      const origin = getPublicOrigin(req);
      const downloadUrl = `${origin}/descarga?token=${encodeURIComponent(token)}&lang=${lang}`;

      const emailPayload = buildTrialEmailHtml({
        workshopName,
        managerName,
        downloadUrl,
        expiresText: formatExpirationText(expMs, lang),
        origin,
        lang,
      });
      const emailRes = await sendResendEmail({
        to: email,
        subject: emailPayload.subject,
        html: emailPayload.html,
      });

      const record = {
        id,
        workshopName,
        managerName,
        phone,
        email,
        address,
        city,
        lang,
        sourceOrigin: origin,
        emailDispatched: Boolean(emailRes.sent),
        downloadExpiresAt,
        createdAt: new Date().toISOString(),
      };
      const leads = readLeads();
      saveLeads([record, ...leads].slice(0, 1000));
      notifyCloudTrialLead(record).catch(() => {});

      return sendJson(res, 200, {
        ok: true,
        id,
        emailDispatched: Boolean(emailRes.sent),
        downloadUrl,
        expiresAt: downloadExpiresAt,
        message: lang === 'es'
          ? 'Tu solicitud fue registrada. Descarga Slyce PRO y activa la prueba gratuita de 7 días dentro del software.'
          : 'Your request is registered. Download Slyce PRO and activate your 7-day free trial right inside the app.',
      });
    }

    if (req.method === 'POST' && pathname === '/api/subscribe-intent') {
      if (!checkRateLimit(req, 'subscribe_intent', 20, 10 * 60 * 1000)) {
        return sendJson(res, 429, { ok: false, error: 'Too many requests.' });
      }
      const body = await parseJsonBody(req);
      const lang = normalizeLang(body.lang, 'en');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const resp = await fetch(`${CLOUD_API_ORIGIN}/api/v1/checkout/register-intent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return sendJson(res, resp.status, {
            ok: false,
            error: data.error || (lang === 'es' ? 'No se pudo registrar la solicitud de suscripción.' : 'Could not register subscription request.'),
          });
        }
        return sendJson(res, 200, {
          ok: true,
          ...data,
          cloudPanelUrl: CLOUD_PANEL_URL,
          supportEmail: SUPPORT_EMAIL,
        });
      } catch {
        return sendJson(res, 502, {
          ok: false,
          error: lang === 'es'
            ? `No fue posible contactar Slyce Cloud. Escríbenos a ${SUPPORT_EMAIL}.`
            : `Unable to reach Slyce Cloud right now. Contact ${SUPPORT_EMAIL}.`,
        });
      } finally {
        clearTimeout(timer);
      }
    }

    // Serve static files cleanly from PUBLIC_DIR
    if (req.method === 'GET' || req.method === 'HEAD') {
      const cleanRel = pathname === '/' ? '/index.html' : pathname;
      const resolved = path.resolve(PUBLIC_DIR, `.${cleanRel}`);
      if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        const ext = path.extname(resolved).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        const isAsset = ext !== '.html';
        res.writeHead(200, {
          'Content-Type': mime,
          'Cache-Control': isAsset ? 'public, max-age=3600' : 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(resolved).pipe(res);
      }
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[slyce-web] Request error:', err);
    return sendJson(res, 500, { ok: false, error: 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[Slyce PRO Web] Listening on http://${HOST}:${PORT}`);
  console.log(`[Slyce PRO Web] Cloud Origin: ${CLOUD_API_ORIGIN}`);
});
