const IndexNowLog = require('../src/models/IndexNowLog');

const BLOCKED_PREFIXES = ['/admin', '/dashboard', '/companion', '/call', '/signin', '/signup', '/login'];

function isPublicAllowedUrl(urlStr, host) {
  try {
    const u = new URL(urlStr);
    if (u.host !== host) return false;
    return !BLOCKED_PREFIXES.some((p) => u.pathname.startsWith(p));
  } catch {
    return false;
  }
}

async function submitUrlsToIndexNow(rawUrls = [], trigger = 'manual') {
  const enabled = process.env.INDEXNOW_ENABLED === 'true';
  const key = process.env.INDEXNOW_KEY || 'e49d38e4014045f7af3fbefa5709e4f2';
  const host = process.env.INDEXNOW_HOST || 'www.theneuravia.com';
  const siteUrl = process.env.INDEXNOW_SITE_URL || 'https://www.theneuravia.com';
  const apiUrl = process.env.INDEXNOW_API_URL || 'https://api.indexnow.org/indexnow';

  const normalized = Array.from(
    new Set(
      (Array.isArray(rawUrls) ? rawUrls : [rawUrls])
        .map((u) => (u.startsWith('http') ? u : `${siteUrl}${u.startsWith('/') ? u : `/${u}`}`))
        .filter((u) => isPublicAllowedUrl(u, host))
    )
  );

  if (!enabled || normalized.length === 0) {
    return { skipped: true, reason: !enabled ? 'INDEXNOW_ENABLED is false' : 'No valid public URLs' };
  }

  const payload = {
    host,
    key,
    keyLocation: `${siteUrl}/${key}.txt`,
    urlList: normalized,
  };

  let statusCode = 0;
  let status = 'failed';
  let responseMessage = '';

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      statusCode = res.status;
      responseMessage = await res.text().catch(() => '');
      if (statusCode === 200 || statusCode === 202) {
        status = 'success';
        break;
      }
      if (statusCode !== 429 && statusCode < 500) break;
    } catch (err) {
      responseMessage = err.message || 'Network error';
    }
  }

  try {
    await IndexNowLog.create({
      urls: normalized,
      trigger,
      status,
      statusCode,
      responseMessage: responseMessage.slice(0, 300),
    });
  } catch (e) {}

  return { status, statusCode, urls: normalized, responseMessage };
}

module.exports = { submitUrlsToIndexNow };
