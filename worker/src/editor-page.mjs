import { page } from './layout.mjs';
import { TREE_CSS } from './tree.mjs';

const EDITOR_CSS = `
.ed-head{padding:40px 0 8px}
.ed-head h1{margin:0;font-size:clamp(28px,4vw,38px);letter-spacing:-.05em}
.ed-head p{margin:8px 0 0;color:var(--muted);font-size:14px}
.ed-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;padding:16px;margin:16px 0 14px;border:1px solid var(--line);border-radius:var(--radius);background:var(--glass);box-shadow:0 10px 28px rgba(28,72,112,.06)}
.ed-bar label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--muted)}
.ed-bar input{width:160px;padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--glass-strong);color:var(--text);font:inherit;font-size:13px;outline:none}
.ed-bar input:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(18,102,219,.12)}
.ed-bar-actions{display:flex;gap:7px;align-items:center;margin-left:auto;flex-wrap:wrap}
button,.btn{padding:8px 12px;border:1px solid var(--line);border-radius:9px;background:var(--glass-strong);color:var(--text);font:inherit;font-size:13px;cursor:pointer}
button:hover,.btn:hover{border-color:var(--accent);color:var(--accent)}
button.primary{border-color:transparent;background:var(--accent);color:#fff}
button.primary:hover{opacity:.9;color:#fff}
select{padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--glass-strong);color:var(--text);font:inherit;font-size:13px}
.ed-grid{display:grid;grid-template-columns:290px minmax(0,1fr);gap:14px;align-items:start;padding-bottom:20px}
.ed-pane{border:1px solid var(--line);border-radius:var(--radius);background:var(--glass);box-shadow:0 10px 28px rgba(28,72,112,.05);overflow:hidden;min-width:0}
.ed-pane-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border-bottom:1px solid var(--line);font-size:12.5px;font-weight:650;color:var(--muted)}
.ed-pane-head .hint{font-weight:400;font-size:11.5px}
.outline{padding:8px;max-height:62vh;overflow:auto}
.out-row{display:flex;align-items:center;gap:6px;padding:5px 6px 5px calc(6px + var(--depth,0)*13px);border-radius:8px}
.out-row:hover{background:rgba(16,101,197,.06)}
.out-row.is-active{background:rgba(16,101,197,.12)}
.out-pick{flex:1;min-width:0;padding:3px 4px;border:0;background:none;text-align:left;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.out-pick:hover{color:inherit}
.out-count{flex:none;color:var(--muted);font-size:10.5px}
.out-ops{display:flex;gap:1px;opacity:0;transition:opacity .1s}
.out-row:hover .out-ops,.out-row.is-active .out-ops{opacity:1}
.out-ops button{padding:1px 5px;border:0;background:none;color:var(--muted);font-size:11px;border-radius:5px}
.out-ops button:hover{background:rgba(16,101,197,.12);color:var(--accent)}
.detail{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:0 14px;align-content:start;padding:13px;max-height:62vh;overflow:auto}
.detail .field-row{display:contents}
.detail .detail-ops{grid-column:1/-1}
.detail .empty{grid-column:1/-1}
.field{display:flex;flex-direction:column;gap:4px;margin-bottom:9px;font-size:11.5px;color:var(--muted)}
.field input,.field select,.field textarea{padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--glass-strong);color:var(--text);font:inherit;font-size:13px;outline:none;width:100%}
.field input:focus,.field select:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(18,102,219,.12)}
.field-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.detail-ops{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;padding-top:12px;border-top:1px solid var(--line)}
.danger{color:#a33b3b}
.ed-preview{grid-column:1/-1;padding-bottom:14px}
.ed-preview #preview{padding:18px 16px;overflow:auto;min-height:240px}
.ed-foot{padding:0 0 50px;color:var(--muted);font-size:12.5px;line-height:1.7}
.ed-foot code{padding:2px 5px;border-radius:5px;background:rgba(16,101,197,.09);font-size:12px}
.errors{margin:0 0 14px;padding:0;list-style:none}
.errors li{margin-bottom:6px;padding:8px 11px;border:1px solid rgba(180,70,70,.35);border-radius:8px;background:rgba(190,80,80,.08);color:#a33b3b;font-size:12.5px}
.empty{padding:16px;color:var(--muted);font-size:12.5px;text-align:center}
@media(max-width:1180px){.ed-grid{grid-template-columns:260px minmax(0,1fr)}}
@media(max-width:760px){.ed-grid{grid-template-columns:1fr}.ed-preview{grid-column:auto}.ed-bar input{width:130px}.ed-bar-actions{margin-left:0;width:100%}}
`;

