import { catalogPage } from './catalog-page.mjs';
import { editorPage } from './editor-page.mjs';
import { notFoundPage, vendorTreePage, vendorsIndexPage } from './vendor-page.mjs';
import { VENDORS, vendorBySlug, vendorIndex } from './vendors/registry.mjs';
import { renderVendorTree } from './tree.mjs';

const CONFIG_FIELDS = ['vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic', 'renewalCycle', 'renewalAmount', 'currency'];
const MAX_FIELD_LENGTH = 120;
const MAX_NICKNAME_LENGTH = 64;
const SEARCH_LIMIT = 30;
const SUBMITTED_RECORDS_LIMIT = 100;
const PUBLIC_LIST_LIMIT = 50;
const PUBLIC_CONTRIBUTOR_LIMIT = 10;
const AGGREGATE_CACHE_TTL_SECONDS = 300;
const MIN_KEYWORD_LENGTH = 2;
const FTS_MIN_TERM_LENGTH = 3;
const KEYWORD_TOO_SHORT_MESSAGE = `搜索关键词至少需要 ${MIN_KEYWORD_LENGTH} 个字符`;
const aggregateCache = new Map();

function text(value, maxLength = MAX_FIELD_LENGTH) {
  const normalized = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!normalized) throw new Error('所有配置字段均为必填项');
  if (normalized.length > maxLength) throw new Error(`字段不能超过 ${maxLength} 个字符`);
  return normalized;
}

function normalizeText(value) {
  return text(value).toLocaleLowerCase('en-US');
}

function ftsPhrase(value) {
  return `"${value.replace(/"/g, '""')}"`;
}

function prefixUpperBound(value) {
  const characters = Array.from(value);
  for (let index = characters.length - 1; index >= 0; index -= 1) {
    const codePoint = characters[index].codePointAt(0);
    if (codePoint < 0x10ffff) {
      characters[index] = String.fromCodePoint(codePoint + 1);
      return characters.slice(0, index + 1).join('');
    }
  }
  return null;
}

function addPrefixCondition(conditions, values, column, value) {
  const upperBound = prefixUpperBound(value);
  if (upperBound === null) {
    conditions.push(`m.${column} >= ?`);
    values.push(value);
    return;
  }
  conditions.push(`(m.${column} >= ? AND m.${column} < ?)`);
  values.push(value, upperBound);
}

function normalizeQuantity(value, targetUnit) {
  const raw = text(value).replace(/\s+/g, '').toUpperCase();
  const match = raw.match(/^(\d+(?:\.\d+)?)([KMGT])(?:IB|B)?$/);
  if (!match) return raw.toLocaleLowerCase('en-US');
  const amount = Number(match[1]);
  const unit = match[2];
  if (targetUnit === 'mbps') {
    const megabits = amount * { K: 0.001, M: 1, G: 1000, T: 1000000 }[unit];
    return String(Number(megabits.toFixed(6))) + 'mbps';
  }
  const gigabytes = amount * { K: 1 / 1024 / 1024, M: 1 / 1024, G: 1, T: 1024 }[unit];
  return String(Number(gigabytes.toFixed(6))) + 'gb';
}

export function normalizeConfig(input) {
  const config = Object.fromEntries(CONFIG_FIELDS.map((field) => [field, text(input?.[field])]));
  return {
    config,
    key: {
      vendor: normalizeText(config.vendor),
      model: normalizeText(config.model),
      cpu: normalizeText(config.cpu),
      memory: normalizeQuantity(config.memory, 'gb'),
      disk: normalizeQuantity(config.disk, 'gb'),
      bandwidth: normalizeQuantity(config.bandwidth, 'mbps'),
      traffic: normalizeQuantity(config.traffic, 'gb'),
      renewalCycle: normalizeText(config.renewalCycle),
      renewalAmount: String(Number(text(config.renewalAmount))),
      currency: normalizeText(config.currency),
    },
  };
}

function originHeaders(request) {
  const origin = request.headers.get('Origin');
  const allowOrigin = origin === 'https://www.nodeseek.com' ? origin : 'https://www.nodeseek.com';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function json(request, data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...originHeaders(request), ...headers } });
}

