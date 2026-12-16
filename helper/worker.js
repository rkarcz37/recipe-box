/*
  Recipe Box link helper — a tiny Cloudflare Worker.

  The app sends it a recipe link: GET https://<your-helper>/?url=<recipe link>
  It downloads that page, finds the recipe information most recipe websites
  include for search engines (schema.org "Recipe"), and sends back only:
    { title, ingredients[], steps[], tags[], source }

  Setup steps are in helper/README.md.

  Optional setting (Cloudflare: Settings → Variables):
    ALLOWED_ORIGIN  the web address your app is opened from, for example
                    https://yourname.github.io  — then only your app can use
                    this helper. Several can be given, separated by commas.
*/

const MAX_BYTES = 4 * 1024 * 1024; // ignore pages bigger than 4 MB
const TIMEOUT_MS = 15000;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String((env && env.ALLOWED_ORIGIN) || '')
      .split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
    // No Origin = opened directly (e.g. typing the address to test it). Only other
    // web pages send an Origin, and those are what the lock is meant to stop.
    const originOk = !allowed.length || !origin || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allowed.length ? (originOk ? origin : allowed[0]) : '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return reply(405, { error: 'Only GET is supported.' });
    if (!originOk) return reply(403, { error: 'This helper only works for its own Recipe Box app.' });

    const target = new URL(request.url).searchParams.get('url');
    if (!target) return reply(200, { ok: true, message: 'Recipe Box helper is running.' });

    let pageUrl;
    try { pageUrl = new URL(target); } catch { return reply(400, { error: 'That doesn’t look like a web link.' }); }
    if (!/^https?:$/.test(pageUrl.protocol)) return reply(400, { error: 'Only http and https links work.' });

    let html;
    try {
      const res = await fetch(pageUrl.href, {
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) return reply(502, { error: `The recipe site answered with an error (${res.status}).` });
      html = await readLimited(res, MAX_BYTES);
    } catch (e) {
      return reply(502, { error: 'Couldn’t reach that website. Check the link and try again.' });
    }

    const recipe = extractRecipe(html, pageUrl.href);
    if (!recipe) {
      return reply(422, {
        error: isSocial(pageUrl.hostname)
          ? 'Facebook and Instagram hide posts from apps. Copy the post’s text and use “Fill from pasted text” instead.'
          : 'No recipe found on that page. You can copy the text and use “Fill from pasted text” instead.',
        title: pageTitle(html),
      });
    }
    return reply(200, recipe);
  },
};

async function readLimited(res, max) {
  const reader = res.body.getReader();
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch {} break; }
    chunks.push(value);
  }
  const all = new Uint8Array(Math.min(size, max)); let off = 0;
  for (const c of chunks) { all.set(c.subarray(0, all.length - off), off); off += c.byteLength; if (off >= all.length) break; }
  return new TextDecoder('utf-8').decode(all);
}

function isSocial(host) {
  return /(^|\.)(facebook\.com|fb\.com|fb\.watch|instagram\.com|tiktok\.com|pinterest\.[a-z.]+|pin\.it)$/i.test(host);
}

/* ---------- finding the recipe in a page ---------- */

function extractRecipe(html, source) {
  return fromJsonLd(html, source) || fromMicrodata(html, source);
}

function fromJsonLd(html, source) {
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try { data = JSON.parse(m[1].trim()); }
    catch { try { data = JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; } }
    const node = findRecipeNode(data, 0);
    if (node) {
      const r = {
        title: clean(text(node.name) || text(node.headline)),
        ingredients: list(node.recipeIngredient || node.ingredients).map(clean).filter(Boolean),
        steps: instructions(node.recipeInstructions),
        tags: tagsFrom(node),
        source,
      };
      if (r.title || r.ingredients.length) return r;
    }
  }
  return null;
}