const EDITOR_JS = `
const $ = (id) => document.getElementById(id);
const STORE = 'nsit-vendor-editor-v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let doc = null;
let selectedId = null;
let saveTimer = 0;
let previewTimer = 0;
let previewSeq = 0;

function normalize(vendor) {
  const next = {
    slug: String(vendor?.slug || ''),
    name: String(vendor?.name || ''),
    site: String(vendor?.site || ''),
    updatedAt: String(vendor?.updatedAt || ''),
    children: Array.isArray(vendor?.children) ? vendor.children : [],
  };
  const walk = (node) => {
    node.id = node.id || uid();
    node.children = Array.isArray(node.children) ? node.children : [];
    node.children.forEach(walk);
  };
  next.children.forEach(walk);
  return next;
}

function serialize(node) {
  const out = {};
  for (const key of ['name', 'alias', 'note', 'specs', 'price', 'currency', 'cycle', 'wasPrice', 'url', 'testUrl']) {
    const value = String(node[key] ?? '').trim();
    if (value) out[key] = value;
  }
  if (node.stock === true || node.stock === false) out.stock = node.stock;
  if (node.children && node.children.length) out.children = node.children.map(serialize);
  return out;
}

function exportDoc() {
  const out = {};
  if (doc.slug) out.slug = doc.slug.trim();
  if (doc.name) out.name = doc.name.trim();
  if (doc.site) out.site = doc.site.trim();
  if (doc.updatedAt) out.updatedAt = doc.updatedAt.trim();
  out.children = doc.children.map(serialize);
  return out;
}

function walk(node, fn, parent) {
  fn(node, parent);
  (node.children || []).forEach((child) => walk(child, fn, node));
}

function find(id) {
  let hit = null;
  walk(doc, (node) => { if (node.id === id) hit = node; });
  return hit;
}

function findParent(id) {
  let hit = null;
  walk(doc, (node, parent) => { if (node.id === id) hit = parent; });
  return hit;
}

function depthOf(id) {
  let depth = 0;
  let node = find(id);
  while (node && node !== doc) {
    const parent = findParent(node.id);
    if (!parent || parent === doc) break;
    depth += 1;
    node = parent;
  }
  return depth;
}

function validate() {
  const errors = [];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(doc.slug.trim())) errors.push('slug 只能使用小写字母、数字和连字符');
  if (!doc.name.trim()) errors.push('厂商名称不能为空');
  const scan = (nodes, path) => {
    const seen = new Set();
    nodes.forEach((node) => {
      const name = String(node.name || '').trim();
      if (!name) errors.push(path + ' 下有节点缺少名称');
      else if (seen.has(name)) errors.push(path + ' 下有重名节点：' + name);
      else seen.add(name);
      const price = String(node.price || '').trim();
      if (price && !Number.isFinite(Number(price))) errors.push((name || '未命名') + ' 的价格不是数字：' + price);
      if (node.children && node.children.length) scan(node.children, name || '未命名');
    });
  };
  doc.children.forEach((node) => scan([node], node.name || '未命名'));
  return errors;
}

function renderErrors() {
  const errors = validate();
  const host = $('errors');
  if (!errors.length) { host.innerHTML = ''; return errors; }
  host.innerHTML = errors.map((error) => '<li>' + esc(error) + '</li>').join('');
  return errors;
}

function renderOutline() {
  const host = $('outline');
  host.innerHTML = '';
  if (!doc.children.length) {
    host.innerHTML = '<p class="empty">还没有内容，点右上角“+ 顶层”。</p>';
    return;
  }
  const add = (node, depth) => {
    const row = document.createElement('div');
    row.className = 'out-row' + (node.id === selectedId ? ' is-active' : '');
    row.style.setProperty('--depth', String(depth));
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'out-pick';
    pick.textContent = node.name || '未命名';
    pick.dataset.id = node.id;
    const count = document.createElement('span');
    count.className = 'out-count';
    count.textContent = node.children.length ? node.children.length + ' 项' : '';
    const ops = document.createElement('span');
    ops.className = 'out-ops';
    for (const [op, label, title] of [['add', '+', '添加子节点'], ['up', '↑', '上移'], ['down', '↓', '下移'], ['del', '×', '删除']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.op = op;
      button.dataset.id = node.id;
      button.textContent = label;
      button.title = title;
      ops.appendChild(button);
    }
    row.append(pick, count, ops);
    host.appendChild(row);
    (node.children || []).forEach((child) => add(child, depth + 1));
  };
  doc.children.forEach((node) => add(node, 0));
}

function field(key, label, placeholder) {
  const node = find(selectedId);
  return '<label class="field"><span>' + label + '</span><input data-field="' + key + '" value="' + esc(node[key] || '') + '" placeholder="' + placeholder + '"></label>';
}

function renderDetail() {
  const host = $('detail');
  const node = selectedId ? find(selectedId) : null;
  if (!node) {
    host.innerHTML = '<p class="empty">在左侧选择一个节点。</p>';
    $('sel-hint').textContent = '';
    return;
  }
  $('sel-hint').textContent = '第 ' + (depthOf(node.id) + 1) + ' 层' + (node.children.length ? ' · ' + node.children.length + ' 个子节点' : ' · 叶子');
  host.innerHTML =
    field('name', '名称', '洛杉矶机 / Premium (Pro) / LAX.Pro.Wee') +
    field('alias', '别名', '迈锐宝') +
    field('note', '备注', '超量限速 2Mbps 无限流量') +
    field('specs', '配置', '1C/1G/20G/500G@0.5Gbps') +
    '<div class="field-row">' + field('price', '价格', '39.90') + field('currency', '币种', '$') + field('cycle', '周期', '年') + '</div>' +
    '<div class="field-row">' + field('wasPrice', '历史价', '199') +
      '<label class="field"><span>库存</span><select data-field="stock">' +
      '<option value=""' + (node.stock === undefined ? ' selected' : '') + '>未标注</option>' +
      '<option value="true"' + (node.stock === true ? ' selected' : '') + '>有货</option>' +
      '<option value="false"' + (node.stock === false ? ' selected' : '') + '>售罄</option>' +
      '</select></label></div>' +
    field('url', '购买链接', 'https://...') +
    field('testUrl', '测速链接', 'https://...') +
    '<div class="detail-ops">' +
      '<button type="button" data-act="add-child">+ 子节点</button>' +
      '<button type="button" data-act="up">↑ 上移</button>' +
      '<button type="button" data-act="down">↓ 下移</button>' +
      '<button type="button" data-act="delete" class="danger">删除</button>' +
    '</div>';

  host.querySelectorAll('[data-field]').forEach((input) => {
    const handler = () => {
      const key = input.dataset.field;
      if (key === 'stock') node.stock = input.value === '' ? undefined : input.value === 'true';
      else node[key] = input.value;
      if (key === 'name') renderOutline();
      scheduleSave();
      schedulePreview();
    };
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  });
  host.querySelectorAll('[data-act]').forEach((button) => {
    button.addEventListener('click', () => act(button.dataset.act, node));
  });
}

function act(action, node) {
  const parent = findParent(node.id);
  const list = parent ? parent.children : doc.children;
  const index = list.indexOf(node);
  if (action === 'add-child') {
    const child = { id: uid(), name: '新节点', children: [] };
    node.children.push(child);
    selectedId = child.id;
  } else if (action === 'delete') {
    if (node.children.length && !confirm('这个节点下有 ' + node.children.length + ' 个子节点，一并删除？')) return;
    list.splice(index, 1);
    selectedId = list[Math.max(0, index - 1)]?.id || null;
  } else if (action === 'up' && index > 0) {
    list.splice(index, 1);
    list.splice(index - 1, 0, node);
  } else if (action === 'down' && index < list.length - 1) {
    list.splice(index, 1);
    list.splice(index + 1, 0, node);
  }
  renderOutline();
  renderDetail();
  scheduleSave();
  schedulePreview();
}

function addRoot() {
  const node = { id: uid(), name: '新地区', children: [] };
  doc.children.push(node);
  selectedId = node.id;
  renderOutline();
  renderDetail();
  scheduleSave();
  schedulePreview();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ doc: exportDoc(), at: Date.now() }));
      $('status').textContent = '已保存到本机 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false });
    } catch (_) {}
  }, 400);
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshPreview, 320);
}

async function refreshPreview() {
  const seq = ++previewSeq;
  const vendor = exportDoc();
  renderErrors();
  if (!vendor.children.length) {
    $('preview').innerHTML = '<p class="empty">还没有内容可以预览。</p>';
    return;
  }
  try {
    const response = await fetch('/v1/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendor }),
    });
    const html = await response.text();
    if (seq !== previewSeq) return;
    if (!response.ok) throw new Error(html || '预览失败');
    $('preview').innerHTML = html;
  } catch (error) {
    if (seq !== previewSeq) return;
    $('preview').innerHTML = '<p class="empty">预览失败：' + esc(error.message || error) + '</p>';
  }
}

function bindMeta() {
  for (const [id, key] of [['f-slug', 'slug'], ['f-name', 'name'], ['f-site', 'site'], ['f-updated', 'updatedAt']]) {
    const input = $(id);
    input.value = doc[key] || '';
    input.oninput = () => {
      doc[key] = input.value;
      if (key === 'name') renderOutline();
      scheduleSave();
      schedulePreview();
    };
  }
}

async function loadList() {
  try {
    const response = await fetch('/v1/public/vendor-trees');
    const data = await response.json();
    const select = $('load-select');
    (data.vendors || []).forEach((vendor) => {
      const option = document.createElement('option');
      option.value = vendor.slug;
      option.textContent = vendor.name;
      select.appendChild(option);
    });
  } catch (_) {}
}

async function loadPublished(slug) {
  const response = await fetch('/v1/public/vendor-trees/' + encodeURIComponent(slug));
  if (!response.ok) throw new Error('读取失败');
  const data = await response.json();
  doc = normalize(data.vendor);
  selectedId = doc.children[0]?.id || null;
  bindMeta();
  renderOutline();
  renderDetail();
  renderErrors();
  refreshPreview();
}

function download() {
  const errors = renderErrors();
  if (errors.length) return;
  const name = (doc.slug || 'vendor') + '.json';
  const blob = new Blob([JSON.stringify(exportDoc(), null, 2) + '\\n'], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function copyJson() {
  const errors = renderErrors();
  if (errors.length) return;
  const text = JSON.stringify(exportDoc(), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    $('status').textContent = '已复制 JSON';
  } catch (_) {
    $('status').textContent = '浏览器不允许复制，请用导出';
  }
}

$('outline').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.op) {
    const node = find(id);
    if (node) act(button.dataset.op, node);
    return;
  }
  selectedId = id;
  renderOutline();
  renderDetail();
});

$('btn-add-root').addEventListener('click', addRoot);
$('btn-export').addEventListener('click', download);
$('btn-copy').addEventListener('click', copyJson);
$('btn-import').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    doc = normalize(parsed);
    selectedId = doc.children[0]?.id || null;
    bindMeta();
    renderOutline();
    renderDetail();
    renderErrors();
    refreshPreview();
  } catch (error) {
    alert('不是合法的 JSON：' + error.message);
  }
  event.target.value = '';
});
$('load-select').addEventListener('change', async (event) => {
  const slug = event.target.value;
  if (!slug) return;
  try {
    await loadPublished(slug);
  } catch (error) {
    $('status').textContent = '读取失败';
  }
});

(async function boot() {
  await loadList();
  let restored = false;
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved?.doc) {
        doc = normalize(saved.doc);
        restored = true;
      }
    }
  } catch (_) {}
  if (!doc) {
    const first = $('load-select').options[1];
    if (first) {
      try { await loadPublished(first.value); } catch (_) {}
    }
  }
  if (!doc) doc = normalize({ children: [] });
  if (!selectedId) selectedId = doc.children[0]?.id || null;
  bindMeta();
  renderOutline();
  renderDetail();
  renderErrors();
  refreshPreview();
  if (restored) $('status').textContent = '已恢复本机草稿';
})();
`;

