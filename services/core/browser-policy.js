const net = require('net');

function parseWebUrl(value) {
  let url;
  try { url = new URL(String(value || '')); } catch (e) { return null; }
  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(host);
  if (loopback) return url.protocol === 'http:' ? { url, loopback: true } : null;
  if (net.isIP(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return null;
  return { url, loopback: false };
}

function isBrowserUrlAllowed(value) {
  return !!parseWebUrl(value);
}

function isBrowserResourceAllowed(value, { fromUrl = '', mainNavigation = false, expectedNavigationUrl = '' } = {}) {
  const raw = String(value || '');
  if (raw.startsWith('data:')) return true;
  if (raw.startsWith('blob:')) {
    try { return isBrowserUrlAllowed(new URL(raw.slice(5)).origin); } catch (e) { return false; }
  }
  const target = parseWebUrl(raw);
  if (!target) return false;
  if (!target.loopback) return true;
  if (mainNavigation && expectedNavigationUrl && new URL(expectedNavigationUrl).origin === target.url.origin) return true;
  const source = parseWebUrl(fromUrl);
  return !!source && source.loopback && source.url.origin === target.url.origin;
}

module.exports = { parseWebUrl, isBrowserUrlAllowed, isBrowserResourceAllowed };