function findRecipeNode(d, depth) {
  if (!d || typeof d !== 'object' || depth > 8) return null;
  if (Array.isArray(d)) { for (const x of d) { const f = findRecipeNode(x, depth + 1); if (f) return f; } return null; }
  const t = d['@type'];
  if ((Array.isArray(t) ? t : [t]).some(x => /(^|\/)Recipe$/i.test(String(x || '')))) return d;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const f = findRecipeNode(d[k], depth + 1); if (f) return f;
  }
  return null;
}

function instructions(v) {
  const out = [];
  const walk = (x, depth) => {
    if (x == null || depth > 6) return;
    if (typeof x === 'string') {
      // one block of text: split into lines / sentences-ish steps
      const s = decode(stripTags(x.replace(/<\/(p|li)>|<br\s*\/?>/gi, '\n')));
      s.split(/\n+/).map(clean).filter(Boolean).forEach(l => out.push(l));
      return;
    }
    if (Array.isArray(x)) { x.forEach(y => walk(y, depth + 1)); return; }
    if (typeof x === 'object') {
      if (x.itemListElement) { walk(x.itemListElement, depth + 1); return; } // HowToSection
      const s = text(x.text) || text(x.name) || text(x.description);
      if (s) walk(s, depth + 1);
    }
  };
  walk(v, 0);
  return out.map(s => s.replace(/^(step\s*)?\d+[.):]\s+/i, '')).filter(Boolean);
}

function tagsFrom(node) {
  const raw = [].concat(list(node.recipeCategory), list(node.recipeCuisine));
  const kw = node.keywords;
  if (typeof kw === 'string') raw.push(...kw.split(','));
  else raw.push(...list(kw));
  const seen = new Set(); const out = [];
  for (const t of raw) {
    const s = clean(t).toLowerCase();
    if (s && s.length <= 30 && !seen.has(s)) { seen.add(s); out.push(s); }
    if (out.length >= 6) break;
  }
  return out;
}

function fromMicrodata(html, source) {
  const grab = prop => {
    const re = new RegExp('<[^>]*itemprop\\s*=\\s*["\']' + prop + '["\'][^>]*>([\\s\\S]*?)<\\/(?:li|span|p|div|td|h[1-6]|a)>', 'gi');
    const res = []; let m;
    while ((m = re.exec(html))) res.push(clean(decode(stripTags(m[1]))));
    const reMeta = new RegExp('<meta[^>]*itemprop\\s*=\\s*["\']' + prop + '["\'][^>]*content\\s*=\\s*["\']([^"\']*)', 'gi');
    while ((m = reMeta.exec(html))) res.push(clean(decode(m[1])));
    return res.filter(Boolean);
  };
  const ingredients = grab('recipeIngredient').concat(grab('ingredients'));
  if (!ingredients.length) return null;
  return {
    title: grab('name')[0] || pageTitle(html),
    ingredients,
    steps: grab('recipeInstructions'),
    tags: [],
    source,
  };
}

function pageTitle(html) {
  const og = /<meta[^>]*property\s*=\s*["']og:title["'][^>]*content\s*=\s*["']([^"']*)/i.exec(html);
  const t = og ? og[1] : (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1];
  return clean(decode(t || ''));
}

/* ---------- small text helpers ---------- */

function list(v) { return v == null ? [] : Array.isArray(v) ? v.map(text).filter(Boolean) : [text(v)].filter(Boolean); }
function text(v) {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(' ');
  if (typeof v === 'object') return text(v.text || v.name || v['@value'] || '');
  return '';
}
function stripTags(s) { return String(s).replace(/<[^>]*>/g, ' '); }
function clean(s) { return decode(stripTags(String(s || ''))).replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').trim().slice(0, 1000); }
function decode(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => safeChar(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&(nbsp|amp|lt|gt|quot|apos|frac12|frac14|frac34|deg|rsquo|lsquo|rdquo|ldquo|ndash|mdash|hellip);/g, (_, e) => ({
      nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", frac12: '½', frac14: '¼', frac34: '¾', deg: '°',
      rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
    })[e]);
}
function safeChar(n) { try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; } catch { return ''; } }
