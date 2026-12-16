import { escapeHtml } from './tree.mjs';

const NAV = [
  ['/', '机器配置'],
  ['/vendors', '厂商与产品'],
];

const SHELL_CSS = `
:root{color-scheme:light dark;--bg:#e6eff7;--glass:rgba(250,253,255,.58);--glass-strong:rgba(249,252,255,.76);--text:#152942;--muted:#516d8d;--line:rgba(105,145,188,.38);--accent:#1065c5;--accent-soft:rgba(208,230,255,.66);--shadow:0 18px 50px rgba(23,66,111,.12);--radius:16px;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{min-width:320px;margin:0;background:radial-gradient(ellipse at 50% 12%,rgba(245,252,255,.72),transparent 48rem),linear-gradient(130deg,#eaf4fa,#c7d9e8);color:var(--text)}
a{color:inherit}.shell{position:relative;width:min(1180px,calc(100% - 32px));margin:auto}
.shell.is-wide{width:min(1520px,calc(100% - 32px))}
.site-head{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:74px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:-.03em;text-decoration:none}
.brand-mark{display:grid;place-items:center;width:31px;height:31px;border:1px solid rgba(255,255,255,.72);border-radius:10px;background:rgba(20,61,98,.86);box-shadow:inset 0 1px rgba(255,255,255,.32);color:#fff;font-size:12px;letter-spacing:-.12em}
.site-nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.nav-link{padding:7px 11px;border-radius:9px;color:var(--muted);font-size:14px;text-decoration:none}
.nav-link:hover{color:var(--accent);background:rgba(16,101,197,.07)}
.nav-link.is-active{color:var(--accent);background:rgba(16,101,197,.1);font-weight:650}
.site-foot{padding:30px 0 40px;color:var(--muted);font-size:13px}
.site-foot a{color:var(--accent);text-decoration:none}
.eyebrow{margin:0 0 6px;color:var(--muted);font-size:12px;letter-spacing:.12em;text-transform:uppercase}
@media(prefers-color-scheme:dark){:root{--bg:#071625;--glass:rgba(9,29,49,.59);--glass-strong:rgba(10,33,56,.76);--text:#e3f1ff;--muted:#a2bed7;--line:rgba(115,167,211,.33);--accent:#78beff;--accent-soft:rgba(31,98,154,.56);--shadow:0 22px 55px rgba(0,0,0,.3)}body{background:radial-gradient(ellipse at 50% 12%,rgba(21,65,100,.5),transparent 48rem),linear-gradient(130deg,#071625,#0a2742)}}
@media(max-width:580px){.shell{width:min(100% - 24px,1180px)}.site-head{min-height:60px;gap:10px}.nav-link{padding:6px 9px;font-size:13px}}
`;

export function page({ title, description = '', body, active = '', extraCss = '', extraHead = '', wide = false }) {
  const nav = NAV.map(([href, label]) => `<a class="nav-link${href === active ? ' is-active' : ''}" href="${href}">${label}</a>`).join('');
  const shell = wide ? 'shell is-wide' : 'shell';
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description)}">
  <title>${escapeHtml(title)}</title>${extraHead}
  <style>${SHELL_CSS}${extraCss}</style>
</head>
<body>
  <header class="${shell} site-head">
    <a class="brand" href="/"><span class="brand-mark">NS</span><span>机器配置市场</span></a>
    <nav class="site-nav">${nav}<a class="nav-link" href="https://github.com/ruoqianfengshao/nodeseek-issue-template" target="_blank" rel="noreferrer">GitHub</a></nav>
  </header>
  <main class="${shell}">
${body}
  </main>
  <footer class="${shell} site-foot">机器配置由 NodeSeek 社区共同维护；厂商与套餐由站点编辑维护。</footer>
</body>
</html>`;
}
