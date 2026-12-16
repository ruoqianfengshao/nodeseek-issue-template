import test from 'node:test';
import assert from 'node:assert/strict';
import { VENDORS, vendorBySlug, vendorIndex } from '../src/vendors/registry.mjs';
import { renderVendorTree, treeStats, validateTree } from '../src/tree.mjs';
import { editorPage } from '../src/editor-page.mjs';
import { notFoundPage, vendorTreePage, vendorsIndexPage } from '../src/vendor-page.mjs';

test('every registered vendor passes validation', () => {
  for (const vendor of VENDORS) {
    assert.deepEqual(validateTree(vendor), [], `${vendor.slug} 数据不合法`);
  }
});

test('vendor slugs are unique and resolvable', () => {
  const slugs = VENDORS.map((vendor) => vendor.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) assert.equal(vendorBySlug(slug).slug, slug);
  assert.equal(vendorBySlug('missing'), null);
});

test('tree stats count groups and plans', () => {
  const stats = treeStats({
    children: [{ name: 'region', children: [{ name: 'tier', children: [{ name: 'plan' }] }] }],
  });
  assert.deepEqual(stats, { groups: 2, plans: 1 });
});

test('renders nested groups and plans with prices', () => {
  const html = renderVendorTree(VENDORS[0]);
  assert.match(html, /class="mm-root"/);
  assert.match(html, /class="mm-node mm-d1"/);
  assert.match(html, /class="mm-leaf"/);
  assert.match(html, /39\.90/);
});

test('escapes user supplied text in the tree', () => {
  const html = renderVendorTree({
    name: '<script>alert(1)</script>',
    children: [{ name: '<img src=x onerror=alert(1)>' }],
  });
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;script&gt;/);
});

test('rejects trees with missing names and unparsable prices', () => {
  const errors = validateTree({ slug: 'Bad Slug', name: '', children: [{ name: '', price: 'abc' }] });
  assert.equal(errors.length, 4);
});

test('vendor index lists every vendor with plan counts', () => {
  const html = vendorsIndexPage(VENDORS);
  for (const vendor of vendorIndex()) {
    assert.match(html, new RegExp(`/vendors/${vendor.slug}`));
    assert.match(html, new RegExp(`${vendor.plans} 个套餐`));
  }
});

test('vendor page and 404 page render a full document', () => {
  const vendorHtml = vendorTreePage(VENDORS[0]);
  assert.match(vendorHtml, /<!doctype html>/i);
  assert.match(vendorHtml, /class="mm"/);
  assert.match(notFoundPage(), /没有这个页面/);
});

test('editor page ships a module script and stays out of search results', () => {
  const html = editorPage();
  assert.match(html, /name="robots" content="noindex"/);
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(script, 'editor should contain a module script');
  assert.doesNotThrow(() => new Function(script[1]));
});
