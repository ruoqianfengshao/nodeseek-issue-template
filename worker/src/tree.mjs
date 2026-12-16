const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function clean(value) {
  return String(value ?? '').trim();
}

function safeUrl(value) {
  const raw = clean(value);
  if (!raw) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

export function treeStats(vendor) {
  let plans = 0;
  let groups = 0;
  const walk = (nodes) => {
    for (const node of nodes || []) {
      const children = Array.isArray(node?.children) ? node.children : [];
      if (children.length) {
        groups += 1;
        walk(children);
      } else {
        plans += 1;
      }
    }
  };
  walk(vendor?.children);
  return { groups, plans };
}

export function validateTree(vendor) {
  const errors = [];
  const slug = clean(vendor?.slug);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) errors.push('slug 只能使用小写字母、数字和连字符');
  if (!clean(vendor?.name)) errors.push('厂商名称不能为空');

  const walk = (nodes, path) => {
    const seen = new Set();
    (Array.isArray(nodes) ? nodes : []).forEach((node, index) => {
      const name = clean(node?.name);
      const where = `${path}/${index + 1}`;
      if (!name) errors.push(`${where} 缺少节点名称`);
      else if (seen.has(name)) errors.push(`${path} 下存在重名节点：${name}`);
      else seen.add(name);

      const price = clean(node?.price);
      if (price && !Number.isFinite(Number(price))) errors.push(`${name || where} 的价格不是数字：${price}`);

      if (Array.isArray(node?.children) && node.children.length) walk(node.children, `${path}/${name || index + 1}`);
    });
  };
  walk(vendor?.children, '厂商');
  return errors;
}

function labelText(node) {
  const name = escapeHtml(clean(node.name) || '未命名');
  const note = clean(node.note);
  const testUrl = safeUrl(node.testUrl);
  const meta = [];
  if (note) meta.push(`<span class="mm-note">${escapeHtml(note)}</span>`);
  if (testUrl) {
    meta.push(`<a class="mm-test" href="${escapeHtml(testUrl)}" target="_blank" rel="noreferrer" onclick="event.stopPropagation()">测速 ↗</a>`);
  }
  return `<span class="mm-name">${name}</span>${meta.length ? `<span class="mm-meta">${meta.join('')}</span>` : ''}`;
}

function renderPlan(node) {
  const name = escapeHtml(clean(node.name) || '未命名');
  const alias = clean(node.alias);
  const specs = clean(node.specs);
  const note = clean(node.note);
  const price = clean(node.price);
  const currency = clean(node.currency);
  const cycle = clean(node.cycle);
  const wasPrice = clean(node.wasPrice);
  const stock = node.stock;
  const url = safeUrl(node.url);

  const parts = [];
  parts.push(`<div class="mm-plan-title"><strong>${name}</strong>${alias ? `<span class="mm-alias">${escapeHtml(alias)}</span>` : ''}</div>`);
  if (specs) parts.push(`<div class="mm-specs">${escapeHtml(specs)}</div>`);
  if (note) parts.push(`<div class="mm-plan-note">${escapeHtml(note)}</div>`);

  const side = [];
  if (price) side.push(`<span class="mm-price">${escapeHtml(currency)}${escapeHtml(price)}${cycle ? `<small>/${escapeHtml(cycle)}</small>` : ''}</span>`);
  if (wasPrice) side.push(`<span class="mm-was">历史 ${escapeHtml(wasPrice)}${cycle ? `/${escapeHtml(cycle)}` : ''}</span>`);
  if (stock === true) side.push('<span class="mm-stock is-in">有货</span>');
  if (stock === false) side.push('<span class="mm-stock is-out">售罄</span>');

  const body = `<div class="mm-plan">${parts.join('')}</div>${side.length ? `<div class="mm-side">${side.join('')}</div>` : ''}`;
  if (!url) return `<div class="mm-leaf">${body}</div>`;
  return `<a class="mm-leaf is-link" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${body}</a>`;
}

function renderNode(node, depth) {
  const children = Array.isArray(node?.children) ? node.children.filter(Boolean) : [];
  if (!children.length) return renderPlan(node);

  const level = depth === 1 ? 'mm-d1' : 'mm-d2';
  const open = depth <= 2 ? ' open' : '';
  const body = children.map((child) => renderNode(child, depth + 1)).join('');
  return `<details class="mm-node ${level}"${open}><summary class="mm-label">${labelText(node)}</summary><div class="mm-children">${body}</div></details>`;
}

export function renderVendorTree(vendor) {
  const nodes = Array.isArray(vendor?.children) ? vendor.children.filter(Boolean) : [];
  const site = safeUrl(vendor?.site);
  const meta = [];
  if (vendor?.updatedAt) meta.push(`更新于 ${escapeHtml(clean(vendor.updatedAt))}`);
  if (site) meta.push(`<a href="${escapeHtml(site)}" target="_blank" rel="noreferrer">${escapeHtml(new URL(site).host)} ↗</a>`);

  const root = `<div class="mm-root"><span>${escapeHtml(clean(vendor?.name) || '未命名厂商')}</span>${meta.length ? `<span class="mm-root-meta">${meta.join(' · ')}</span>` : ''}</div>`;
  if (!nodes.length) return `<div class="mm">${root}</div>`;
  return `<div class="mm">${root}<div class="mm-children">${nodes.map((node) => renderNode(node, 1)).join('')}</div></div>`;
}

