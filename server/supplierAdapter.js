/**
 * External Wholesale / Supplier Feed Integration Interface for Fresh.in.
 * Inspects environment configuration for authorized vendor APIs or feeds.
 * Never fabricates vendor stock, availability, or pricing when credentials are absent.
 */

function getSupplierFeedStatus() {
  const feedUrl = (process.env.SUPPLIER_FEED_URL || '').trim();
  const feedKey = (process.env.SUPPLIER_FEED_API_KEY || '').trim();

  if (!feedUrl) {
    return {
      configured: false,
      connectedSuppliers: 0,
      status: 'not_configured',
      requiredConfig: [
        'SUPPLIER_FEED_URL (authorized mandi/wholesale partner inventory endpoint)',
        'SUPPLIER_FEED_API_KEY (partner bearer or API key)',
      ],
      message:
        'No external wholesale supplier API credentials configured. Using database vendor listings.',
    };
  }

  return {
    configured: true,
    feedUrl,
    hasKey: Boolean(feedKey),
    status: 'ready',
    message: 'External supplier feed URL configured.',
  };
}

/**
 * Normalize an external supplier API item into the Fresh.in database listing contract.
 */
function normalizeExternalSupplierOffer(raw) {
  if (!raw || !raw.productName || !raw.marketId || !raw.sellingPrice) return null;
  return {
    productId: raw.productId ? String(raw.productId) : null,
    name: String(raw.productName).trim(),
    variety: String(raw.variety || '').trim(),
    category: raw.category || 'Fruits',
    subcategory: raw.subcategory || 'Fresh Fruits',
    supplierId: raw.supplierId ? String(raw.supplierId) : null,
    supplierName: String(raw.supplierName || 'Authorized Partner Vendor').trim(),
    marketId: String(raw.marketId).trim(),
    sellingPrice: Number(raw.sellingPrice),
    originalPrice: raw.originalPrice ? Number(raw.originalPrice) : null,
    unit: raw.unit || '/ kg',
    stockQuantity: Math.max(0, Number(raw.stockQuantity ?? 0)),
    availabilityStatus: raw.availabilityStatus || (Number(raw.stockQuantity) > 0 ? 'In Stock' : 'Out of Stock'),
    isAvailable: Number(raw.stockQuantity) > 0 && raw.isAvailable !== false,
    imageUrl: raw.imageUrl || null,
    originRegion: raw.originRegion || null,
    seasonalNote: raw.seasonalNote || null,
    dataSource: 'live_vendor',
  };
}

async function syncExternalSupplierFeed() {
  const status = getSupplierFeedStatus();
  if (!status.configured) {
    return { ok: false, importedCount: 0, ...status };
  }

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.SUPPLIER_FEED_API_KEY) {
    headers.Authorization = `Bearer ${process.env.SUPPLIER_FEED_API_KEY}`;
  }

  const res = await fetch(status.feedUrl, { headers });
  if (!res.ok) {
    throw new Error(`Supplier feed returned HTTP ${res.status}`);
  }
  const payload = await res.json();
  const rows = Array.isArray(payload) ? payload : payload.items || payload.data || [];
  const normalized = rows.map(normalizeExternalSupplierOffer).filter(Boolean);
  return { ok: true, importedCount: normalized.length, offers: normalized };
}

module.exports = {
  getSupplierFeedStatus,
  normalizeExternalSupplierOffer,
  syncExternalSupplierFeed,
};
