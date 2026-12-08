import express from 'express';
import fs from 'fs';
import path from 'path';
import firebaseConfig from '../firebase-applet-config.json';
import { getServerDb } from './firebaseAdmin';

/**
 * Link previews and search basics. The app renders in the browser, so WhatsApp, Facebook and
 * search engines would otherwise see the same generic title for every store link. For
 * /store/:id the server fills in the store's own name, description and image before sending
 * index.html. Also serves robots.txt and sitemap.xml.
 */

const escapeHtml = (v: unknown) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function baseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').replace(/\/+$/, '');
  return configured || `${req.protocol}://${req.get('host')}`;
}

// Reads a public business record. Uses the server's Firestore access when it has it, and
// otherwise Firestore's REST API, which works because business records are publicly readable.
async function loadPublicBusiness(id: string): Promise<Record<string, any> | null> {
  const db = getServerDb();
  if (db) {
    const snap = await db.collection('businesses').doc(id).get();
    return snap.exists ? (snap.data() as Record<string, any>) : null;
  }
  const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/businesses/${encodeURIComponent(id)}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!resp.ok) return null;
  const doc: any = await resp.json();
  const f = doc.fields || {};
  const str = (v: any) => v?.stringValue ?? '';
  const cfg = f.storefrontConfig?.mapValue?.fields || {};
  return {
    name: str(f.name),
    description: str(f.description),
    logoUrl: str(f.logoUrl),
    storefrontConfig: { heroSubheadline: str(cfg.heroSubheadline), heroImage: str(cfg.heroImage) }
  };
}

const metaCache = new Map<string, { at: number; meta: { title: string; description: string; image: string } | null }>();

async function storeMeta(id: string) {
  const hit = metaCache.get(id);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.meta;
  let meta = null;
  try {
    const biz = await loadPublicBusiness(id);
    if (biz?.name) {
      const description = String(biz.storefrontConfig?.heroSubheadline || biz.description || `Shop ${biz.name} online.`).slice(0, 200);
      const imageCandidates = [biz.storefrontConfig?.heroImage, biz.logoUrl].filter((u: any) => typeof u === 'string' && /^https:\/\//.test(u));
      meta = { title: `${String(biz.name).slice(0, 80)} | Online Store`, description, image: imageCandidates[0] || '' };
    }
  } catch (err) {
    console.warn('Could not load store details for link preview:', (err as any)?.message || err);
  }
  if (metaCache.size > 2000) metaCache.clear();
  metaCache.set(id, { at: Date.now(), meta });
  return meta;
}

/** Replaces the page's title, description and Open Graph tags. */
export function withMeta(html: string, meta: { title: string; description: string; image: string; url: string }): string {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${escapeHtml(meta.url)}" />`
  ].join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+(name="description"|property="og:[^"]+"|name="twitter:[^"]+")[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    // After the charset and viewport tags, which browsers expect first.
    .replace(/(<meta\s+name="viewport"[^>]*>)/i, `$1\n    ${tags}`);
}

export function registerSeoRoutes(app: express.Express, distPath: string) {
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /api/\nSitemap: ${baseUrl(req)}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (req, res) => {
    const base = baseUrl(req);
    const urls = [`${base}/`, `${base}/fund`];
    const db = getServerDb();
    if (db) {
      try {
        const snap = await db.collection('businesses').select().limit(5000).get();
        snap.docs.forEach(d => urls.push(`${base}/store/${encodeURIComponent(d.id)}`));
      } catch (err) {
        console.warn('Could not list stores for sitemap:', err);
      }
    }
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.map(u => `  <url><loc>${escapeHtml(u)}</loc></url>`).join('\n') + `\n</urlset>\n`
    );
  });

  let indexHtml: string | null = null;

  // The landing page and Founder Fund page. Facebook and WhatsApp need a full image URL
  // (https://...), not "/og-image.png", or the link preview shows no picture.
  const pageMeta: Record<string, { title: string; description: string }> = {
    '/': {
      title: 'NEX | AI Business Operating System',
      description: 'Run your online store with AI: products, orders, payments, sales reports and AI agents for sales, support, marketing and analysis, all in one place. Built for Malaysian merchants.'
    },
    '/fund': {
      title: 'Support the Founder | NEX',
      description: 'Help fund the servers and AI tools behind NEX, an independently built AI business platform for small merchants.'
    }
  };
  app.get(Object.keys(pageMeta), (req, res, next) => {
    try {
      if (indexHtml === null) indexHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
      const base = baseUrl(req);
      const page = pageMeta[req.path] || pageMeta['/'];
      res.set('Cache-Control', 'no-cache');
      res.type('html').send(withMeta(indexHtml, { ...page, image: `${base}/og-image.png`, url: `${base}${req.path}` }));
    } catch {
      next();
    }
  });

  app.get('/store/:businessId', async (req, res, next) => {
    try {
      if (indexHtml === null) indexHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
      const id = String(req.params.businessId || '');
      const meta = id && !id.includes('/') ? await storeMeta(id) : null;
      if (!meta) return next();
      const base = baseUrl(req);
      res.set('Cache-Control', 'no-cache');
      res.type('html').send(withMeta(indexHtml, {
        ...meta,
        image: meta.image || `${base}/og-image.png`,
        url: `${base}/store/${encodeURIComponent(id)}`
      }));
    } catch {
      next();
    }
  });
}