export const TREE_CSS = `
.mm{--mm-line:rgba(64,124,181,.46);--mm-panel:rgba(224,236,251,.66);--mm-border:rgba(70,126,183,.34);--mm-text:#14273d;--mm-muted:#5b7591;--mm-accent:#0d63c0;--mm-root-bg:rgba(214,232,252,.86);--mm-root-border:rgba(20,94,165,.52);--mm-shadow:0 10px 26px rgba(27,72,113,.08);display:flex;align-items:flex-start;width:max-content;font-size:14px;line-height:1.45;color:var(--mm-text)}
.mm *{box-sizing:border-box}
.mm-root{flex:none;max-width:250px;padding:14px 18px;border:1.5px solid var(--mm-root-border);border-radius:12px;background:var(--mm-root-bg);box-shadow:var(--mm-shadow);font-size:18px;font-weight:800;line-height:1.25;letter-spacing:-.02em}
.mm-root-meta{display:block;margin-top:7px;color:var(--mm-muted);font-size:11.5px;font-weight:500;letter-spacing:0}
.mm-root-meta a{color:var(--mm-accent);text-decoration:none}
.mm-children{display:flex;flex-direction:column;gap:12px;margin-left:56px;position:relative;min-width:0}
.mm>.mm-children{flex:none}
.mm-node>.mm-children{flex:1 0 auto}
.mm-children>*{position:relative;min-width:0}
.mm-children>*::before{content:"";position:absolute;top:18px;left:-28px;width:28px;border-top:1.5px solid var(--mm-line);pointer-events:none}
.mm-children>:first-child::before{left:-56px;width:56px}
.mm-children>*:not(:last-child)::after{content:"";position:absolute;top:18px;left:-28px;height:calc(100% + 12px);border-left:1.5px solid var(--mm-line);pointer-events:none}
.mm-node{display:flex;align-items:flex-start;margin:0;min-width:0}
.mm-node>summary{list-style:none;cursor:pointer;flex:none;border-radius:8px;transition:background .15s}
.mm-node>summary::-webkit-details-marker{display:none}
.mm-node>summary:hover{background:rgba(16,101,197,.06)}
.mm-d1{padding:0 14px 12px 0;border:1px solid var(--mm-border);border-radius:12px;background:var(--mm-panel);box-shadow:var(--mm-shadow)}
.mm-d1>summary{padding:8px 14px 7px 16px}
.mm-d2{padding:0;border:0;background:none;box-shadow:none}
.mm-d2>summary{padding:8px 10px 7px 0}
.mm-label{display:block;min-width:112px}
.mm-name{display:block;font-weight:750;line-height:20px;white-space:nowrap}
.mm-d1>.mm-label .mm-name{font-size:16px}
.mm-d2>.mm-label .mm-name{font-size:13.5px;border-bottom:1.5px solid var(--mm-line);padding-bottom:3px}
.mm-meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:3px;color:var(--mm-muted);font-size:11.5px;line-height:1.3}
.mm-note{max-width:280px}
.mm-test{color:var(--mm-accent);text-decoration:none;white-space:nowrap}
.mm-test:hover{text-decoration:underline}
.mm-leaf{display:flex;align-items:flex-start;gap:18px;min-width:340px;padding:8px 0;color:inherit;text-decoration:none;border-radius:8px}
.mm-leaf.is-link:hover{background:rgba(16,101,197,.05)}
.mm-plan{min-width:0;flex:1}
.mm-plan-title{display:flex;align-items:baseline;gap:8px;line-height:20px}
.mm-plan-title strong{font-size:13.5px;font-weight:750;letter-spacing:-.01em}
.mm-alias{color:var(--mm-muted);font-size:12px;white-space:nowrap}
.mm-specs{margin-top:2px;color:#365a7d;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.mm-plan-note{margin-top:1px;color:var(--mm-muted);font-size:11.5px}
.mm-side{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:3px;padding-top:1px;text-align:right}
.mm-price{color:var(--mm-text);font-size:13.5px;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.mm-price small{color:var(--mm-muted);font-size:11px;font-weight:500}
.mm-was{color:var(--mm-muted);font-size:10.5px;text-decoration:line-through;white-space:nowrap}
.mm-stock{font-size:10.5px;white-space:nowrap}
.mm-stock.is-in{color:#0a7d45}
.mm-stock.is-in::before{content:"✓ ";font-weight:700}
.mm-stock.is-out{color:#a33b3b}
.mm-stock.is-out::before{content:"× ";font-weight:700}
.mm-empty{padding:24px;border:1px dashed var(--mm-border);border-radius:12px;color:var(--mm-muted);text-align:center}
@media(prefers-color-scheme:dark){.mm{--mm-line:rgba(118,178,226,.4);--mm-panel:rgba(13,42,68,.66);--mm-border:rgba(109,166,214,.28);--mm-text:#e2f0fd;--mm-muted:#9dbad4;--mm-accent:#7cc3ff;--mm-root-bg:rgba(13,52,84,.86);--mm-root-border:rgba(124,195,255,.42);--mm-shadow:0 10px 28px rgba(0,0,0,.28)}.mm-specs{color:#aecbe4}.mm-leaf.is-link:hover,.mm-node>summary:hover{background:rgba(124,195,255,.09)}.mm-stock.is-in{color:#71d6a1}.mm-stock.is-out{color:#ef9b9b}}
@media(max-width:760px){.mm{flex-direction:column;align-items:stretch;width:auto}.mm-root{max-width:none}.mm-node{flex-direction:column;align-items:stretch}.mm-d1{padding:0 12px 10px 0}.mm-d1>summary{padding:8px 12px 6px 14px}.mm-children{margin-left:0;margin-top:10px;padding-left:14px;border-left:1.5px solid var(--mm-line);gap:10px}.mm-children>*::before,.mm-children>*::after{display:none}.mm-leaf{min-width:0;gap:12px}.mm-specs{white-space:normal}.mm-note{max-width:none}}
`;
