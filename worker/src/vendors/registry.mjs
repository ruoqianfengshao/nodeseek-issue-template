import dmit from './dmit.json' with { type: 'json' };
import bandwagonhost from './bandwagonhost.json' with { type: 'json' };
import { treeStats } from '../tree.mjs';

export const VENDORS = [dmit, bandwagonhost];

export function vendorBySlug(slug) {
  return VENDORS.find((vendor) => vendor.slug === slug) || null;
}

export function vendorIndex() {
  return VENDORS.map((vendor) => ({
    slug: vendor.slug,
    name: vendor.name,
    site: vendor.site,
    updatedAt: vendor.updatedAt,
    ...treeStats(vendor),
  }));
}
