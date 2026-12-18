import { readWebsiteAssetPlan, type WebsiteAssetPlan, type WebsiteAssetRole, WEBSITE_ASSET_ROLES } from './jinky-website-assets.ts';

export interface WebsiteSection {
  heading: string;
  body: string;
}

export interface WebsiteDraft {
  title: string;
  tagline: string;
  sections: WebsiteSection[];
}

export interface WebsiteBuild {
  files: Record<string, string>;
  assetPlan: WebsiteAssetPlan;
  requiredAssets: Array<{ role: WebsiteAssetRole; assetId: string; version: number; fileName: string }>;
}

const escapeText = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Build an original, static starter from structured copy. Media bytes are not copied here. */
export function buildWebsite(draft: WebsiteDraft, rawPlan: unknown, extensions: Partial<Record<WebsiteAssetRole, string>> = {}): WebsiteBuild {
  const assetPlan = readWebsiteAssetPlan(rawPlan);
  const requiredAssets: WebsiteBuild['requiredAssets'] = [];
  for (const role of WEBSITE_ASSET_ROLES) {
    const ref = assetPlan[role];
    const ext = extensions[role];
    if (ref && ext && /^[a-z0-9]{2,5}$/i.test(ext)) {
      requiredAssets.push({ role, ...ref, fileName: 'assets/' + role + '.' + ext.toLowerCase() });
    }
  }
  const file = (role: WebsiteAssetRole) => requiredAssets.find(a => a.role === role)?.fileName;
  const title = escapeText(draft.title.trim() || 'Untitled website');
  const sections = draft.sections.map((section, i) => `<section id="section-${i + 1}"><h2>${escapeText(section.heading)}</h2><p>${escapeText(section.body)}</p></section>`).join('\n');
  const media = (role: WebsiteAssetRole) => {
    const src = file(role);
    if (!src) return '';
    if (role === 'audio') return `<audio controls preload="none" src="${src}"></audio>`;
    if (role === 'background-video') return `<video controls preload="metadata" src="${src}"></video>`;
    return `<img src="${src}" alt="" loading="${role === 'hero' ? 'eager' : 'lazy'}">`;
  };
  const nav = draft.sections.map((s, i) => `<a href="#section-${i + 1}">${escapeText(s.heading)}</a>`).join(' ');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="styles.css"></head>
<body><header><nav aria-label="Page sections">${nav}</nav></header><main><div class="hero"><div><h1>${title}</h1><p>${escapeText(draft.tagline)}</p></div>${media('hero')}</div>
${sections}
${media('illustration')}
${media('animation')}
${media('background-video')}
${media('audio')}
</main><footer>${title}</footer></body></html>`;
  const css = `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#172033;background:#f5f7fb;line-height:1.6}header,footer{padding:1rem max(1rem,calc((100% - 72rem)/2));background:#172033;color:white}nav{display:flex;gap:1rem;flex-wrap:wrap}nav a{color:inherit}main{max-width:74rem;margin:auto;padding:clamp(1rem,4vw,3rem)}.hero{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr));align-items:center;gap:2rem;padding:2rem 0}h1{font-size:clamp(2rem,5vw,4rem);line-height:1.1}section{padding:1.5rem 0;border-top:1px solid #cbd5e1}img,video{max-width:100%;height:auto;border-radius:1rem}audio{max-width:100%}p{white-space:pre-wrap;overflow-wrap:anywhere}`;
  return { files: { 'index.html': html, 'styles.css': css }, assetPlan, requiredAssets };
}