async function cachedPublicJson(request, name, load) {
  const cacheKey = new URL(`/__nsit-cache/public/${name}`, request.url);
  const key = new Request(cacheKey);
  const memoryKey = cacheKey.toString();
  const now = Date.now();
  const cached = aggregateCache.get(memoryKey);
  if (cached && cached.expiresAt > now) return cached.response.clone();

  const cache = globalThis.caches?.default;
  if (cache) {
    try {
      const response = await cache.match(key);
      if (response) {
        aggregateCache.set(memoryKey, { response: response.clone(), expiresAt: now + AGGREGATE_CACHE_TTL_SECONDS * 1000 });
        return response;
      }
    } catch (_) { /* workers.dev 不提供 Cache API 时退回实例内缓存 */ }
  }

  const response = json(request, await load(), 200, { 'Cache-Control': `public, max-age=${AGGREGATE_CACHE_TTL_SECONDS}` });
  aggregateCache.set(memoryKey, { response: response.clone(), expiresAt: Date.now() + AGGREGATE_CACHE_TTL_SECONDS * 1000 });
  if (cache) {
    try {
      await cache.put(key, response.clone());
    } catch (_) { /* 无边缘缓存能力时不影响响应 */ }
  }
  return response;
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=UTF-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}

async function previewTree(request) {
  const body = await request.json();
  const vendor = body?.vendor;
  if (!vendor || typeof vendor !== 'object') return new Response('缺少 vendor 数据', { status: 400 });
  const serialized = JSON.stringify(vendor);
  if (serialized.length > 200_000) return new Response('数据过大', { status: 413 });
  return new Response(renderVendorTree(vendor), {
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
  });
}

function recordFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    vendor: row.vendor,
    model: row.model,
    cpu: row.cpu,
    memory: row.memory,
    disk: row.disk,
    bandwidth: row.bandwidth,
    traffic: row.traffic,
    renewalCycle: row.renewal_cycle,
    renewalAmount: row.renewal_amount,
    currency: row.currency,
    submittedByNickname: row.submitted_by_nickname,
    createdAt: row.created_at,
  };
}

const recordColumns = `id, vendor, model, cpu, memory, disk, bandwidth, traffic, renewal_cycle, renewal_amount, currency, submitted_by_nickname, created_at`;
const aliasedRecordColumns = recordColumns.split(', ').map((column) => `m.${column}`).join(', ');

async function findExact(db, key) {
  return db.prepare(`SELECT ${recordColumns} FROM machine_configs WHERE normalized_vendor = ? AND normalized_model = ? AND normalized_cpu = ? AND normalized_memory = ? AND normalized_disk = ? AND normalized_bandwidth = ? AND normalized_traffic = ? AND normalized_renewal_cycle = ? AND normalized_renewal_amount = ? AND normalized_currency = ?`)
    .bind(key.vendor, key.model, key.cpu, key.memory, key.disk, key.bandwidth, key.traffic, key.renewalCycle, key.renewalAmount, key.currency).first();
}

async function exact(request, env, url) {
  const { key } = normalizeConfig(Object.fromEntries(CONFIG_FIELDS.map((field) => [field, url.searchParams.get(field)])));
  return json(request, { record: recordFromRow(await findExact(env.DB, key)) });
}

async function search(request, env, url) {
  const vendor = url.searchParams.get('vendor')?.trim() || '';
  const model = url.searchParams.get('model')?.trim() || '';
  if (!vendor && !model) return json(request, { error: '请提供厂商或型号搜索条件' }, 400);
  if (vendor.length > MAX_FIELD_LENGTH || model.length > MAX_FIELD_LENGTH) return json(request, { error: '搜索条件过长' }, 400);
  const normalizedVendor = vendor ? normalizeText(vendor) : '';
  const normalizedModel = model ? normalizeText(model) : '';
  if ([normalizedVendor, normalizedModel].some((value) => value && Array.from(value).length < MIN_KEYWORD_LENGTH)) {
    return json(request, { error: KEYWORD_TOO_SHORT_MESSAGE }, 400);
  }
  const ftsConditions = [];
  const conditions = [];
  const values = [];
  const addTerm = (column, value) => {
    if (!value) return;
    if (Array.from(value).length >= FTS_MIN_TERM_LENGTH) ftsConditions.push(`${column} : ${ftsPhrase(value)}`);
    else addPrefixCondition(conditions, values, column, value);
  };
  addTerm('normalized_vendor', normalizedVendor);
  addTerm('normalized_model', normalizedModel);
  const ftsQuery = ftsConditions.length ? ftsConditions.join(' AND ') : null;
  const where = [...(ftsQuery ? ['machine_configs_fts MATCH ?'] : []), ...conditions];
  const from = ftsQuery
    ? 'machine_configs_fts JOIN machine_configs m ON m.id = machine_configs_fts.rowid'
    : 'machine_configs m';
  const result = await env.DB.prepare(`SELECT ${aliasedRecordColumns} FROM ${from} WHERE ${where.join(' AND ')} ORDER BY m.created_at DESC, m.id DESC LIMIT ?`)
    .bind(...(ftsQuery ? [ftsQuery] : []), ...values, SEARCH_LIMIT).all();
  return json(request, { records: result.results.map(recordFromRow) }, 200, { 'Cache-Control': 'public, max-age=60' });
}

