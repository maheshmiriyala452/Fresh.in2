/**
 * Production-structured Catalog & Multi-Vendor Inventory REST API for Fresh.in.
 * Backed persistently by SQLite (node:sqlite -> server/fresh_catalog.db).
 *
 * Security model:
 * - Public read endpoints (GET /health, GET /markets, GET /categories, GET /products, GET /products/:id)
 * - Privileged admin/vendor write endpoints (POST/PATCH/DELETE /products, /listings, /markets, /suppliers, /images/upload)
 *   strictly enforce server-side Bearer authentication via CATALOG_ADMIN_KEY / CATALOG_VENDOR_KEYS.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const {
  initDatabase,
  VALID_CATEGORIES,
  slugifySupplierId,
  parsePriceNumber,
} = require('./db');
const { getSupplierFeedStatus } = require('./supplierAdapter');

const PORT = Number(process.env.PORT || 4010);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

function loadEnvFileIfPresent(envFile = path.resolve(__dirname, '../.env')) {
  if (!fs.existsSync(envFile)) return;
  try {
    const content = fs.readFileSync(envFile, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable local .env
  }
}

loadEnvFileIfPresent();

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getVendorKeyMap() {
  const raw = (process.env.CATALOG_VENDOR_KEYS || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function authenticatePrivilegedRequest(req, db = null) {
  const adminKey = (process.env.CATALOG_ADMIN_KEY || '').trim();
  const vendorKeys = getVendorKeyMap();

  const explicitAdminToken = String(req.headers['x-admin-token'] || '').trim();
  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = explicitAdminToken || bearerToken;

  // Check verified database-backed Admin session token (adm_...)
  if (db && token && token.startsWith('adm_')) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const nowIso = new Date().toISOString();
    const session = db
      .prepare(
        `SELECT s.token_hash, s.profile_id, s.expires_at, p.full_name, p.email, p.role
         FROM customer_sessions s
         JOIN customer_profiles p ON p.id = s.profile_id
         WHERE s.token_hash = ? AND p.role = 'admin'`
      )
      .get(tokenHash);
    if (session && session.expires_at > nowIso) {
      db.prepare('UPDATE customer_sessions SET last_seen_at = ? WHERE token_hash = ?').run(nowIso, tokenHash);
      return {
        ok: true,
        role: 'admin',
        supplierId: null,
        profileId: session.profile_id,
        adminEmail: session.email || '',
        adminName: session.full_name || 'Fresh.in Admin',
      };
    }
  }

  if (!adminKey && Object.keys(vendorKeys).length === 0) {
    return {
      ok: false,
      status: token ? 401 : 503,
      error: token
        ? 'Invalid or expired admin session token.'
        : 'Server authentication keys (CATALOG_ADMIN_KEY / CATALOG_VENDOR_KEYS) are not configured.',
    };
  }

  if (!token) {
    return { ok: false, status: 401, error: 'Missing or invalid Bearer token.' };
  }

  if (adminKey && safeCompare(token, adminKey)) {
    return { ok: true, role: 'admin', supplierId: null };
  }

  for (const [vToken, supplierId] of Object.entries(vendorKeys)) {
    if (safeCompare(token, vToken)) {
      return { ok: true, role: 'vendor', supplierId: String(supplierId) };
    }
  }

  return { ok: false, status: 403, error: 'Forbidden: valid admin or vendor credentials required.' };
}

function checkPublicClientKey(req) {
  const requiredClientKey = (process.env.CATALOG_PUBLIC_API_KEY || '').trim();
  if (!requiredClientKey) return true;
  const provided =
    req.headers['x-api-key'] ||
    req.headers.apikey ||
    (String(req.headers.authorization || '').startsWith('Bearer ')
      ? String(req.headers.authorization).slice(7).trim()
      : '');
  return safeCompare(provided, requiredClientKey);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  if (!password || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(String(password), String(salt), 64);
    const expectedBuf = Buffer.from(String(expectedHash), 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function createCustomerSession(db, profileId) {
  const token = `cst_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO customer_sessions (token_hash, profile_id, expires_at, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, profileId, expiresAt, now.toISOString(), now.toISOString());
  return { token, tokenHash, expiresAt };
}

function extractCustomerToken(req) {
  const explicit = String(req.headers['x-customer-token'] || '').trim();
  if (explicit) return explicit;
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (candidate.startsWith('cst_')) return candidate;
  }
  return '';
}

function resolveCustomerAuth(req, db) {
  const token = extractCustomerToken(req);
  if (!token) return { authenticated: false, token: null, tokenHash: null, profileId: null };
  const tokenHash = hashSessionToken(token);
  const nowIso = new Date().toISOString();
  const session = db
    .prepare(
      `SELECT s.token_hash, s.profile_id, s.expires_at, p.id AS existing_profile
       FROM customer_sessions s
       JOIN customer_profiles p ON p.id = s.profile_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);
  if (!session || session.expires_at <= nowIso) {
    if (session) {
      db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(tokenHash);
    }
    return { authenticated: false, expired: Boolean(session), token, tokenHash, profileId: null };
  }
  db.prepare('UPDATE customer_sessions SET last_seen_at = ? WHERE token_hash = ?').run(nowIso, tokenHash);
  return {
    authenticated: true,
    token,
    tokenHash,
    profileId: session.profile_id,
  };
}

function mapProfileRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email || '',
    mobile: row.mobile || '',
    role: row.role || 'customer',
    themePreference: row.theme_preference === 'dark' ? 'dark' : 'light',
    preferredMarketId: row.preferred_market_id || 'hyd',
    preferredPaymentMethod: row.preferred_payment_method || 'UPI',
    upiId: row.upi_id || '',
    isRegistered: Boolean(row.password_hash),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at,
  };
}

function mapAddressRow(a) {
  return {
    id: a.id,
    profileId: a.profile_id,
    label: a.label,
    fullName: a.full_name,
    mobileNumber: a.mobile_number,
    houseNo: a.house_no,
    streetArea: a.street_area,
    city: a.city,
    state: a.state,
    pinCode: a.pin_code,
    instructions: a.instructions || '',
    isDefault: Boolean(a.is_default),
    createdAt: a.created_at,
    updatedAt: a.updated_at,
  };
}

function mapOrderRow(o) {
  return {
    id: o.id,
    profileId: o.profile_id,
    marketId: o.market_id,
    address: JSON.parse(o.address_snapshot_json || '{}'),
    items: JSON.parse(o.items_json || '[]'),
    subtotal: o.subtotal,
    deliveryFee: o.delivery_fee,
    couponCode: o.coupon_code || null,
    couponDiscount: o.coupon_discount,
    totalPayable: o.total_payable,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    orderStatus: o.order_status,
    createdAt: o.created_at,
  };
}

function loadCustomerBundle(db, profileId) {
  const row = db.prepare('SELECT * FROM customer_profiles WHERE id = ?').get(profileId);
  const addresses = db
    .prepare('SELECT * FROM customer_addresses WHERE profile_id = ? ORDER BY is_default DESC, updated_at DESC')
    .all(profileId)
    .map(mapAddressRow);
  const orders = db
    .prepare('SELECT * FROM customer_orders WHERE profile_id = ? ORDER BY created_at DESC')
    .all(profileId)
    .map(mapOrderRow);
  return {
    profile: mapProfileRow(row),
    addresses,
    orders,
  };
}

function resolveEffectiveProfileId(req, db, requestedProfileId) {
  const customerAuth = resolveCustomerAuth(req, db);
  const reqId = String(requestedProfileId || '').trim();
  if (customerAuth.authenticated) {
    if (reqId && reqId !== customerAuth.profileId && reqId !== 'guest-default') {
      return { ok: false, status: 403, error: 'Forbidden: cannot access another customer account.' };
    }
    return { ok: true, profileId: customerAuth.profileId, authenticated: true, customerAuth };
  }

  // Unauthenticated access is restricted solely to anonymous guest-default workspace
  if (reqId && reqId !== 'guest-default') {
    return { ok: false, status: 401, error: 'Customer authentication required.' };
  }
  return { ok: true, profileId: 'guest-default', authenticated: false, customerAuth };
}

const ALLOWED_ORDER_STATUSES = new Set([
  'prepared',
  'confirmed',
  'confirmed_cod',
  'processing',
  'packed',
  'out_for_delivery',
  'delivered',
  'completed',
  'cancelled',
]);

function createAdminSession(db, profileId) {
  const token = `adm_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO customer_sessions (token_hash, profile_id, expires_at, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, profileId, expiresAt, now.toISOString(), now.toISOString());
  return { token, tokenHash, expiresAt };
}

function loadAdminCatalogProducts(db, locationId = 'hyd') {
  const products = db.prepare('SELECT * FROM products ORDER BY rowid ASC').all();
  const listingStmt = db.prepare(
    `SELECT vl.*, s.name AS supplier_name, m.hub_name AS market_hub
     FROM vendor_listings vl
     LEFT JOIN suppliers s ON s.id = vl.supplier_id
     LEFT JOIN markets m ON m.id = vl.market_id
     WHERE vl.product_id = ?
     ORDER BY CASE WHEN vl.market_id = ? THEN 0 ELSE 1 END, vl.selling_price ASC`
  );

  return products.map((p) => {
    const listings = listingStmt.all(p.id, locationId);
    const primary = listings[0] || null;
    const stock = primary ? Number(primary.stock_quantity || 0) : 0;
    const availability = primary
      ? primary.is_available === 0 || stock <= 0
        ? 'Out of Stock'
        : stock <= 20
          ? 'Low Stock'
          : primary.availability_status || 'In Stock'
      : 'Out of Stock';

    return {
      id: p.id,
      name: p.name,
      title: p.title,
      variety: p.variety || '',
      originRegion: p.origin_region || '',
      category: p.category,
      group: p.category === 'Vegetables' ? 'Vegetables' : 'Fruits',
      subcategory: p.subcategory,
      description: p.description || '',
      price: primary ? Number(primary.selling_price) : 0,
      originalPrice: primary && primary.original_price ? Number(primary.original_price) : primary ? Number(primary.selling_price) : 0,
      unit: primary ? primary.unit : '/ kg',
      stock,
      lowStockThreshold: 20,
      availability,
      assetKey: p.asset_key || null,
      imageUrl: p.image_url || null,
      image: p.image_url
        ? p.image_url
        : p.asset_key
          ? `/assets/${p.asset_key}.png`
          : '/assets/fruits/apples.png',
      market: primary?.market_hub || 'All Fresh.in Hubs',
      locationId: primary?.market_id || locationId,
      supplier: primary?.supplier_name || 'Fresh.in Regional Partner',
      dataSource: primary?.data_source || 'sample_seed',
      updatedAt: primary?.updated_at || p.updated_at,
      listingCount: listings.length,
    };
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, apikey, x-api-key, x-customer-token, x-admin-token',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5e6) {
        req.destroy();
        reject(new Error('Request payload exceeds 5MB limit'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function matchesQueryStem(rowText, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const text = rowText.toLowerCase();
  if (text.includes(q)) return true;

  if (q.endsWith('ies') && q.length > 4 && text.includes(`${q.slice(0, -3)}y`)) return true;
  if (q.endsWith('oes') && q.length > 4 && text.includes(q.slice(0, -2))) return true;
  if (q.endsWith('y') && q.length > 3 && text.includes(`${q.slice(0, -1)}ies`)) return true;
  if (q.endsWith('s') && !q.endsWith('ies') && q.length > 3 && text.includes(q.slice(0, -1))) {
    return true;
  }
  return false;
}

function matchesCategoryFilter(product, categoryParam) {
  const cat = String(categoryParam || '').trim();
  if (!cat || cat === 'All Products') return true;
  switch (cat) {
    case 'Seasonal Fruits':
      return product.category === 'Fruits' && Boolean(product.isSeasonal);
    case 'Organic Fruits':
      return product.category === 'Fruits' && Boolean(product.isOrganic);
    case 'Imported Fruits':
      return (
        product.category === 'Fruits' &&
        (Boolean(product.isImported) ||
          product.extraSubcategories.includes('Imported Fruits') ||
          product.tags.includes('Imported Fruits'))
      );
    case 'Organic Vegetables':
      return product.category === 'Vegetables' && Boolean(product.isOrganic);
    case 'Seasonal Vegetables':
      return product.category === 'Vegetables' && Boolean(product.isSeasonal);
    case 'Best Sellers & Offers':
      return Boolean(product.isBestSeller || product.discount);
    default:
      return (
        product.subcategory === cat ||
        product.category === cat ||
        product.extraSubcategories.includes(cat) ||
        product.tags.includes(cat)
      );
  }
}

function formatCatalogProducts(db, { locationId = 'hyd', q = '', category = '', supplier = '' }) {
  const rows = db
    .prepare(
      `
      SELECT
        p.*,
        vl.id AS listing_id,
        vl.supplier_id,
        vl.market_id,
        vl.selling_price,
        vl.original_price,
        vl.unit,
        vl.discount_label,
        vl.stock_quantity,
        vl.availability_status,
        vl.is_available,
        vl.seasonal_note,
        vl.data_source,
        vl.updated_at AS listing_updated_at,
        s.name AS supplier_name,
        m.label AS market_label,
        m.hub_name AS market_hub
      FROM products p
      INNER JOIN vendor_listings vl ON vl.product_id = p.id
      INNER JOIN suppliers s ON s.id = vl.supplier_id
      INNER JOIN markets m ON m.id = vl.market_id
      WHERE vl.market_id = ? AND vl.is_available = 1 AND vl.stock_quantity > 0
      ORDER BY p.rowid ASC, vl.selling_price ASC
    `
    )
    .all(locationId);

  const grouped = new Map();

  for (const row of rows) {
    const offer = {
      listingId: row.listing_id,
      supplierId: row.supplier_id,
      supplier: row.supplier_name,
      sellingPrice: row.selling_price,
      price: `₹${Math.round(row.selling_price)}`,
      originalPrice: row.original_price ? `₹${Math.round(row.original_price)}` : null,
      unit: row.unit,
      discount: row.discount_label,
      stockQuantity: row.stock_quantity,
      availability: row.availability_status,
      seasonalNote: row.seasonal_note,
      dataSource: row.data_source,
      updatedAt: row.listing_updated_at,
    };

    if (!grouped.has(row.id)) {
      let extraSubs = [];
      let tags = [];
      try {
        extraSubs = JSON.parse(row.extra_subcategories_json || '[]');
        tags = JSON.parse(row.tags_json || '[]');
      } catch {
        extraSubs = [];
        tags = [];
      }

      grouped.set(row.id, {
        id: row.id,
        name: row.name,
        title: row.title,
        variety: row.variety || null,
        originRegion: row.origin_region || null,
        category: row.category,
        subcategory: row.subcategory,
        extraSubcategories: extraSubs,
        tags,
        assetKey: row.asset_key || null,
        imageUrl: row.image_url || null,
        description: row.description || '',
        rating: row.rating || null,
        reviews: row.reviews || null,
        isFeatured: Boolean(row.is_featured),
        isDeal: Boolean(row.is_deal),
        isOrganic: Boolean(row.is_organic),
        isSeasonal: Boolean(row.is_seasonal),
        isBestSeller: Boolean(row.is_best_seller),
        isImported: Boolean(row.is_imported),
        locationId: row.market_id,
        marketName: row.market_hub,
        marketLabel: row.market_label,
        isAvailableInLocation: true,
        listingId: offer.listingId,
        supplierId: offer.supplierId,
        supplier: offer.supplier,
        sellingPrice: offer.sellingPrice,
        price: offer.price,
        originalPrice: offer.originalPrice,
        unit: offer.unit,
        discount: offer.discount,
        stockQuantity: offer.stockQuantity,
        availability: offer.availability,
        dataSource: offer.dataSource,
        updatedAt: offer.updatedAt,
        vendors: [offer],
      });
    } else {
      grouped.get(row.id).vendors.push(offer);
    }
  }

  let list = Array.from(grouped.values());

  if (category) {
    list = list.filter((p) => matchesCategoryFilter(p, category));
  }

  if (supplier) {
    const supLow = supplier.trim().toLowerCase();
    list = list.filter((p) =>
      p.vendors.some(
        (v) =>
          v.supplierId.toLowerCase() === supLow ||
          v.supplier.toLowerCase().includes(supLow)
      )
    );
  }

  if (q) {
    list = list.filter((p) => {
      const vendorNames = p.vendors.map((v) => v.supplier).join(' ');
      const searchable = [
        p.name,
        p.variety,
        p.originRegion,
        p.category,
        p.subcategory,
        p.marketLabel,
        p.marketName,
        p.description,
        vendorNames,
        ...p.tags,
      ]
        .filter(Boolean)
        .join(' ');
      return matchesQueryStem(searchable, q);
    });
  }

  return list;
}

function createCatalogServer(dbPath) {
  const db = initDatabase(dbPath);
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      return sendJson(res, 204, {});
    }

    const parsedUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = parsedUrl.pathname;

    // Public read endpoints optional client key check
    if (req.method === 'GET' && !checkPublicClientKey(req)) {
      return sendJson(res, 401, { error: 'Invalid or missing client API key.' });
    }

    // Serve uploaded product images
    if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
      const safeName = path.basename(pathname.slice('/uploads/'.length));
      const fullPath = path.join(UPLOADS_DIR, safeName);
      if (!fs.existsSync(fullPath)) {
        return sendJson(res, 404, { error: 'Image not found' });
      }
      const ext = path.extname(safeName).toLowerCase();
      const mime =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';
      res.writeHead(200, { 'Content-Type': mime, 'Access-Control-Allow-Origin': '*' });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    if (req.method === 'GET' && pathname === '/health') {
      const productsCount = db.prepare('SELECT COUNT(*) c FROM products').get().c;
      const suppliersCount = db.prepare('SELECT COUNT(*) c FROM suppliers').get().c;
      const marketsCount = db.prepare('SELECT COUNT(*) c FROM markets WHERE is_active = 1').get().c;
      const listingsCount = db.prepare('SELECT COUNT(*) c FROM vendor_listings WHERE is_available = 1').get().c;
      const liveListings = db
        .prepare("SELECT COUNT(*) c FROM vendor_listings WHERE data_source != 'sample_seed' AND is_available = 1")
        .get().c;

      return sendJson(res, 200, {
        ok: true,
        database: 'sqlite (node:sqlite)',
        productsCount,
        suppliersCount,
        marketsCount,
        listingsCount,
        liveListings,
        supplierFeed: getSupplierFeedStatus(),
        timestamp: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && pathname === '/markets') {
      const markets = db
        .prepare('SELECT id, city, state, label, hub_name AS hubName FROM markets WHERE is_active = 1 ORDER BY rowid ASC')
        .all();
      return sendJson(res, 200, { data: markets });
    }

    if (req.method === 'GET' && pathname === '/categories') {
      const locationId = parsedUrl.searchParams.get('location') || 'hyd';
      const rows = db
        .prepare(
          `
          SELECT p.category, p.subcategory, COUNT(DISTINCT p.id) AS count
          FROM products p
          INNER JOIN vendor_listings vl ON vl.product_id = p.id
          WHERE vl.market_id = ? AND vl.is_available = 1 AND vl.stock_quantity > 0
          GROUP BY p.category, p.subcategory
          ORDER BY p.category ASC, count DESC
        `
        )
        .all(locationId);
      return sendJson(res, 200, { locationId, data: rows });
    }

    if (req.method === 'GET' && pathname === '/products') {
      const locationId = parsedUrl.searchParams.get('location') || 'hyd';
      const q = parsedUrl.searchParams.get('q') || '';
      const category = parsedUrl.searchParams.get('category') || '';
      const supplier = parsedUrl.searchParams.get('supplier') || '';
      const page = Math.max(1, parseInt(parsedUrl.searchParams.get('page') || '1', 10));
      const limit = Math.max(1, parseInt(parsedUrl.searchParams.get('limit') || '5000', 10));

      const matched = formatCatalogProducts(db, { locationId, q, category, supplier });
      const total = matched.length;
      const start = (page - 1) * limit;
      const data = matched.slice(start, start + limit);

      const liveVendorItems = matched.filter((m) =>
        m.vendors.some((v) => v.dataSource !== 'sample_seed')
      ).length;
      const sampleSeedItems = total - liveVendorItems;

      const latestUpdated = matched.reduce(
        (acc, cur) => (cur.updatedAt > acc ? cur.updatedAt : acc),
        ''
      );

      return sendJson(res, 200, {
        data,
        total,
        page,
        limit,
        hasMore: start + data.length < total,
        meta: {
          locationId,
          backendEngine: 'sqlite',
          liveVendorItems,
          sampleSeedItems,
          lastUpdatedAt: latestUpdated || new Date().toISOString(),
        },
      });
    }

    if (req.method === 'GET' && pathname.startsWith('/products/')) {
      const productId = decodeURIComponent(pathname.slice('/products/'.length));
      const locationId = parsedUrl.searchParams.get('location') || 'hyd';
      const items = formatCatalogProducts(db, { locationId }).filter((p) => p.id === productId);
      if (items.length === 0) {
        return sendJson(res, 404, { error: 'Product not found or unavailable in selected market.' });
      }
      return sendJson(res, 200, { data: items[0] });
    }

    // ==================== CUSTOMER PROFILE, ADDRESSES & ORDERS ====================
    if (pathname.startsWith('/profile') || pathname.startsWith('/orders')) {
      if (!checkPublicClientKey(req)) {
        return sendJson(res, 401, { error: 'Invalid or missing client API key.' });
      }
    }

    // ==================== CUSTOMER AUTHENTICATION & SESSIONS ====================
    if (req.method === 'POST' && pathname === '/auth/register') {
      try {
        const body = await readJsonBody(req);
        const fullName = String(body.fullName || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const mobile = String(body.mobile || '').replace(/\s+/g, '');
        const password = String(body.password || '');
        const preferredMarketId = String(body.preferredMarketId || 'hyd').trim() || 'hyd';
        const themePreference = body.themePreference === 'dark' ? 'dark' : 'light';

        if (fullName.length < 2) {
          return sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: 'Please provide a valid email address.' });
        }
        if (!/^[6-9]\d{9}$/.test(mobile)) {
          return sendJson(res, 400, { error: 'Mobile number must be a valid 10-digit Indian mobile number.' });
        }
        if (password.length < 6) {
          return sendJson(res, 400, { error: 'Password must be at least 6 characters long.' });
        }

        const dupEmail = db
          .prepare('SELECT id FROM customer_profiles WHERE LOWER(email) = LOWER(?) AND password_hash IS NOT NULL')
          .get(email);
        if (dupEmail) {
          return sendJson(res, 409, { error: 'An account with this email already exists. Please sign in.' });
        }
        const dupMobile = db
          .prepare('SELECT id FROM customer_profiles WHERE mobile = ? AND password_hash IS NOT NULL')
          .get(mobile);
        if (dupMobile) {
          return sendJson(res, 409, { error: 'An account with this mobile number already exists. Please sign in.' });
        }

        const profileId = `cust-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const { salt, hash } = hashPassword(password);
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO customer_profiles (
            id, full_name, email, mobile, password_hash, password_salt, role,
            theme_preference, preferred_market_id, preferred_payment_method, upi_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'customer', ?, ?, 'UPI', '', ?, ?)`
        ).run(profileId, fullName, email, mobile, hash, salt, themePreference, preferredMarketId, now, now);

        const session = createCustomerSession(db, profileId);
        const bundle = loadCustomerBundle(db, profileId);
        return sendJson(res, 201, {
          data: {
            token: session.token,
            expiresAt: session.expiresAt,
            ...bundle,
          },
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && pathname === '/auth/login') {
      try {
        const body = await readJsonBody(req);
        const identifier = String(body.emailOrMobile || body.identifier || body.email || body.mobile || '').trim();
        const password = String(body.password || '');

        if (!identifier || !password) {
          return sendJson(res, 400, { error: 'Email or mobile and password are required.' });
        }

        const cleanMobile = identifier.replace(/\s+/g, '');
        const userRow = db
          .prepare(
            `SELECT * FROM customer_profiles
             WHERE password_hash IS NOT NULL
               AND (LOWER(email) = LOWER(?) OR mobile = ?)
             LIMIT 1`
          )
          .get(identifier, cleanMobile);

        if (!userRow || !verifyPassword(password, userRow.password_salt, userRow.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid email/mobile or password.' });
        }

        const session = createCustomerSession(db, userRow.id);
        const bundle = loadCustomerBundle(db, userRow.id);
        return sendJson(res, 200, {
          data: {
            token: session.token,
            expiresAt: session.expiresAt,
            ...bundle,
          },
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'GET' && pathname === '/auth/me') {
      const customerAuth = resolveCustomerAuth(req, db);
      if (!customerAuth.authenticated) {
        return sendJson(res, 401, {
          error: customerAuth.expired ? 'Session expired. Please sign in again.' : 'Not authenticated.',
        });
      }
      const bundle = loadCustomerBundle(db, customerAuth.profileId);
      if (!bundle.profile) {
        return sendJson(res, 404, { error: 'Customer profile not found.' });
      }
      return sendJson(res, 200, { data: bundle });
    }

    if (req.method === 'POST' && pathname === '/auth/logout') {
      const token = extractCustomerToken(req);
      let revoked = false;
      if (token) {
        const result = db
          .prepare('DELETE FROM customer_sessions WHERE token_hash = ?')
          .run(hashSessionToken(token));
        revoked = result.changes > 0;
      }
      return sendJson(res, 200, { loggedOut: true, revoked, timestamp: new Date().toISOString() });
    }

    if (req.method === 'GET' && pathname === '/profile') {
      const access = resolveEffectiveProfileId(req, db, parsedUrl.searchParams.get('profileId'));
      if (!access.ok) return sendJson(res, access.status, { error: access.error });
      const bundle = loadCustomerBundle(db, access.profileId);
      return sendJson(res, 200, { data: bundle });
    }

    if ((req.method === 'PUT' || req.method === 'PATCH') && pathname === '/profile') {
      try {
        const body = await readJsonBody(req);
        const access = resolveEffectiveProfileId(req, db, body.id || body.profileId);
        if (!access.ok) return sendJson(res, access.status, { error: access.error });
        const profileId = access.profileId;

        const existing = db.prepare('SELECT * FROM customer_profiles WHERE id = ?').get(profileId);
        const fullName = String(body.fullName !== undefined ? body.fullName : existing?.full_name || 'Fresh.in Customer').trim();
        const email = String(body.email !== undefined ? body.email : existing?.email || '').trim().toLowerCase();
        const mobile = String(body.mobile !== undefined ? body.mobile : existing?.mobile || '').replace(/\s+/g, '');
        const preferredMarketId = String(body.preferredMarketId || existing?.preferred_market_id || 'hyd').trim();
        const preferredPaymentMethod = String(body.preferredPaymentMethod || existing?.preferred_payment_method || 'UPI').trim();
        const themePreference = body.themePreference !== undefined
          ? (body.themePreference === 'dark' ? 'dark' : 'light')
          : (existing?.theme_preference === 'dark' ? 'dark' : 'light');
        const upiId = String(body.upiId !== undefined ? body.upiId : existing?.upi_id || '').trim();

        if (fullName.length < 2) return sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: 'Please provide a valid email address.' });
        }
        if (mobile && !/^[6-9]\d{9}$/.test(mobile)) {
          return sendJson(res, 400, { error: 'Mobile number must be a valid 10-digit Indian mobile number.' });
        }
        if (!['UPI', 'Card', 'Cash on Delivery'].includes(preferredPaymentMethod)) {
          return sendJson(res, 400, { error: 'Invalid payment method preference.' });
        }
        if (upiId && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
          return sendJson(res, 400, { error: 'Please provide a valid UPI ID (e.g. name@upi).' });
        }

        if (email && existing?.password_hash) {
          const dupEmail = db
            .prepare('SELECT id FROM customer_profiles WHERE LOWER(email) = LOWER(?) AND id != ? AND password_hash IS NOT NULL')
            .get(email, profileId);
          if (dupEmail) {
            return sendJson(res, 409, { error: 'Another account already uses that email address.' });
          }
        }

        const now = new Date().toISOString();
        db.prepare(
          `
          INSERT INTO customer_profiles (
            id, full_name, email, mobile, role, theme_preference,
            preferred_market_id, preferred_payment_method, upi_id, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            full_name = excluded.full_name,
            email = excluded.email,
            mobile = excluded.mobile,
            theme_preference = excluded.theme_preference,
            preferred_market_id = excluded.preferred_market_id,
            preferred_payment_method = excluded.preferred_payment_method,
            upi_id = excluded.upi_id,
            updated_at = excluded.updated_at
        `
        ).run(
          profileId,
          fullName,
          email,
          mobile,
          existing?.role || 'customer',
          themePreference,
          preferredMarketId,
          preferredPaymentMethod,
          upiId,
          existing?.created_at || now,
          now
        );

        const updatedRow = db.prepare('SELECT * FROM customer_profiles WHERE id = ?').get(profileId);
        return sendJson(res, 200, {
          data: mapProfileRow(updatedRow),
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && pathname === '/profile/addresses') {
      try {
        const body = await readJsonBody(req);
        const access = resolveEffectiveProfileId(req, db, body.profileId);
        if (!access.ok) return sendJson(res, access.status, { error: access.error });
        const profileId = access.profileId;

        const fullName = String(body.fullName || '').trim();
        const mobileNumber = String(body.mobileNumber || '').replace(/\s+/g, '');
        const houseNo = String(body.houseNo || '').trim();
        const streetArea = String(body.streetArea || '').trim();
        const city = String(body.city || '').trim();
        const state = String(body.state || '').trim();
        const pinCode = String(body.pinCode || '').trim();

        if (fullName.length < 2 || !/^[6-9]\d{9}$/.test(mobileNumber) || !houseNo || streetArea.length < 3 || !city || !state || !/^\d{6}$/.test(pinCode)) {
          return sendJson(res, 400, { error: 'All required delivery address fields (name, 10-digit mobile, house, street, city, state, 6-digit PIN) must be valid.' });
        }

        const now = new Date().toISOString();
        const addrId = body.id ? String(body.id).trim() : `addr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
        const label = String(body.label || 'Home').trim();
        let makeDefault = 0;

        db.exec('BEGIN IMMEDIATE;');
        try {
          db.prepare(
            `INSERT OR IGNORE INTO customer_profiles (id, full_name, preferred_market_id, preferred_payment_method, created_at, updated_at)
             VALUES (?, ?, 'hyd', 'UPI', ?, ?)`
          ).run(profileId, fullName, now, now);

          const existingCount = db.prepare('SELECT COUNT(*) c FROM customer_addresses WHERE profile_id = ?').get(profileId).c;
          makeDefault = body.isDefault === true || existingCount === 0 ? 1 : 0;
          if (makeDefault === 1) {
            db.prepare('UPDATE customer_addresses SET is_default = 0 WHERE profile_id = ?').run(profileId);
          }

          db.prepare(
            `INSERT INTO customer_addresses (
              id, profile_id, label, full_name, mobile_number, house_no, street_area,
              city, state, pin_code, instructions, is_default, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            addrId,
            profileId,
            label,
            fullName,
            mobileNumber,
            houseNo,
            streetArea,
            city,
            state,
            pinCode,
            String(body.instructions || '').trim(),
            makeDefault,
            now,
            now
          );
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        return sendJson(res, 201, {
          data: {
            id: addrId,
            profileId,
            label,
            fullName,
            mobileNumber,
            houseNo,
            streetArea,
            city,
            state,
            pinCode,
            instructions: String(body.instructions || '').trim(),
            isDefault: Boolean(makeDefault),
            createdAt: now,
            updatedAt: now,
          },
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'PATCH' && pathname.startsWith('/profile/addresses/')) {
      const addrId = decodeURIComponent(pathname.slice('/profile/addresses/'.length));
      try {
        const existing = db.prepare('SELECT * FROM customer_addresses WHERE id = ?').get(addrId);
        if (!existing) return sendJson(res, 404, { error: 'Saved address not found.' });
        const access = resolveEffectiveProfileId(req, db, existing.profile_id);
        if (!access.ok) return sendJson(res, access.status, { error: access.error });
        if (existing.profile_id !== access.profileId) {
          return sendJson(res, 403, { error: 'Forbidden: cannot modify another customer address.' });
        }

        const body = await readJsonBody(req);
        const now = new Date().toISOString();

        const nextFullName = String(body.fullName !== undefined ? body.fullName : existing.full_name).trim();
        const nextMobile = String(body.mobileNumber !== undefined ? body.mobileNumber : existing.mobile_number).replace(/\s+/g, '');
        const nextHouse = String(body.houseNo !== undefined ? body.houseNo : existing.house_no).trim();
        const nextStreet = String(body.streetArea !== undefined ? body.streetArea : existing.street_area).trim();
        const nextCity = String(body.city !== undefined ? body.city : existing.city).trim();
        const nextState = String(body.state !== undefined ? body.state : existing.state).trim();
        const nextPin = String(body.pinCode !== undefined ? body.pinCode : existing.pin_code).trim();

        if (nextFullName.length < 2 || !/^[6-9]\d{9}$/.test(nextMobile) || !nextHouse || nextStreet.length < 3 || !nextCity || !nextState || !/^\d{6}$/.test(nextPin)) {
          return sendJson(res, 400, { error: 'Invalid address fields provided.' });
        }

        db.exec('BEGIN IMMEDIATE;');
        try {
          const nextDefault = body.isDefault !== undefined ? (body.isDefault ? 1 : 0) : existing.is_default;
          if (nextDefault === 1) {
            db.prepare('UPDATE customer_addresses SET is_default = 0 WHERE profile_id = ?').run(existing.profile_id);
          }
          db.prepare(
            `UPDATE customer_addresses SET
              label = ?, full_name = ?, mobile_number = ?, house_no = ?, street_area = ?,
              city = ?, state = ?, pin_code = ?, instructions = ?, is_default = ?, updated_at = ?
            WHERE id = ?`
          ).run(
            String(body.label !== undefined ? body.label : existing.label).trim(),
            nextFullName,
            nextMobile,
            nextHouse,
            nextStreet,
            nextCity,
            nextState,
            nextPin,
            String(body.instructions !== undefined ? body.instructions : existing.instructions || '').trim(),
            nextDefault,
            now,
            addrId
          );
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        const updatedRow = db.prepare('SELECT * FROM customer_addresses WHERE id = ?').get(addrId);
        return sendJson(res, 200, { data: mapAddressRow(updatedRow) });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'DELETE' && pathname.startsWith('/profile/addresses/')) {
      const addrId = decodeURIComponent(pathname.slice('/profile/addresses/'.length));
      const existing = db.prepare('SELECT * FROM customer_addresses WHERE id = ?').get(addrId);
      if (!existing) return sendJson(res, 404, { error: 'Saved address not found.' });
      const access = resolveEffectiveProfileId(req, db, existing.profile_id);
      if (!access.ok) return sendJson(res, access.status, { error: access.error });
      if (existing.profile_id !== access.profileId) {
        return sendJson(res, 403, { error: 'Forbidden: cannot delete another customer address.' });
      }

      db.prepare('DELETE FROM customer_addresses WHERE id = ?').run(addrId);
      if (existing.is_default) {
        const nextFirst = db.prepare('SELECT id FROM customer_addresses WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 1').get(existing.profile_id);
        if (nextFirst) {
          db.prepare('UPDATE customer_addresses SET is_default = 1 WHERE id = ?').run(nextFirst.id);
        }
      }
      return sendJson(res, 200, { deleted: true, id: addrId });
    }

    if (req.method === 'GET' && pathname === '/orders') {
      const access = resolveEffectiveProfileId(req, db, parsedUrl.searchParams.get('profileId'));
      if (!access.ok) return sendJson(res, access.status, { error: access.error });
      const orders = db
        .prepare('SELECT * FROM customer_orders WHERE profile_id = ? ORDER BY created_at DESC')
        .all(access.profileId)
        .map(mapOrderRow);
      return sendJson(res, 200, { data: orders });
    }

    if (req.method === 'POST' && pathname === '/orders/prepare') {
      try {
        const body = await readJsonBody(req);
        const access = resolveEffectiveProfileId(req, db, body.profileId);
        if (!access.ok) return sendJson(res, access.status, { error: access.error });
        const profileId = access.profileId;

        const marketId = String(body.marketId || 'hyd').trim();
        if (!body.address || !Array.isArray(body.items) || body.items.length === 0) {
          return sendJson(res, 400, { error: 'Address and at least one cart item are required.' });
        }
        const now = new Date().toISOString();
        const orderId = `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
        const paymentMethod = String(body.paymentMethod || 'UPI');
        const isCod = paymentMethod === 'Cash on Delivery';

        db.prepare(
          `INSERT OR IGNORE INTO customer_profiles (id, full_name, preferred_market_id, preferred_payment_method, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(profileId, body.address.fullName || 'Fresh.in Customer', marketId, paymentMethod, now, now);

        const initialOrderStatus = isCod ? 'confirmed' : 'prepared';
        const initialPaymentStatus = isCod ? 'cod_pending' : 'pending_gateway';

        db.prepare(
          `INSERT INTO customer_orders (
            id, profile_id, market_id, address_snapshot_json, items_json,
            subtotal, delivery_fee, coupon_code, coupon_discount, total_payable,
            payment_method, payment_status, order_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          orderId,
          profileId,
          marketId,
          JSON.stringify(body.address),
          JSON.stringify(body.items),
          Number(body.subtotal || 0),
          Number(body.deliveryFee || 0),
          body.couponCode || null,
          Number(body.couponDiscount || 0),
          Number(body.totalPayable || 0),
          paymentMethod,
          initialPaymentStatus,
          initialOrderStatus,
          now
        );

        const createdRow = db.prepare('SELECT * FROM customer_orders WHERE id = ?').get(orderId);
        return sendJson(res, 201, {
          data: mapOrderRow(createdRow),
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && pathname === '/profile/logout') {
      const token = extractCustomerToken(req);
      let revoked = false;
      if (token) {
        const result = db
          .prepare('DELETE FROM customer_sessions WHERE token_hash = ?')
          .run(hashSessionToken(token));
        revoked = result.changes > 0;
      }
      return sendJson(res, 200, { loggedOut: true, revoked, timestamp: new Date().toISOString() });
    }

    if (req.method === 'POST' && pathname === '/admin/auth/login') {
      try {
        const body = await readJsonBody(req);
        const adminKeyInput = String(body.adminKey || '').trim();
        const configuredAdminKey = (process.env.CATALOG_ADMIN_KEY || '').trim();

        if (adminKeyInput) {
          if (!configuredAdminKey || !safeCompare(adminKeyInput, configuredAdminKey)) {
            return sendJson(res, 401, { error: 'Invalid Admin API Key.' });
          }
          const now = new Date().toISOString();
          const adminId = 'admin-key-session';
          db.prepare(
            `INSERT OR IGNORE INTO customer_profiles (
              id, full_name, email, mobile, role, theme_preference, preferred_market_id,
              preferred_payment_method, upi_id, created_at, updated_at
            ) VALUES (?, 'Fresh.in Administrator', 'admin@fresh.in', '', 'admin', 'light', 'hyd', 'UPI', '', ?, ?)`
          ).run(adminId, now, now);
          const session = createAdminSession(db, adminId);
          return sendJson(res, 200, {
            data: {
              token: session.token,
              expiresAt: session.expiresAt,
              profile: {
                id: adminId,
                fullName: 'Fresh.in Administrator',
                email: 'admin@fresh.in',
                role: 'Marketplace Operations Admin',
                marketHub: 'All Fresh.in Hubs (National)',
              },
            },
          });
        }

        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !password) {
          return sendJson(res, 400, { error: 'Admin email and password are required.' });
        }

        const adminRow = db
          .prepare(
            `SELECT * FROM customer_profiles
             WHERE role = 'admin' AND password_hash IS NOT NULL AND LOWER(email) = LOWER(?)
             LIMIT 1`
          )
          .get(email);

        if (!adminRow || !verifyPassword(password, adminRow.password_salt, adminRow.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid admin email or password.' });
        }

        const session = createAdminSession(db, adminRow.id);
        return sendJson(res, 200, {
          data: {
            token: session.token,
            expiresAt: session.expiresAt,
            profile: {
              id: adminRow.id,
              fullName: adminRow.full_name,
              email: adminRow.email,
              mobile: adminRow.mobile || '',
              role: 'Marketplace Operations Admin',
              marketHub: 'All Fresh.in Hubs (National)',
            },
          },
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'GET' && pathname === '/admin/auth/me') {
      const adminAuth = authenticatePrivilegedRequest(req, db);
      if (!adminAuth.ok || adminAuth.role !== 'admin') {
        return sendJson(res, adminAuth.status || 401, { error: adminAuth.error || 'Admin authentication required.' });
      }
      return sendJson(res, 200, {
        data: {
          authenticated: true,
          profile: {
            id: adminAuth.profileId || 'admin-key',
            fullName: adminAuth.adminName || 'Fresh.in Administrator',
            email: adminAuth.adminEmail || 'admin@fresh.in',
            role: 'Marketplace Operations Admin',
            marketHub: 'All Fresh.in Hubs (National)',
          },
        },
      });
    }

    if (req.method === 'POST' && pathname === '/admin/auth/logout') {
      const header = String(req.headers.authorization || '').trim();
      const token = String(req.headers['x-admin-token'] || (header.startsWith('Bearer ') ? header.slice(7).trim() : '')).trim();
      if (token && token.startsWith('adm_')) {
        db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(hashSessionToken(token));
      }
      return sendJson(res, 200, { loggedOut: true });
    }

    // ==================== PRIVILEGED ADMIN / VENDOR ENDPOINTS ====================
    const auth = authenticatePrivilegedRequest(req, db);
    if (!auth.ok) {
      return sendJson(res, auth.status, { error: auth.error });
    }

    // Admin Portal Unified Read & Write Endpoints
    if (req.method === 'GET' && pathname === '/admin/products') {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      const locationId = parsedUrl.searchParams.get('location') || 'hyd';
      const items = loadAdminCatalogProducts(db, locationId);
      return sendJson(res, 200, { data: items, total: items.length, locationId });
    }

    if (req.method === 'GET' && pathname === '/admin/orders') {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      const rows = db
        .prepare(
          `SELECT o.*, p.full_name AS customer_name, p.mobile AS customer_mobile
           FROM customer_orders o
           LEFT JOIN customer_profiles p ON p.id = o.profile_id
           ORDER BY o.created_at DESC`
        )
        .all();
      const orders = rows.map((o) => {
        const addr = JSON.parse(o.address_snapshot_json || '{}');
        const items = JSON.parse(o.items_json || '[]');
        return {
          id: o.id,
          customerId: o.profile_id,
          customerName: addr.fullName || o.customer_name || 'Customer',
          mobile: addr.mobileNumber || o.customer_mobile || '',
          orderDate: String(o.created_at || '').replace('T', ' ').slice(0, 16),
          items: items.map((i) => ({
            productId: i.id,
            name: i.name || i.title,
            qty: Number(i.quantity || i.qty || 1),
            unit: i.unit || '/ kg',
            price: Number(i.unitPrice || parsePriceNumber(i.price) || 0),
          })),
          totalAmount: Number(o.total_payable || 0),
          paymentMethod: o.payment_method,
          paymentStatus:
            o.payment_status === 'paid'
              ? 'Paid'
              : o.payment_status === 'refunded'
                ? 'Refunded'
                : 'Pending',
          deliveryAddress: [addr.houseNo, addr.streetArea, addr.city, addr.state, addr.pinCode]
            .filter(Boolean)
            .join(', '),
          orderStatus:
            o.order_status === 'confirmed' || o.order_status === 'confirmed_cod'
              ? 'Confirmed'
              : o.order_status === 'out_for_delivery'
                ? 'Out for Delivery'
                : o.order_status === 'prepared'
                  ? 'Pending'
                  : o.order_status.charAt(0).toUpperCase() + o.order_status.slice(1),
          deliveryPartner: 'Unassigned',
          deliveryStatus:
            o.order_status === 'delivered'
              ? 'Delivered at Doorstep'
              : o.order_status === 'out_for_delivery'
                ? 'In Transit'
                : 'Awaiting Dispatch',
          estimatedDelivery: 'Same-Day Slot',
        };
      });
      return sendJson(res, 200, { data: orders });
    }

    if (req.method === 'GET' && pathname === '/admin/customers') {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      const rows = db
        .prepare(
          `SELECT p.id, p.full_name, p.email, p.mobile, p.preferred_market_id, p.created_at, p.updated_at,
                  COUNT(o.id) AS total_orders,
                  COALESCE(SUM(CASE WHEN o.order_status != 'cancelled' THEN o.total_payable ELSE 0 END), 0) AS total_spend
           FROM customer_profiles p
           LEFT JOIN customer_orders o ON o.profile_id = p.id
           WHERE p.role = 'customer'
           GROUP BY p.id
           ORDER BY p.updated_at DESC`
        )
        .all();
      const customers = rows.map((r) => ({
        id: r.id,
        name: r.full_name,
        email: r.email || 'guest@fresh.in',
        mobile: r.mobile || '—',
        registeredAt: String(r.created_at || r.updated_at || '').slice(0, 10),
        city: String(r.preferred_market_id || 'hyd').toUpperCase(),
        totalOrders: Number(r.total_orders || 0),
        totalSpend: Number(r.total_spend || 0),
        status: 'Active',
        recentAction: `${Number(r.total_orders || 0)} order(s) recorded`,
      }));
      return sendJson(res, 200, { data: customers });
    }

    if (req.method === 'POST' && pathname === '/admin/products') {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      try {
        const body = await readJsonBody(req);
        const cleanCategory = VALID_CATEGORIES.has(body.category)
          ? body.category
          : body.group === 'Vegetables'
            ? 'Vegetables'
            : 'Fruits';
        const now = new Date().toISOString();
        const productId = body.id ? String(body.id).trim() : `prd-${Date.now()}`;
        const priceNum = parsePriceNumber(body.sellingPrice ?? body.price);
        const origNum = body.originalPrice ? parsePriceNumber(body.originalPrice) : null;
        const stockQty = Number(body.stockQuantity ?? body.stock ?? 40);
        if (!body.name || String(body.name).trim().length < 2) {
          return sendJson(res, 400, { error: 'Product name must be at least 2 characters.' });
        }
        if (priceNum <= 0) {
          return sendJson(res, 400, { error: 'Product price must be greater than ₹0.' });
        }
        if (!Number.isInteger(stockQty) || stockQty < 0) {
          return sendJson(res, 400, { error: 'Stock quantity must be a non-negative integer.' });
        }

        const subcat = String(body.subcategory || body.category || (cleanCategory === 'Vegetables' ? 'Fresh Vegetables' : 'Fresh Fruits')).trim();
        const unitLabel = String(body.unit || '/ kg').trim();
        const formattedUnit = unitLabel.startsWith('/') ? unitLabel : `/ ${unitLabel}`;
        const supplierId = 'sup-fresh-in-direct';
        const supplierName = String(body.supplier || 'Fresh.in Farm Direct').trim();

        db.exec('BEGIN IMMEDIATE;');
        try {
          db.prepare(
            `INSERT INTO products (
              id, name, title, variety, origin_region, category, subcategory,
              extra_subcategories_json, tags_json, asset_key, image_url, description,
              is_featured, is_deal, is_organic, is_seasonal, is_best_seller, is_imported,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, 1, 0, 0, 0, 0, 0, ?, ?)`
          ).run(
            productId,
            String(body.name).trim(),
            String(body.title || body.name).trim(),
            String(body.variety || '').trim(),
            body.originRegion || 'Regional Hub',
            cleanCategory,
            subcat,
            JSON.stringify([subcat]),
            body.assetKey || null,
            body.imageUrl || (typeof body.image === 'string' && !body.image.startsWith('/assets/') ? body.image : null),
            String(body.description || 'Farm-sourced fresh produce.').trim(),
            now,
            now
          );

          db.prepare(
            `INSERT OR IGNORE INTO suppliers (id, name, region, source_type, verified, created_at)
             VALUES (?, ?, 'National', 'manual_admin', 1, ?)`
          ).run(supplierId, supplierName, now);

          const marketIds = db.prepare('SELECT id FROM markets WHERE is_active = 1').all().map((m) => m.id);
          for (const mId of marketIds) {
            db.prepare(
              `INSERT INTO vendor_listings (
                id, product_id, supplier_id, market_id, selling_price, original_price,
                unit, discount_label, stock_quantity, availability_status, is_available,
                seasonal_note, data_source, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'Year-Round', 'admin_api', ?)`
            ).run(
              `lst-${productId}-${mId}-${supplierId}`,
              productId,
              supplierId,
              mId,
              priceNum,
              origNum && origNum > priceNum ? origNum : null,
              formattedUnit,
              stockQty,
              stockQty === 0 ? 'Out of Stock' : stockQty <= 20 ? 'Low Stock' : 'In Stock',
              stockQty > 0 ? 1 : 0,
              now
            );
          }
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        const created = loadAdminCatalogProducts(db).find((item) => item.id === productId);
        return sendJson(res, 201, { data: created });
      } catch (err) {
        const status = String(err.message).includes('UNIQUE') ? 409 : 400;
        return sendJson(res, status, { error: err.message });
      }
    }

    if ((req.method === 'PUT' || req.method === 'PATCH') && pathname.startsWith('/admin/products/')) {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      const productId = decodeURIComponent(pathname.slice('/admin/products/'.length));
      try {
        const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
        if (!existing) return sendJson(res, 404, { error: 'Product not found.' });

        const body = await readJsonBody(req);
        const now = new Date().toISOString();
        const nextCategory = body.category && VALID_CATEGORIES.has(body.category)
          ? body.category
          : existing.category;
        const nextSubcategory = body.subcategory
          ? String(body.subcategory).trim()
          : existing.subcategory;

        const hasPrice = body.sellingPrice !== undefined || body.price !== undefined;
        const nextPrice = hasPrice ? parsePriceNumber(body.sellingPrice ?? body.price) : null;
        if (hasPrice && (!Number.isFinite(nextPrice) || nextPrice <= 0)) {
          return sendJson(res, 400, { error: 'sellingPrice / price must be greater than ₹0.' });
        }

        const hasOrig = body.originalPrice !== undefined;
        const nextOrig = hasOrig
          ? body.originalPrice === null || body.originalPrice === ''
            ? null
            : parsePriceNumber(body.originalPrice)
          : undefined;
        if (hasOrig && nextOrig !== null && nextOrig <= 0) {
          return sendJson(res, 400, { error: 'originalPrice must be greater than ₹0.' });
        }

        const hasStock = body.stockQuantity !== undefined || body.stock !== undefined;
        const nextStock = hasStock ? Number(body.stockQuantity ?? body.stock) : null;
        if (hasStock && (!Number.isInteger(nextStock) || nextStock < 0)) {
          return sendJson(res, 400, { error: 'stockQuantity must be a non-negative integer.' });
        }

        const nextUnitRaw = body.unit !== undefined ? String(body.unit).trim() : null;
        const nextUnit = nextUnitRaw
          ? nextUnitRaw.startsWith('/')
            ? nextUnitRaw
            : `/ ${nextUnitRaw}`
          : null;

        let nextImageUrl = existing.image_url;
        if (body.imageUrl !== undefined) {
          nextImageUrl = body.imageUrl;
        } else if (typeof body.image === 'string' && body.image && !body.image.startsWith('/assets/')) {
          nextImageUrl = body.image;
        }

        db.exec('BEGIN IMMEDIATE;');
        try {
          db.prepare(
            `UPDATE products SET
              name = ?, title = ?, description = ?, category = ?, subcategory = ?,
              image_url = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            body.name !== undefined ? String(body.name).trim() : existing.name,
            body.title !== undefined
              ? String(body.title).trim()
              : body.name !== undefined
                ? String(body.name).trim()
                : existing.title,
            body.description !== undefined ? String(body.description).trim() : existing.description,
            nextCategory,
            nextSubcategory,
            nextImageUrl,
            now,
            productId
          );

          const targetMarketId = body.marketId && body.marketId !== 'all' ? String(body.marketId).trim() : null;
          const listings = targetMarketId
            ? db.prepare('SELECT * FROM vendor_listings WHERE product_id = ? AND market_id = ?').all(productId, targetMarketId)
            : db.prepare('SELECT * FROM vendor_listings WHERE product_id = ?').all(productId);

          for (const lst of listings) {
            const finalPrice = nextPrice !== null ? nextPrice : lst.selling_price;
            const finalOrig = nextOrig !== undefined ? (nextOrig && nextOrig > finalPrice ? nextOrig : null) : lst.original_price;
            const finalStock = nextStock !== null ? nextStock : lst.stock_quantity;
            const finalUnit = nextUnit || lst.unit;
            const finalAvailable = body.availability === 'Out of Stock' || finalStock === 0 ? 0 : 1;
            const finalStatus =
              body.availability && ['In Stock', 'Low Stock', 'Out of Stock'].includes(body.availability)
                ? finalStock === 0
                  ? 'Out of Stock'
                  : body.availability
                : finalStock === 0
                  ? 'Out of Stock'
                  : finalStock <= 20
                    ? 'Low Stock'
                    : 'In Stock';

            db.prepare(
              `UPDATE vendor_listings SET
                selling_price = ?, original_price = ?, unit = ?, stock_quantity = ?,
                availability_status = ?, is_available = ?, data_source = 'admin_api', updated_at = ?
               WHERE id = ?`
            ).run(finalPrice, finalOrig, finalUnit, finalStock, finalStatus, finalAvailable, now, lst.id);
          }

          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        const updatedItem = loadAdminCatalogProducts(db, body.locationId || 'hyd').find(
          (item) => item.id === productId
        );
        return sendJson(res, 200, { data: updatedItem });
      } catch (err) {
        const status = String(err.message).includes('UNIQUE') ? 409 : 400;
        return sendJson(res, status, { error: err.message });
      }
    }

    if (req.method === 'DELETE' && pathname.startsWith('/admin/products/')) {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required.' });
      }
      const productId = decodeURIComponent(pathname.slice('/admin/products/'.length));
      const info = db.prepare('DELETE FROM products WHERE id = ?').run(productId);
      if (info.changes === 0) return sendJson(res, 404, { error: 'Product not found.' });
      return sendJson(res, 200, { deleted: true, id: productId });
    }

    // PATCH /orders/:id/status (admin order lifecycle transition for fulfillment)
    if (req.method === 'PATCH' && pathname.startsWith('/orders/') && pathname.endsWith('/status')) {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required to update order status.' });
      }
      const orderId = decodeURIComponent(
        pathname.slice('/orders/'.length, pathname.length - '/status'.length)
      );
      try {
        const body = await readJsonBody(req);
        const nextStatus = String(body.orderStatus || '').trim();
        if (!ALLOWED_ORDER_STATUSES.has(nextStatus)) {
          return sendJson(res, 400, { error: 'Unsupported orderStatus value.' });
        }
        const existing = db.prepare('SELECT * FROM customer_orders WHERE id = ?').get(orderId);
        if (!existing) return sendJson(res, 404, { error: 'Order not found.' });

        const nextPaymentStatus = body.paymentStatus
          ? String(body.paymentStatus).trim()
          : nextStatus === 'delivered' || nextStatus === 'completed'
            ? 'paid'
            : existing.payment_status;
        db.prepare('UPDATE customer_orders SET order_status = ?, payment_status = ? WHERE id = ?').run(
          nextStatus,
          nextPaymentStatus,
          orderId
        );
        const updated = db.prepare('SELECT * FROM customer_orders WHERE id = ?').get(orderId);
        return sendJson(res, 200, { data: mapOrderRow(updated) });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // POST /markets (admin only)
    if (req.method === 'POST' && pathname === '/markets') {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required to create markets.' });
      }
      try {
        const body = await readJsonBody(req);
        if (!body.id || !body.city || !body.state || !body.hubName) {
          return sendJson(res, 400, { error: 'id, city, state, and hubName are required.' });
        }
        const label = body.label || `${body.city.trim()}, ${body.state.trim()}`;
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO markets (id, city, state, label, hub_name, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
        ).run(String(body.id).trim().toLowerCase(), body.city.trim(), body.state.trim(), label, body.hubName.trim(), now);
        return sendJson(res, 201, {
          data: { id: String(body.id).trim().toLowerCase(), city: body.city.trim(), state: body.state.trim(), label, hubName: body.hubName.trim() },
        });
      } catch (err) {
        const status = String(err.message).includes('UNIQUE') ? 409 : 400;
        return sendJson(res, status, { error: err.message });
      }
    }

    // POST /images/upload (admin or vendor)
    if (req.method === 'POST' && pathname === '/images/upload') {
      try {
        const body = await readJsonBody(req);
        if (!body.filename || !body.base64) {
          return sendJson(res, 400, { error: 'filename and base64 content are required.' });
        }
        const ext = path.extname(path.basename(body.filename)).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
          return sendJson(res, 400, { error: 'Only .png, .jpg, .jpeg, .webp images are supported.' });
        }
        const safeFile = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
        const buffer = Buffer.from(String(body.base64).replace(/^data:image\/\w+;base64,/, ''), 'base64');
        fs.writeFileSync(path.join(UPLOADS_DIR, safeFile), buffer);
        return sendJson(res, 201, { data: { imageUrl: `/uploads/${safeFile}` } });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // POST /products (admin or vendor creating master + optional vendor listing)
    if (req.method === 'POST' && pathname === '/products') {
      try {
        const body = await readJsonBody(req);
        if (!body.name || !body.category) {
          return sendJson(res, 400, { error: 'name and category are required.' });
        }
        if (!VALID_CATEGORIES.has(body.category)) {
          return sendJson(res, 400, { error: `Invalid category. Must be one of: ${Array.from(VALID_CATEGORIES).join(', ')}` });
        }

        const now = new Date().toISOString();
        const productId = body.id ? String(body.id).trim() : `prd-${Date.now()}`;
        const variety = String(body.variety || '').trim();
        const subcategory =
          body.subcategory ||
          (body.category === 'Vegetables' ? 'Fresh Vegetables' : 'Fresh Fruits');
        const tags = Array.isArray(body.tags) ? body.tags : [subcategory];

        // Validate optional initial vendor listing before committing
        const hasInitialListing = body.price !== undefined || body.sellingPrice !== undefined;
        let sellingPrice = null;
        let stockQty = 0;
        let targetMarketId = body.marketId || body.locationId || 'hyd';

        if (hasInitialListing) {
          sellingPrice = parsePriceNumber(body.sellingPrice ?? body.price);
          stockQty = Number(body.stockQuantity ?? 40);
          if (sellingPrice <= 0) {
            return sendJson(res, 400, { error: 'sellingPrice / price must be greater than 0.' });
          }
          if (!Number.isInteger(stockQty) || stockQty < 0) {
            return sendJson(res, 400, { error: 'stockQuantity must be a non-negative integer.' });
          }
        }

        db.exec('BEGIN IMMEDIATE;');
        try {
          db.prepare(
            `
            INSERT INTO products (
              id, name, title, variety, origin_region, category, subcategory,
              extra_subcategories_json, tags_json, asset_key, image_url, description,
              rating, reviews, is_featured, is_deal, is_organic, is_seasonal,
              is_best_seller, is_imported, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
          ).run(
            productId,
            String(body.name).trim(),
            String(body.title || body.name).trim(),
            variety,
            body.originRegion || null,
            body.category,
            subcategory,
            JSON.stringify(Array.isArray(body.extraSubcategories) ? body.extraSubcategories : []),
            JSON.stringify(tags),
            body.assetKey || null,
            body.imageUrl || null,
            body.description || 'Market-sourced fresh produce.',
            body.rating || null,
            body.reviews || null,
            body.isFeatured ? 1 : 0,
            body.isDeal ? 1 : 0,
            body.isOrganic ? 1 : 0,
            body.isSeasonal ? 1 : 0,
            body.isBestSeller ? 1 : 0,
            body.isImported ? 1 : 0,
            now,
            now
          );

          let createdListing = null;
          if (hasInitialListing) {
            const supplierName = String(body.supplier || 'Verified Partner Farm').trim();
            const supplierId =
              auth.role === 'vendor'
                ? auth.supplierId
                : body.supplierId
                  ? String(body.supplierId).trim()
                  : slugifySupplierId(supplierName);

            db.prepare(
              `INSERT OR IGNORE INTO suppliers (id, name, region, source_type, verified, created_at)
               VALUES (?, ?, ?, ?, 1, ?)`
            ).run(supplierId, supplierName, body.originRegion || 'India', auth.role === 'vendor' ? 'vendor_api' : 'manual_admin', now);

            const targetMarkets =
              targetMarketId === 'all'
                ? db.prepare('SELECT id FROM markets WHERE is_active = 1').all().map((m) => m.id)
                : [targetMarketId];

            for (const mId of targetMarkets) {
              const lstId = `lst-${productId}-${mId}-${supplierId}`;
              const origPrice = body.originalPrice ? parsePriceNumber(body.originalPrice) : null;
              db.prepare(
                `
                INSERT INTO vendor_listings (
                  id, product_id, supplier_id, market_id, selling_price, original_price,
                  unit, discount_label, stock_quantity, availability_status, is_available,
                  seasonal_note, data_source, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `
              ).run(
                lstId,
                productId,
                supplierId,
                mId,
                sellingPrice,
                origPrice,
                body.unit || '/ kg',
                body.discount || null,
                stockQty,
                stockQty > 0 ? body.availability || 'In Stock' : 'Out of Stock',
                stockQty > 0 && body.available !== false ? 1 : 0,
                body.isSeasonal ? 'Seasonal Harvest' : 'Year-Round',
                auth.role === 'vendor' ? 'live_vendor' : 'admin_api',
                now
              );
              createdListing = lstId;
            }
          }

          db.exec('COMMIT;');
          return sendJson(res, 201, {
            data: { id: productId, name: String(body.name).trim(), variety, listingId: createdListing, updatedAt: now },
          });
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
      } catch (err) {
        const msg = String(err.message || '');
        const status = msg.includes('UNIQUE') || msg.includes('constraint') ? 409 : 400;
        return sendJson(res, status, { error: msg });
      }
    }

    // PATCH /products/:id (admin only)
    if (req.method === 'PATCH' && pathname.startsWith('/products/')) {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required to update product master records.' });
      }
      const productId = decodeURIComponent(pathname.slice('/products/'.length));
      try {
        const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
        if (!existing) return sendJson(res, 404, { error: 'Product not found.' });

        const body = await readJsonBody(req);
        if (body.category && !VALID_CATEGORIES.has(body.category)) {
          return sendJson(res, 400, { error: 'Invalid category.' });
        }
        const now = new Date().toISOString();
        db.prepare(
          `
          UPDATE products SET
            name = ?, title = ?, variety = ?, origin_region = ?, category = ?,
            subcategory = ?, image_url = ?, description = ?, is_seasonal = ?,
            is_organic = ?, updated_at = ?
          WHERE id = ?
        `
        ).run(
          body.name !== undefined ? String(body.name).trim() : existing.name,
          body.title !== undefined ? String(body.title).trim() : body.name ? String(body.name).trim() : existing.title,
          body.variety !== undefined ? String(body.variety).trim() : existing.variety,
          body.originRegion !== undefined ? body.originRegion : existing.origin_region,
          body.category || existing.category,
          body.subcategory || existing.subcategory,
          body.imageUrl !== undefined ? body.imageUrl : existing.image_url,
          body.description !== undefined ? body.description : existing.description,
          body.isSeasonal !== undefined ? (body.isSeasonal ? 1 : 0) : existing.is_seasonal,
          body.isOrganic !== undefined ? (body.isOrganic ? 1 : 0) : existing.is_organic,
          now,
          productId
        );
        return sendJson(res, 200, { data: { id: productId, updatedAt: now } });
      } catch (err) {
        const status = String(err.message).includes('UNIQUE') ? 409 : 400;
        return sendJson(res, status, { error: err.message });
      }
    }

    // DELETE /products/:id (admin only)
    if (req.method === 'DELETE' && pathname.startsWith('/products/')) {
      if (auth.role !== 'admin') {
        return sendJson(res, 403, { error: 'Admin role required to delete master products.' });
      }
      const productId = decodeURIComponent(pathname.slice('/products/'.length));
      const info = db.prepare('DELETE FROM products WHERE id = ?').run(productId);
      if (info.changes === 0) return sendJson(res, 404, { error: 'Product not found.' });
      return sendJson(res, 200, { deleted: true, id: productId });
    }

    // POST /listings (admin or vendor adding a vendor offer to an existing product)
    if (req.method === 'POST' && pathname === '/listings') {
      try {
        const body = await readJsonBody(req);
        if (!body.productId || !body.marketId || body.sellingPrice === undefined) {
          return sendJson(res, 400, { error: 'productId, marketId, and sellingPrice are required.' });
        }
        const sellingPrice = parsePriceNumber(body.sellingPrice);
        const stockQty = Number(body.stockQuantity ?? 0);
        if (sellingPrice <= 0) return sendJson(res, 400, { error: 'sellingPrice must be > 0.' });
        if (!Number.isInteger(stockQty) || stockQty < 0) {
          return sendJson(res, 400, { error: 'stockQuantity must be a non-negative integer.' });
        }

        const supplierName = String(body.supplierName || 'Partner Market Vendor').trim();
        const supplierId =
          auth.role === 'vendor'
            ? auth.supplierId
            : body.supplierId
              ? String(body.supplierId).trim()
              : slugifySupplierId(supplierName);

        const now = new Date().toISOString();
        db.prepare(
          `INSERT OR IGNORE INTO suppliers (id, name, region, source_type, verified, created_at)
           VALUES (?, ?, ?, ?, 1, ?)`
        ).run(supplierId, supplierName, body.region || 'Regional', auth.role === 'vendor' ? 'vendor_api' : 'manual_admin', now);

        const listingId = body.id ? String(body.id).trim() : `lst-${body.productId}-${body.marketId}-${supplierId}`;
        db.prepare(
          `
          INSERT INTO vendor_listings (
            id, product_id, supplier_id, market_id, selling_price, original_price,
            unit, discount_label, stock_quantity, availability_status, is_available,
            seasonal_note, data_source, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
        ).run(
          listingId,
          String(body.productId),
          supplierId,
          String(body.marketId),
          sellingPrice,
          body.originalPrice ? parsePriceNumber(body.originalPrice) : null,
          body.unit || '/ kg',
          body.discount || null,
          stockQty,
          stockQty > 0 ? body.availabilityStatus || 'In Stock' : 'Out of Stock',
          stockQty > 0 && body.isAvailable !== false ? 1 : 0,
          body.seasonalNote || null,
          auth.role === 'vendor' ? 'live_vendor' : 'admin_api',
          now
        );

        return sendJson(res, 201, {
          data: { id: listingId, productId: body.productId, supplierId, marketId: body.marketId, sellingPrice, stockQuantity: stockQty, updatedAt: now },
        });
      } catch (err) {
        const msg = String(err.message || '');
        const status = msg.includes('UNIQUE') || msg.includes('FOREIGN KEY') ? 409 : 400;
        return sendJson(res, status, { error: msg });
      }
    }

    // PATCH /listings/:id (update vendor price, stock quantity, or availability)
    if (req.method === 'PATCH' && pathname.startsWith('/listings/')) {
      const listingId = decodeURIComponent(pathname.slice('/listings/'.length));
      try {
        const existing = db.prepare('SELECT * FROM vendor_listings WHERE id = ?').get(listingId);
        if (!existing) return sendJson(res, 404, { error: 'Listing not found.' });

        if (auth.role === 'vendor' && existing.supplier_id !== auth.supplierId) {
          return sendJson(res, 403, { error: 'Forbidden: vendors can only update their own inventory listings.' });
        }

        const body = await readJsonBody(req);
        const nextPrice =
          body.sellingPrice !== undefined ? parsePriceNumber(body.sellingPrice) : existing.selling_price;
        const nextStock =
          body.stockQuantity !== undefined ? Number(body.stockQuantity) : existing.stock_quantity;

        if (nextPrice <= 0) return sendJson(res, 400, { error: 'sellingPrice must be > 0.' });
        if (!Number.isInteger(nextStock) || nextStock < 0) {
          return sendJson(res, 400, { error: 'stockQuantity must be a non-negative integer.' });
        }

        const nextAvailable =
          body.isAvailable !== undefined
            ? body.isAvailable && nextStock > 0
              ? 1
              : 0
            : nextStock > 0
              ? existing.is_available
              : 0;
        const nextStatus =
          body.availabilityStatus ||
          (nextAvailable === 0 ? 'Unavailable' : existing.availability_status);
        const now = new Date().toISOString();

        db.prepare(
          `
          UPDATE vendor_listings SET
            selling_price = ?, original_price = ?, stock_quantity = ?,
            availability_status = ?, is_available = ?, seasonal_note = ?,
            data_source = ?, updated_at = ?
          WHERE id = ?
        `
        ).run(
          nextPrice,
          body.originalPrice !== undefined
            ? body.originalPrice
              ? parsePriceNumber(body.originalPrice)
              : null
            : existing.original_price,
          nextStock,
          nextStatus,
          nextAvailable,
          body.seasonalNote !== undefined ? body.seasonalNote : existing.seasonal_note,
          auth.role === 'vendor' ? 'live_vendor' : 'admin_api',
          now,
          listingId
        );

        return sendJson(res, 200, {
          data: {
            id: listingId,
            sellingPrice: nextPrice,
            stockQuantity: nextStock,
            isAvailable: Boolean(nextAvailable),
            availabilityStatus: nextStatus,
            updatedAt: now,
          },
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // DELETE /listings/:id (remove discontinued vendor listing)
    if (req.method === 'DELETE' && pathname.startsWith('/listings/')) {
      const listingId = decodeURIComponent(pathname.slice('/listings/'.length));
      const existing = db.prepare('SELECT supplier_id FROM vendor_listings WHERE id = ?').get(listingId);
      if (!existing) return sendJson(res, 404, { error: 'Listing not found.' });

      if (auth.role === 'vendor' && existing.supplier_id !== auth.supplierId) {
        return sendJson(res, 403, { error: 'Forbidden: vendors can only remove their own listings.' });
      }

      db.prepare('DELETE FROM vendor_listings WHERE id = ?').run(listingId);
      return sendJson(res, 200, { deleted: true, id: listingId });
    }

    return sendJson(res, 404, { error: 'Endpoint not found' });
  });

  server.db = db;
  return server;
}

if (require.main === module) {
  const srv = createCatalogServer();
  srv.listen(PORT, '127.0.0.1', () => {
    console.log(`Fresh.in Catalog API & SQLite DB listening at http://127.0.0.1:${PORT}`);
  });
}

module.exports = { createCatalogServer };
