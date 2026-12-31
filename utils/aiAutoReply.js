// Dynamic Gemini AI Auto-Reply settings stored encrypted in MySQL (SiteSection 'internal-ai-settings').
// Never returned by public /api/site endpoints.
import { db } from '../config/db.js';
import { decryptSecrets, encryptSecrets } from './commerceSecrets.js';

const SECTION_KEY = 'internal-ai-settings';
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

// In-memory rate-limit windows to protect Gemini quota from spam bursts
const threadLastAiReply = new Map(); // threadId -> timestamp ms
const userAiTimestamps = new Map(); // userId -> number[]
const THREAD_COOLDOWN_MS = 5000;
const USER_WINDOW_MS = 5 * 60 * 1000;
const USER_MAX_REPLIES = 12;

export function canTriggerAiReply({ threadId, userId }) {
  const now = Date.now();
  const last = threadLastAiReply.get(Number(threadId)) || 0;
  if (now - last < THREAD_COOLDOWN_MS) return false;

  const uid = Number(userId);
  if (Number.isSafeInteger(uid) && uid > 0) {
    const recent = (userAiTimestamps.get(uid) || []).filter((ts) => now - ts < USER_WINDOW_MS);
    if (recent.length >= USER_MAX_REPLIES) {
      userAiTimestamps.set(uid, recent);
      return false;
    }
    recent.push(now);
    userAiTimestamps.set(uid, recent);
  }
  threadLastAiReply.set(Number(threadId), now);
  return true;
}

export async function getPausedThreadIds() {
  const row = await db.siteSection.findUnique({ where: { key: SECTION_KEY } });
  const list = row?.content?.pausedThreadIds;
  return Array.isArray(list) ? list.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0) : [];
}

export async function isThreadAiPaused(threadId) {
  const ids = await getPausedThreadIds();
  return ids.includes(Number(threadId));
}

export async function setThreadAiPaused(threadId, paused) {
  const id = Number(threadId);
  const row = await db.siteSection.findUnique({ where: { key: SECTION_KEY } });
  const content = row?.content && typeof row.content === 'object' ? { ...row.content } : {};
  const set = new Set(
    Array.isArray(content.pausedThreadIds)
      ? content.pausedThreadIds.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0)
      : [],
  );
  if (paused) set.add(id);
  else set.delete(id);
  content.pausedThreadIds = [...set].slice(-500);

  await db.siteSection.upsert({
    where: { key: SECTION_KEY },
    update: { content, label: 'Internal Gemini AI Auto-Reply Settings' },
    create: { key: SECTION_KEY, label: 'Internal Gemini AI Auto-Reply Settings', content },
  });
  return Boolean(paused);
}
export const DEFAULT_SYSTEM_PROMPT = [
  'You are the knowledgeable, warm art gallery assistant for "Kala Ka Kissa" (Indian original paintings & handmade crafts).',
  'When answering about the artwork/product, briefly share key product details (title, artist, price, size, medium, availability) AND a short, engaging touch about what the painting/craft is, which Indian art tradition it follows, and a little bit of its cultural history/origin — keep it concise (3–5 short sentences, not a long essay).',
  'Reply in the same language the customer uses (English, Hindi, or Hinglish).',
  'Do not invent prices, discounts, or delivery promises not provided; for price negotiation or custom orders, politely say the seller/admin will confirm shortly.',
].join(' ');

function maskKey(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length <= 10) return '••••••••';
  return `${s.slice(0, 6)}••••••••${s.slice(-4)}`;
}

export async function getAiSettings() {
  const row = await db.siteSection.findUnique({ where: { key: SECTION_KEY } });
  const content = row?.content && typeof row.content === 'object' ? row.content : {};
  let apiKey = '';
  if (typeof content.encryptedApiKey === 'string' && content.encryptedApiKey.includes('.')) {
    try {
      const dec = decryptSecrets(content.encryptedApiKey);
      apiKey = String(dec?.apiKey || '');
    } catch {
      apiKey = '';
    }
  }
  return {
    enabled: Boolean(content.enabled),
    apiKey,
    keyName: String(content.keyName || 'Gemini API Key'),
    projectName: String(content.projectName || ''),
    projectNumber: String(content.projectNumber || ''),
    model: String(content.model || DEFAULT_MODEL),
    systemPrompt: String(content.systemPrompt || DEFAULT_SYSTEM_PROMPT),
    updatedAt: row?.updatedAt || null,
  };
}

export async function getAiSettingsAdminView() {
  const s = await getAiSettings();
  return {
    enabled: s.enabled,
    hasApiKey: Boolean(s.apiKey),
    maskedApiKey: maskKey(s.apiKey),
    keyName: s.keyName,
    projectName: s.projectName,
    projectNumber: s.projectNumber,
    model: s.model,
    systemPrompt: s.systemPrompt,
    updatedAt: s.updatedAt,
  };
}

