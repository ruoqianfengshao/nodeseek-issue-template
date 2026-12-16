import { page } from './layout.mjs';
import { escapeHtml, renderVendorTree, treeStats, TREE_CSS } from './tree.mjs';

const PAGE_CSS = `
.vhead{padding:44px 0 26px;max-width:760px}
.vhead h1{margin:0;font-size:clamp(30px,4.2vw,44px);letter-spacing:-.05em;line-height:1.1}
.vhead p{margin:12px 0 0;color:var(--muted);font-size:14px}
.vhead a{color:var(--accent);text-decoration:none}
.tree-wrap{overflow-x:auto;padding:6px 4px 56px}
.vendor-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;padding:10px 0 56px}
.vendor-card{display:flex;flex-direction:column;gap:8px;min-height:132px;padding:20px;border:1px solid var(--line);border-radius:var(--radius);background:var(--glass);box-shadow:0 10px 28px rgba(28,72,112,.06);text-decoration:none;transition:transform .16s,border-color .16s,box-shadow .16s}
.vendor-card:hover{transform:translateY(-2px);border-color:rgba(27,117,194,.7);box-shadow:0 14px 30px rgba(22,91,153,.13)}
.vendor-card strong{font-size:18px;letter-spacing:-.02em}
.vendor-card span{color:var(--muted);font-size:13px}
.vendor-card .card-foot{margin-top:auto;color:var(--accent);font-size:13px}
.vendor-card.is-editor{border-style:dashed;background:rgba(240,247,255,.4)}
.tools-head{padding:44px 0 10px}
.tools-head h1{margin:0;font-size:clamp(30px,4vw,40px);letter-spacing:-.05em}
.tools-head p{margin:10px 0 0;color:var(--muted);font-size:14px}
`;

export function vendorsIndexPage(vendors) {
  const cards = vendors.map((vendor) => {
    const stats = treeStats(vendor);
    const updated = vendor.updatedAt ? `更新于 ${escapeHtml(vendor.updatedAt)}` : '未标注更新时间';
    return `<a class="vendor-card" href="/vendors/${encodeURIComponent(vendor.slug)}">
      <strong>${escapeHtml(vendor.name)}</strong>
      <span>${stats.groups} 个分组 · ${stats.plans} 个套餐</span>
      <span>${updated}</span>
      <span class="card-foot">查看产品树 →</span>
    </a>`;
  }).join('');

  return page({
    title: '厂商与产品 · 机器配置市场',
    description: '按厂商、地区、产品线整理的 VPS 套餐与价格。',
    active: '/vendors',
    extraCss: PAGE_CSS,
    body: `<section class="tools-head"><p class="eyebrow">Vendors</p><h1>厂商与产品</h1><p>按厂商整理的套餐结构，价格与库存以官方页面为准。</p></section>
    <section class="vendor-grid">${cards}
      <a class="vendor-card is-editor" href="/vendors/editor">
        <strong>＋ 维护数据</strong>
        <span>在浏览器里编辑产品树，导出 JSON 后发布。</span>
        <span class="card-foot">打开编辑器 →</span>
      </a>
    </section>`,
  });
}

export function vendorTreePage(vendor) {
  const stats = treeStats(vendor);
  const site = vendor.site ? `<a href="${escapeHtml(vendor.site)}" target="_blank" rel="noreferrer">官网 ↗</a>` : '';
  return page({
    title: `${vendor.name} · 机器配置市场`,
    description: `${vendor.name}的套餐、配置与价格整理。`,
    active: '/vendors',
    wide: true,
    extraCss: TREE_CSS + PAGE_CSS,
    body: `<section class="vhead"><p class="eyebrow">厂商与产品</p><h1>${escapeHtml(vendor.name)}</h1><p>${stats.groups} 个分组 · ${stats.plans} 个套餐${vendor.updatedAt ? ` · 更新于 ${escapeHtml(vendor.updatedAt)}` : ''}${site ? ` · ${site}` : ''}</p></section>
    <section class="tree-wrap">${renderVendorTree(vendor)}</section>`,
  });
}

export function notFoundPage() {
  return page({
    title: '页面不存在 · 机器配置市场',
    body: `<section class="tools-head"><h1>没有这个页面</h1><p>厂商可能已经改名，或者链接输错了。<a href="/vendors">回到厂商列表</a></p></section>`,
  });
}
