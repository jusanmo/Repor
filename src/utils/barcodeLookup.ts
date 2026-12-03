import { normalizeBarcode } from './inventory';

export interface OnlineProductInfo {
  barcode: string;
  name: string;
  brand?: string;
  quantity?: string;
  source: 'Open Food Facts' | 'Open Products Facts' | 'Open Beauty Facts';
}

interface OpenFactsApiResponse {
  status?: number;
  product?: {
    product_name_es?: string;
    product_name?: string;
    generic_name_es?: string;
    brands?: string;
    quantity?: string;
  };
}

const ENDPOINTS: Array<{
  source: OnlineProductInfo['source'];
  baseUrl: string;
}> = [
  {
    source: 'Open Food Facts',
    baseUrl: 'https://world.openfoodfacts.org/api/v2/product',
  },
  {
    source: 'Open Products Facts',
    baseUrl: 'https://world.openproductsfacts.org/api/v2/product',
  },
  {
    source: 'Open Beauty Facts',
    baseUrl: 'https://world.openbeautyfacts.org/api/v2/product',
  },
];

function buildReadableName(p: NonNullable<OpenFactsApiResponse['product']>): string {
  const baseName = (p.product_name_es || p.product_name || p.generic_name_es || '').trim();
  const brand = (p.brands || '').split(',')[0]?.trim();
  const qty = (p.quantity || '').trim();

  const parts: string[] = [];
  if (baseName) parts.push(baseName);
  if (brand && !baseName.toLowerCase().includes(brand.toLowerCase())) {
    parts.push(brand);
  }
  if (qty && !baseName.toLowerCase().includes(qty.toLowerCase())) {
    parts.push(qty);
  }
  return parts.join(' ').trim();
}

/**
 * Looks up a barcode on free public Open*Facts catalogs when online.
 * Returns null immediately when offline or if not found, never throwing.
 */
export async function lookupBarcodeOnline(
  rawBarcode: string
): Promise<OnlineProductInfo | null> {
  const code = normalizeBarcode(rawBarcode);
  if (!code || code.length < 6) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  for (const endpoint of ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
      const url = `${endpoint.baseUrl}/${encodeURIComponent(code)}.json?fields=product_name_es,product_name,generic_name_es,brands,quantity`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;

      const data = (await res.json()) as OpenFactsApiResponse;
      if (data.status !== 1 || !data.product) continue;

      const fullName = buildReadableName(data.product);
      if (!fullName) continue;

      return {
        barcode: code,
        name: fullName,
        brand: data.product.brands?.split(',')[0]?.trim() || undefined,
        quantity: data.product.quantity?.trim() || undefined,
        source: endpoint.source,
      };
    } catch {
      // Timeout or network issue — try next or fall back cleanly
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