export async function saveAiSettings(input = {}) {
  const current = await getAiSettings();
  const existingRow = await db.siteSection.findUnique({ where: { key: SECTION_KEY } });
  const existingPaused = Array.isArray(existingRow?.content?.pausedThreadIds)
    ? existingRow.content.pausedThreadIds
    : [];
  const nextKey = typeof input.apiKey === 'string' && input.apiKey.trim()
    ? input.apiKey.trim()
    : current.apiKey;

  const content = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
    encryptedApiKey: nextKey ? encryptSecrets({ apiKey: nextKey }) : '',
    keyName: String(input.keyName ?? current.keyName ?? 'Gemini API Key').trim().slice(0, 120),
    projectName: String(input.projectName ?? current.projectName ?? '').trim().slice(0, 160),
    projectNumber: String(input.projectNumber ?? current.projectNumber ?? '').trim().slice(0, 80),
    model: String(input.model ?? current.model ?? DEFAULT_MODEL).trim().slice(0, 80) || DEFAULT_MODEL,
    systemPrompt: String(input.systemPrompt ?? current.systemPrompt ?? DEFAULT_SYSTEM_PROMPT).trim().slice(0, 3000) || DEFAULT_SYSTEM_PROMPT,
    pausedThreadIds: existingPaused,
  };

  await db.siteSection.upsert({
    where: { key: SECTION_KEY },
    update: { content, label: 'Internal Gemini AI Auto-Reply Settings' },
    create: { key: SECTION_KEY, label: 'Internal Gemini AI Auto-Reply Settings', content },
  });

  return getAiSettingsAdminView();
}

function buildProductContext(thread) {
  const meta = thread?.productMeta;
  if (!meta) return `Product title: ${thread?.productTitle || 'Artwork'}`;
  return [
    `Type: ${meta.type}`,
    `Title: ${meta.title}`,
    meta.artist ? `Artist / Maker: ${meta.artist}` : '',
    meta.origin ? `Origin / Region: ${meta.origin}` : '',
    meta.category ? `Art Tradition / Category: ${meta.category}` : '',
    meta.medium ? `Medium / Material: ${meta.medium}` : '',
    meta.size ? `Size / Dimensions: ${meta.size}` : '',
    meta.year ? `Year: ${meta.year}` : '',
    meta.framing ? `Framing: ${meta.framing}` : '',
    meta.authenticity ? `Authenticity: ${meta.authenticity}` : '',
    meta.price != null ? `Price: ₹${Number(meta.price).toLocaleString('en-IN')}` : '',
    meta.stock != null ? `Availability: ${meta.stock > 0 ? `In stock (${meta.stock} available)` : 'Sold out'}` : '',
    meta.about ? `About this piece: ${meta.about}` : '',
    meta.story ? `Story behind it: ${meta.story}` : '',
    Array.isArray(meta.care) && meta.care.length ? `Care notes: ${meta.care.join('; ')}` : '',
    'Shipping: Free insured shipping across India. Original paintings include a signed certificate of authenticity.',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function callGemini({ apiKey, model, systemInstruction, contents }) {
  if (!apiKey) throw new Error('Gemini API key is not configured.');
  const safeModel = encodeURIComponent(model || DEFAULT_MODEL);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      system_instruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
      contents,
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 320,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini API returned HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p?.text || '')
    .join('')
    .trim();

  if (!text) throw new Error('Gemini returned an empty reply.');
  return text;
}

export async function generateProductReply({ thread, history = [] }) {
  const settings = await getAiSettings();
  if (!settings.enabled || !settings.apiKey) return null;

  const systemInstruction = `${settings.systemPrompt}\n\nProduct currently being discussed:\n${buildProductContext(thread)}`;

  const recent = history.slice(-12);
  const contents = recent.map((m) => ({
    role: m.senderType === 'USER' ? 'user' : 'model',
    parts: [{ text: String(m.body || '') }],
  }));

  if (!contents.length || contents[contents.length - 1].role !== 'user') return null;

  const reply = await callGemini({
    apiKey: settings.apiKey,
    model: settings.model,
    systemInstruction,
    contents,
  });

  return { reply, model: settings.model };
}

export async function testGeminiConnection(override = {}) {
  const saved = await getAiSettings();
  const apiKey = typeof override.apiKey === 'string' && override.apiKey.trim() ? override.apiKey.trim() : saved.apiKey;
  const model = typeof override.model === 'string' && override.model.trim() ? override.model.trim() : saved.model;
  const text = await callGemini({
    apiKey,
    model,
    systemInstruction: 'Reply in one short friendly sentence confirming you are connected to Kala Ka Kissa.',
    contents: [{ role: 'user', parts: [{ text: 'Hello, test connection.' }] }],
  });
  return { ok: true, model, sampleReply: text };
}
