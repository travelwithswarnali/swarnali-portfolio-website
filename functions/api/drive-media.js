import { builtInMedia } from '../_drive-baseline.js';

const sourceFolders = {
  image: '1euCEUppiH-JVY6VpM6s6UIpH5Rww8BE2',
  video: '19fPO5H7nN88J_o1cNB6KCnwkaX2utnTe'
};

const imageCategories = [
  [/^underwater\b/, 'underwater'], [/^drone\b|^aerial\b/, 'aerial'],
  [/^street\b/, 'street'], [/^politics\b/, 'politics'], [/^celebrity\b/, 'celebrity'], [/^birds?\b/, 'birds'],
  [/^(?:portraits?|potrait)\b/, 'portrait_collection'], [/^(?:weddings?|shadi)\b/, 'wedding_collection'],
  [/^theyyam\b/, 'theyyam'], [/^wari\b/, 'wari'], [/^losar\b/, 'losar'],
  [/^(?:kulasai|kualsai)\b/, 'kulasai'], [/^thrissur\b/, 'thrissur'],
  [/^ganesh\b/, 'ganesh'], [/^durga puja\b/, 'durga'], [/^dahi handi\b/, 'dahi_handi'],
  [/^widow holi\b/, 'widow_holi'], [/^mas+a?n holi\b/, 'masan_holi'],
  [/^hornbill\b/, 'hornbill'], [/^bhootakola\b/, 'bhootakola'], [/^faguli\b/, 'faguli'],
  [/^dhuno\b/, 'dhuno_purano'], [/^(?:last )?headhunter\b/, 'headhunter']
];

const videoCategories = [
  [/^underwater\b/, 'underwater-films'], [/^corporate\b/, 'corporate'],
  [/^commercial\b|^commericial\b|^campaign\b/, 'commercial'],
  [/^(?:live|concert|ipl|performance)\b/, 'live-performances'],
  [/^(?:travel|documentary|protest|festival|hornbill)\b/, 'documentary-travel'],
  [/^(?:wedding|shadi)\b/, 'wedding-films']
];

async function accessToken(credentials) {
  const payload = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: credentials.client_id,
    client_secret: credentials.client_secret,
    refresh_token: credentials.refresh_token
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: payload,
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error('Drive authorization failed');
  const result = await response.json();
  if (!result.access_token) throw new Error('Missing Drive access token');
  return result.access_token;
}

async function listFolder(token, kind) {
  const files = [];
  let pageToken;
  do {
    const params = new URLSearchParams({
      q: "'" + sourceFolders[kind] + "' in parents and trashed = false and mimeType contains '" + kind + "/'",
      fields: 'nextPageToken,incompleteSearch,files(id,name,mimeType,permissions(type,role))',
      orderBy: 'createdTime desc,name',
      pageSize: '100'
    });
    if (pageToken) params.set('pageToken', pageToken);
    const response = await fetch('https://www.googleapis.com/drive/v3/files?' + params, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Drive listing failed');
    const page = await response.json();
    if (page.incompleteSearch) throw new Error('Incomplete Drive listing');
    files.push(...(page.files || []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

export function categorizeFiles(files, kind) {
  const rules = kind === 'image' ? imageCategories : videoCategories;
  const seen = new Set(builtInMedia);
  const media = [];
  for (const file of files) {
    if (!/^[\w-]+$/.test(file.id) || seen.has(file.id) || !file.mimeType?.startsWith(kind + '/') ||
        !file.permissions?.some(permission => permission.type === 'anyone' && permission.role === 'reader')) continue;
    const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const category = rules.find(([pattern]) => pattern.test(name.toLowerCase()))?.[1];
    if (!category) continue;
    seen.add(file.id);
    media.push({ id: file.id, name, category });
  }
  return media;
}

const snapshotKey = 'catalogue-v1';
const refreshSeconds = 300;

export async function onRequestGet({ env, request, waitUntil }) {
  const cacheKey = new Request(new URL('/api/drive-media', request.url));
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const store = env.DRIVE_MEDIA_SNAPSHOT;
  const snapshot = await store?.get(snapshotKey, 'json').catch(() => null);
  const age = snapshot ? Math.floor((Date.now() - snapshot.savedAt) / 1000) : refreshSeconds;
  const remaining = refreshSeconds - age;
  if (snapshot && remaining > 0) {
    const response = Response.json(snapshot.catalogue, {
      headers: { 'Cache-Control': 'public, max-age=' + remaining, 'X-Drive-Catalogue': 'snapshot' }
    });
    waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }

  try {
    if (!env.DRIVE_READER_CREDENTIALS) throw new Error('Missing Drive credentials');
    const token = await accessToken(JSON.parse(env.DRIVE_READER_CREDENTIALS));
    const [images, videos] = await Promise.all([listFolder(token, 'image'), listFolder(token, 'video')]);
    const catalogue = { images: categorizeFiles(images, 'image'), videos: categorizeFiles(videos, 'video') };
    if (store) {
      waitUntil(store.put(snapshotKey, JSON.stringify({ savedAt: Date.now(), catalogue })).catch(() => {
        console.warn('Unable to persist Drive catalogue');
      }));
    }
    const response = Response.json(catalogue, {
      headers: { 'Cache-Control': 'public, max-age=' + refreshSeconds, 'X-Drive-Catalogue': 'live' }
    });
    waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch {
    if (!snapshot) return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const response = Response.json(snapshot.catalogue, {
      headers: { 'Cache-Control': 'public, max-age=60', 'X-Drive-Catalogue': 'stale' }
    });
    waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }
}
