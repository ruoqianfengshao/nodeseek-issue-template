# 共享机器配置 Worker

Cloudflare Worker + D1 API，为油猴脚本提供共享机器配置的精确查重、厂商/型号模糊搜索与首次收录。

## 部署

需要 Node.js 20+ 与已登录的 Cloudflare Wrangler。

```sh
cd worker
npx wrangler login
npx wrangler d1 create nsit-machine-catalog
```

将命令返回的数据库 ID 填入 `wrangler.toml` 的 `database_id`，然后执行：

```sh
npx wrangler d1 migrations apply nsit-machine-catalog --remote
npx wrangler deploy
```

部署成功后，将 Worker URL 填入 [`src/config.js`](../src/config.js) 的 `MACHINE_CATALOG_API_URL`，再在仓库根目录构建 userscript：

```sh
node tools/build.js build
```

## 接口

- `GET /v1/machine-configs/exact`：七项配置精确预查询。
- `GET /v1/machine-configs/search?vender=…&model=…`：厂商、型号独立模糊搜索，最多 30 条。
- `POST /v1/machine-configs`：新增配置；唯一键冲突时返回已有记录，保留首位收录昵称。

接口仅允许 `https://www.nodeseek.com` 作为跨域来源。昵称仅作为展示署名，不作身份验证；脚本无法读取当前页面昵称时不会新增记录。

## 官网页面

- `GET /`：机器配置目录首页。
- `GET /vendors`：厂商与产品索引。
- `GET /vendors/<slug>`：单个厂商的产品树，数据来自 `src/vendors/<slug>.json`。
- `GET /vendors/editor`：产品树编辑器。纯前端，数据只存在浏览器本地，不需要登录，`noindex`。
- `GET /v1/public/vendor-trees`：已发布厂商列表。
- `GET /v1/public/vendor-trees/<slug>`：单个厂商的原始 JSON，编辑器用它加载线上数据。
- `POST /v1/preview`：把编辑器里的数据渲染成预览 HTML，不落库。

## 维护产品树

数据是递归结构，节点带 `children` 就是分组，没有 `children` 就是套餐叶子：

```json
{
  "slug": "dmit",
  "name": "DMIT 特价机汇总",
  "site": "https://www.dmittea.com",
  "updatedAt": "2026-10-17",
  "children": [
    {
      "name": "洛杉矶机",
      "note": "IPv4 ← CN2GIA　IPv6 ← CMIN2/9929",
      "testUrl": "https://LApro.dmittea.com",
      "children": [
        {
          "name": "Premium (Pro)",
          "children": [
            {
              "name": "LAX.Pro.Wee",
              "alias": "Wee",
              "specs": "1C/1G/20G/500G@0.5Gbps",
              "note": "超量限速 2Mbps 无限流量",
              "price": "39.90",
              "cycle": "年",
              "stock": true
            }
          ]
        }
      ]
    }
  ]
}
```

叶子可选字段：`alias`、`specs`、`note`、`price`、`currency`（币种符号，如 `$`）、`cycle`、`wasPrice`、`stock`（`true` 有货 / `false` 售罄）、`url`（购买链接）、`testUrl`（测速链接）。分组可选 `note`、`testUrl`。

流程：打开 `/vendors/editor` 编辑 → 导出 JSON → 替换 `src/vendors/<slug>.json` → 部署。新增厂商时把文件放进 `src/vendors/`，再在 `src/vendors/registry.mjs` 里加一行 import 并加入 `VENDORS`。

`npm test` 会校验所有已注册厂商的数据，字段缺失、重名、价格非数字都会报错。