async function submitted(request, env, url) {
  const nickname = text(url.searchParams.get('nickname'), MAX_NICKNAME_LENGTH);
  const result = await env.DB.prepare(`SELECT ${recordColumns} FROM machine_configs WHERE submitted_by_nickname = ? ORDER BY created_at DESC LIMIT ?`)
    .bind(nickname, SUBMITTED_RECORDS_LIMIT).all();
  return json(request, { records: result.results.map(recordFromRow) }, 200, { 'Cache-Control': 'public, max-age=60' });
}

function boundedInteger(value, fallback, maximum) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(parsed, maximum)) : fallback;
}

async function publicMachineConfigs(request, env, url) {
  const limit = Math.max(1, boundedInteger(url.searchParams.get('limit'), 12, PUBLIC_LIST_LIMIT));
  const offset = boundedInteger(url.searchParams.get('offset'), 0, 1000000);
  const query = url.searchParams.get('q')?.trim() || '';
  if (query.length > MAX_FIELD_LENGTH) return json(request, { error: '搜索条件过长' }, 400);
  const normalizedQuery = query ? normalizeText(query) : '';
  if (normalizedQuery && Array.from(normalizedQuery).length < MIN_KEYWORD_LENGTH) {
    return json(request, { error: KEYWORD_TOO_SHORT_MESSAGE }, 400);
  }
  const ftsQuery = normalizedQuery && Array.from(normalizedQuery).length >= FTS_MIN_TERM_LENGTH ? ftsPhrase(normalizedQuery) : null;
  const conditions = [];
  const values = [];
  if (normalizedQuery && !ftsQuery) {
    const upperBound = prefixUpperBound(normalizedQuery);
    if (upperBound === null) {
      conditions.push('(m.normalized_vendor >= ? OR m.normalized_model >= ?)');
      values.push(normalizedQuery, normalizedQuery);
    } else {
      conditions.push('((m.normalized_vendor >= ? AND m.normalized_vendor < ?) OR (m.normalized_model >= ? AND m.normalized_model < ?))');
      values.push(normalizedQuery, upperBound, normalizedQuery, upperBound);
    }
  }
  const from = ftsQuery
    ? 'machine_configs_fts JOIN machine_configs m ON m.id = machine_configs_fts.rowid'
    : 'machine_configs m';
  const where = ftsQuery ? 'WHERE machine_configs_fts MATCH ?' : conditions.length ? `WHERE ${conditions[0]}` : '';
  const result = await env.DB.prepare(`SELECT ${aliasedRecordColumns} FROM ${from} ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT ? OFFSET ?`)
    .bind(...(ftsQuery ? [ftsQuery] : []), ...values, limit + 1, offset).all();
  const hasMore = result.results.length > limit;
  return json(request, { records: result.results.slice(0, limit).map(recordFromRow), hasMore, limit, offset }, 200, { 'Cache-Control': 'public, max-age=60' });
}

async function publicSummary(request, env) {
  return cachedPublicJson(request, 'summary', async () => {
    const result = await env.DB.prepare('SELECT COUNT(*) AS records, COUNT(DISTINCT vendor) AS vendors, COUNT(DISTINCT submitted_by_nickname) AS contributors FROM machine_configs').first();
    return result || { records: 0, vendors: 0, contributors: 0 };
  });
}

