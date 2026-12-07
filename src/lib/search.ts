export interface SearchIndexEntry {
  itemId: string;
  brandId: string;
  brandName: string;
  name: string;
  href: string;
  admissionYear: number;
  priceTaxIn: number | null;
  weightGram: number | null;
  material: string | null;
  type: string | null;
  status: 'upcoming' | 'available' | 'sold_out' | 'discontinued' | 'unknown';
  colorCategories: string[];
  colorNames: string[];
  primaryColorHex: string;
  swatches: Array<{ variantId: string; colorName: string; hex: string }>;
}

export type PriceRangeFilter = '' | 'under-60000' | '60000-75000' | 'over-75000';
export type WeightMaxFilter = '' | 'under-1100' | 'under-1200' | 'under-1300';
export type SearchSortMode = 'neutral' | 'price-asc' | 'price-desc' | 'weight-asc';

export interface SearchFilterState {
  year: number | null;
  color: string;
  price: PriceRangeFilter;
  weight: WeightMaxFilter;
  brand: string;
  material: string;
  type: string;
  q: string;
  sort: SearchSortMode;
}

export const DEFAULT_SEARCH_FILTER: SearchFilterState = {
  year: null,
  color: '',
  price: '',
  weight: '',
  brand: '',
  material: '',
  type: '',
  q: '',
  sort: 'neutral',
};

export function parseSearchQueryParams(
  params: URLSearchParams,
  defaultYear: number | null = null,
): SearchFilterState {
  const yearRaw = params.get('year');
  const parsedYear =
    yearRaw === 'all'
      ? null
      : yearRaw && /^\d{4}$/.test(yearRaw)
        ? Number(yearRaw)
        : defaultYear;

  const priceRaw = params.get('price') ?? '';
  const price: PriceRangeFilter =
    priceRaw === 'under-60000' || priceRaw === '60000-75000' || priceRaw === 'over-75000'
      ? priceRaw
      : '';

  const weightRaw = params.get('weight') ?? '';
  const weight: WeightMaxFilter =
    weightRaw === 'under-1100' || weightRaw === 'under-1200' || weightRaw === 'under-1300'
      ? weightRaw
      : '';

  const sortRaw = params.get('sort') ?? 'neutral';
  const sort: SearchSortMode =
    sortRaw === 'price-asc' || sortRaw === 'price-desc' || sortRaw === 'weight-asc'
      ? sortRaw
      : 'neutral';

  return {
    year: parsedYear,
    color: (params.get('color') ?? '').trim().toLowerCase(),
    price,
    weight,
    brand: (params.get('brand') ?? '').trim().toLowerCase(),
    material: (params.get('material') ?? '').trim(),
    type: (params.get('type') ?? '').trim().toLowerCase(),
    q: (params.get('q') ?? '').trim(),
    sort,
  };
}

export function serializeSearchQueryParams(
  state: SearchFilterState,
  defaultYear: number | null = null,
): string {
  const params = new URLSearchParams();
  if (state.year === null && defaultYear !== null) {
    params.set('year', 'all');
  } else if (state.year !== null && state.year !== defaultYear) {
    params.set('year', String(state.year));
  }
  if (state.color) params.set('color', state.color);
  if (state.price) params.set('price', state.price);
  if (state.weight) params.set('weight', state.weight);
  if (state.brand) params.set('brand', state.brand);
  if (state.material) params.set('material', state.material);
  if (state.type) params.set('type', state.type);
  if (state.q) params.set('q', state.q);
  if (state.sort && state.sort !== 'neutral') params.set('sort', state.sort);
  const str = params.toString();
  return str ? `?${str}` : '';
}

/**
 * Filter & sort published items cleanly.
 * MASTER_SPEC §4:
 * - If color, price, or weight is undisclosed (null / empty), it MUST NOT match that active filter.
 * - Default neutral order is deterministic and NEVER affected by paid partnership flags.
 */
export function filterAndSortItems(
  entries: readonly SearchIndexEntry[],
  filter: SearchFilterState,
): SearchIndexEntry[] {
  const qLower = filter.q.trim().toLowerCase();

  const matched = entries.filter((item) => {
    if (filter.year !== null && item.admissionYear !== filter.year) {
      return false;
    }
    if (filter.brand && item.brandId !== filter.brand) {
      return false;
    }
    if (filter.type && item.type !== filter.type) {
      return false;
    }
    if (filter.material && item.material !== filter.material) {
      return false;
    }
    if (filter.color) {
      if (item.colorCategories.length === 0 || !item.colorCategories.includes(filter.color)) {
        return false;
      }
    }
    if (filter.price) {
      // Undisclosed price MUST NOT match any price band filter
      if (item.priceTaxIn === null) return false;
      if (filter.price === 'under-60000' && item.priceTaxIn >= 60000) return false;
      if (filter.price === '60000-75000' && (item.priceTaxIn < 60000 || item.priceTaxIn > 75000)) {
        return false;
      }
      if (filter.price === 'over-75000' && item.priceTaxIn <= 75000) return false;
    }
    if (filter.weight) {
      // Undisclosed weight MUST NOT match any weight filter
      if (item.weightGram === null) return false;
      if (filter.weight === 'under-1100' && item.weightGram >= 1100) return false;
      if (filter.weight === 'under-1200' && item.weightGram >= 1200) return false;
      if (filter.weight === 'under-1300' && item.weightGram >= 1300) return false;
    }
    if (qLower) {
      const haystack = [
        item.brandName,
        item.name,
        item.material ?? '',
        ...item.colorNames,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const sorted = [...matched];
  if (filter.sort === 'price-asc') {
    sorted.sort((a, b) => {
      if (a.priceTaxIn === null && b.priceTaxIn === null) return a.itemId.localeCompare(b.itemId);
      if (a.priceTaxIn === null) return 1;
      if (b.priceTaxIn === null) return -1;
      return a.priceTaxIn - b.priceTaxIn || a.itemId.localeCompare(b.itemId);
    });
  } else if (filter.sort === 'price-desc') {
    sorted.sort((a, b) => {
      if (a.priceTaxIn === null && b.priceTaxIn === null) return a.itemId.localeCompare(b.itemId);
      if (a.priceTaxIn === null) return 1;
      if (b.priceTaxIn === null) return -1;
      return b.priceTaxIn - a.priceTaxIn || a.itemId.localeCompare(b.itemId);
    });
  } else if (filter.sort === 'weight-asc') {
    sorted.sort((a, b) => {
      if (a.weightGram === null && b.weightGram === null) return a.itemId.localeCompare(b.itemId);
      if (a.weightGram === null) return 1;
      if (b.weightGram === null) return -1;
      return a.weightGram - b.weightGram || a.itemId.localeCompare(b.itemId);
    });
  } else {
    // Neutral deterministic order (brandId -> itemId -> year desc), never affected by is_partner
    sorted.sort(
      (a, b) =>
        a.brandId.localeCompare(b.brandId) ||
        a.itemId.localeCompare(b.itemId) ||
        b.admissionYear - a.admissionYear,
    );
  }

  return sorted;
}
