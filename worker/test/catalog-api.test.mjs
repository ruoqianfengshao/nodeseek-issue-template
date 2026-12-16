import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';

function row(id) {
  return {
    id,
    vendor: 'DMIT',
    model: `Plan ${id}`,
    cpu: '1C',
    memory: '1G',
    disk: '20G',
    bandwidth: '100M',
    traffic: '1T',
    renewal_cycle: '月付',
    renewal_amount: '9.99',
    currency: 'USD 美元',
    submitted_by_nickname: 'tester',
    created_at: '2026-12-16 00:00:00',
  };
}

function fakeDb(calls, results = []) {
  return {
    prepare(sql) {
      const call = { sql, values: [] };
      calls.push(call);
      return {
        bind(...values) {
          call.values = values;
          return { all: async () => ({ results }) };
        },
        all: async () => ({ results }),
      };
    },
  };
}

test('public machine list fetches one extra row instead of an unbounded count', async () => {
  const calls = [];
  const db = fakeDb(calls, [row(1), row(2), row(3)]);

  const response = await worker.fetch(new Request('https://list.test/v1/public/machine-configs?limit=2&offset=4'), { DB: db });
  const body = await response.json();

  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].sql, /COUNT\s*\(/i);
  assert.match(calls[0].sql, /ORDER BY m\.created_at DESC, m\.id DESC LIMIT \? OFFSET \?/);
  assert.deepEqual(calls[0].values, [3, 4]);
  assert.deepEqual(body.records.map((record) => record.id), [1, 2]);
  assert.equal(body.hasMore, true);
  assert.equal('total' in body, false);
});

test('public keyword search uses the trigram FTS index for three or more characters', async () => {
  const calls = [];
  const db = fakeDb(calls, [row(1)]);

  const response = await worker.fetch(new Request('https://keyword-fts.test/v1/public/machine-configs?q=LAX.Pro&limit=2'), { DB: db });

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /machine_configs_fts MATCH \?/);
  assert.doesNotMatch(calls[0].sql, /LIKE/i);
  assert.deepEqual(calls[0].values, ['"lax.pro"', 3, 0]);
});

test('short public keywords use the vendor and model prefix indexes', async () => {
  const calls = [];
  const db = fakeDb(calls, [row(1)]);

  const response = await worker.fetch(new Request('https://keyword-prefix.test/v1/public/machine-configs?q=DM&limit=2'), { DB: db });

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].sql, /machine_configs_fts|LIKE/i);
  assert.match(calls[0].sql, /m\.normalized_vendor >= \? AND m\.normalized_vendor < \?/);
  assert.match(calls[0].sql, /m\.normalized_model >= \? AND m\.normalized_model < \?/);
  assert.deepEqual(calls[0].values, ['dm', 'dn', 'dm', 'dn', 3, 0]);
});

test('public keyword search rejects one-character terms without querying D1', async () => {
  const calls = [];
  const db = fakeDb(calls);

  const response = await worker.fetch(new Request('https://keyword-too-short.test/v1/public/machine-configs?q=D'), { DB: db });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: '搜索关键词至少需要 2 个字符' });
  assert.equal(calls.length, 0);
});

test('structured keyword search rejects one-character vendor or model terms', async () => {
  const calls = [];
  const db = fakeDb(calls);

  const vendorResponse = await worker.fetch(new Request('https://search-too-short.test/v1/machine-configs/search?vendor=D&model=Pro'), { DB: db });
  const modelResponse = await worker.fetch(new Request('https://search-too-short.test/v1/machine-configs/search?vendor=DMIT&model=P'), { DB: db });

  assert.equal(vendorResponse.status, 400);
  assert.equal(modelResponse.status, 400);
  assert.deepEqual(await vendorResponse.json(), { error: '搜索关键词至少需要 2 个字符' });
  assert.deepEqual(await modelResponse.json(), { error: '搜索关键词至少需要 2 个字符' });
  assert.equal(calls.length, 0);
});

test('model search combines FTS with a prefix filter for a short model term', async () => {
  const calls = [];
  const db = fakeDb(calls, [row(1)]);

  const response = await worker.fetch(new Request('https://mixed-search.test/v1/machine-configs/search?vendor=DMIT&model=HK'), { DB: db });

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /machine_configs_fts MATCH \? AND \(m\.normalized_model >= \? AND m\.normalized_model < \?\)/);
  assert.doesNotMatch(calls[0].sql, /LIKE/i);
  assert.deepEqual(calls[0].values, ['normalized_vendor : "dmit"', 'hk', 'hl', 30]);
});

test('long vendor and model terms are combined as an FTS AND search', async () => {
  const calls = [];
  const db = fakeDb(calls, [row(1)]);

  const response = await worker.fetch(new Request('https://fts-and.test/v1/machine-configs/search?vendor=DMIT&model=Pro'), { DB: db });

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /machine_configs_fts MATCH \?/);
  assert.doesNotMatch(calls[0].sql, /LIKE/i);
  assert.deepEqual(calls[0].values, ['normalized_vendor : "dmit" AND normalized_model : "pro"', 30]);
});

test('public summary is cached between requests', async () => {
  let queries = 0;
  const db = {
    prepare() {
      queries += 1;
      return { first: async () => ({ records: 3, vendors: 1, contributors: 1 }) };
    },
  };

  const request = new Request('https://summary-cache.test/v1/public/summary');
  const first = await worker.fetch(request, { DB: db });
  const second = await worker.fetch(request, { DB: db });

  assert.deepEqual(await first.json(), { records: 3, vendors: 1, contributors: 1 });
  assert.deepEqual(await second.json(), { records: 3, vendors: 1, contributors: 1 });
  assert.equal(queries, 1);
});

test('public contributors are cached between requests', async () => {
  let queries = 0;
  const db = {
    prepare() {
      queries += 1;
      return {
        bind() {
          return { all: async () => ({ results: [{ nickname: 'tester', count: 3 }] }) };
        },
      };
    },
  };

  const request = new Request('https://contributors-cache.test/v1/public/contributors');
  const first = await worker.fetch(request, { DB: db });
  const second = await worker.fetch(request, { DB: db });

  assert.deepEqual(await first.json(), { contributors: [{ nickname: 'tester', count: 3 }] });
  assert.deepEqual(await second.json(), { contributors: [{ nickname: 'tester', count: 3 }] });
  assert.equal(queries, 1);
});