async function publicContributors(request, env) {
  return cachedPublicJson(request, 'contributors', async () => {
    const result = await env.DB.prepare('SELECT submitted_by_nickname AS nickname, COUNT(*) AS count FROM machine_configs GROUP BY submitted_by_nickname ORDER BY count DESC, nickname ASC LIMIT ?')
      .bind(PUBLIC_CONTRIBUTOR_LIMIT).all();
    return { contributors: result.results };
  });
}

async function create(request, env) {
  const body = await request.json();
  const { config, key } = normalizeConfig(body);
  const submittedByNickname = text(body?.submittedByNickname, MAX_NICKNAME_LENGTH);
  const result = await env.DB.prepare(`INSERT INTO machine_configs (
    vendor, model, cpu, memory, disk, bandwidth, traffic, renewal_cycle, renewal_amount, currency,
    normalized_vendor, normalized_model, normalized_cpu, normalized_memory, normalized_disk, normalized_bandwidth, normalized_traffic, normalized_renewal_cycle, normalized_renewal_amount, normalized_currency,
    submitted_by_nickname
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(normalized_vendor, normalized_model, normalized_cpu, normalized_memory, normalized_disk, normalized_bandwidth, normalized_traffic, normalized_renewal_cycle, normalized_renewal_amount, normalized_currency) DO NOTHING`)
    .bind(
      config.vendor, config.model, config.cpu, config.memory, config.disk, config.bandwidth, config.traffic, config.renewalCycle, config.renewalAmount, config.currency,
      key.vendor, key.model, key.cpu, key.memory, key.disk, key.bandwidth, key.traffic, key.renewalCycle, key.renewalAmount, key.currency,
      submittedByNickname,
    ).run();
  const record = await findExact(env.DB, key);
  return json(request, { created: result.meta.changes === 1, record: recordFromRow(record) }, result.meta.changes === 1 ? 201 : 200);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: originHeaders(request) });
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/') return html(catalogPage());
      if (request.method === 'GET' && url.pathname === '/vendors') return html(vendorsIndexPage(VENDORS));
      if (request.method === 'GET' && url.pathname === '/vendors/editor') return html(editorPage());
      if (request.method === 'GET' && url.pathname.startsWith('/vendors/')) {
        const slug = decodeURIComponent(url.pathname.slice('/vendors/'.length)).replace(/\/+$/, '');
        const vendor = vendorBySlug(slug);
        return vendor ? html(vendorTreePage(vendor)) : html(notFoundPage(), 404);
      }
      if (request.method === 'GET' && url.pathname === '/v1/public/vendor-trees') {
        return json(request, { vendors: vendorIndex() }, 200, { 'Cache-Control': 'public, max-age=60' });
      }
      if (request.method === 'GET' && url.pathname.startsWith('/v1/public/vendor-trees/')) {
        const slug = decodeURIComponent(url.pathname.slice('/v1/public/vendor-trees/'.length));
        const vendor = vendorBySlug(slug);
        return vendor ? json(request, { vendor }, 200, { 'Cache-Control': 'public, max-age=60' }) : json(request, { error: '未找到厂商' }, 404);
      }
      if (request.method === 'POST' && url.pathname === '/v1/preview') return await previewTree(request);
      if (request.method === 'GET' && url.pathname === '/v1/public/machine-configs') return publicMachineConfigs(request, env, url);
      if (request.method === 'GET' && url.pathname === '/v1/public/summary') return publicSummary(request, env);
      if (request.method === 'GET' && url.pathname === '/v1/public/contributors') return publicContributors(request, env);
      if (request.method === 'GET' && url.pathname === '/v1/machine-configs/exact') return exact(request, env, url);
      if (request.method === 'GET' && url.pathname === '/v1/machine-configs/search') return search(request, env, url);
      if (request.method === 'GET' && url.pathname === '/v1/machine-configs/submitted') return submitted(request, env, url);
      if (request.method === 'POST' && url.pathname === '/v1/machine-configs') return create(request, env);
      return json(request, { error: '未找到接口' }, 404);
    } catch (error) {
      console.error('machine catalog request failed', error);
      const message = error instanceof SyntaxError ? '请求 JSON 格式不正确' : error?.message || '请求处理失败';
      return json(request, { error: message }, 400);
    }
  },
};