export function editorPage() {
  return page({
    title: '产品树编辑器 · 机器配置市场',
    description: '在浏览器里维护厂商产品树数据。',
    active: '/vendors',
    wide: true,
    extraHead: '\n  <meta name="robots" content="noindex">',
    extraCss: TREE_CSS + EDITOR_CSS,
    body: `<section class="ed-head"><p class="eyebrow">Editor</p><h1>厂商产品树编辑器</h1><p>数据只保存在这台浏览器。编辑完导出 JSON，替换仓库里的厂商文件即可发布。</p></section>
    <div class="ed-bar">
      <label>slug<input id="f-slug" placeholder="dmit"></label>
      <label>名称<input id="f-name" placeholder="DMIT 特价机汇总"></label>
      <label>官网<input id="f-site" placeholder="https://..."></label>
      <label>更新日期<input id="f-updated" placeholder="2026-10-17"></label>
      <div class="ed-bar-actions">
        <select id="load-select"><option value="">加载线上数据…</option></select>
        <button id="btn-import" type="button">导入</button>
        <button id="btn-copy" type="button">复制</button>
        <button id="btn-export" type="button" class="primary">导出 JSON</button>
        <input id="file-input" type="file" accept="application/json,.json" hidden>
      </div>
    </div>
    <ul id="errors" class="errors"></ul>
    <div class="ed-grid">
      <section class="ed-pane">
        <header class="ed-pane-head"><span>结构</span><button id="btn-add-root" type="button">+ 顶层</button></header>
        <div id="outline" class="outline"></div>
      </section>
      <section class="ed-pane">
        <header class="ed-pane-head"><span>节点</span><span id="sel-hint" class="hint"></span></header>
        <div id="detail" class="detail"></div>
      </section>
      <section class="ed-pane ed-preview">
        <header class="ed-pane-head"><span>预览</span><span id="status" class="hint"></span></header>
        <div id="preview"></div>
      </section>
    </div>
    <p class="ed-foot">发布：导出 <code>&lt;slug&gt;.json</code>，替换 <code>worker/src/vendors/&lt;slug&gt;.json</code> 后部署。<br>新增厂商：把 JSON 放进 <code>worker/src/vendors/</code>，再在 <code>registry.mjs</code> 里加一行 import，页面会自动出现。</p>
    <script type="module">${EDITOR_JS}</script>`,
  });
}
