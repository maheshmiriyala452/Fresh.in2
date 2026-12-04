/**
 * Persistent SQLite Database layer for Fresh.in (via Node.js built-in node:sqlite).
 * Stores master products, normalized suppliers, delivery markets, and vendor inventory listings.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.resolve(__dirname, 'fresh_catalog.db');
const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
const SEED_CATALOG_PATH = path.resolve(__dirname, '../src/data/catalog.json');

const SEED_MARKETS = [
  { id: 'hyd', city: 'Hyderabad', state: 'TS', label: 'Hyderabad, TS', hub_name: 'Gudimalkapur & Bowenpally Mandi' },
  { id: 'blr', city: 'Bengaluru', state: 'KA', label: 'Bengaluru, KA', hub_name: 'KR Market & Yeshwanthpur Hub' },
  { id: 'mum', city: 'Mumbai', state: 'MH', label: 'Mumbai, MH', hub_name: 'Vashi APMC Market' },
  { id: 'del', city: 'New Delhi', state: 'DL', label: 'New Delhi, DL', hub_name: 'Azadpur Wholesale Mandi' },
  { id: 'chn', city: 'Chennai', state: 'TN', label: 'Chennai, TN', hub_name: 'Koyambedu Produce Market' },
];

const VALID_CATEGORIES = new Set(['Fruits', 'Vegetables', 'Dry Fruits', 'Fruit Combos', 'Combos']);

function slugifySupplierId(name) {
  return (
    'sup-' +
    String(name || 'partner')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
}

function parsePriceNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val || '').replace(/[^0-9.]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function migrateCustomerSchema(db) {
  const cols = new Set(
    db.prepare('PRAGMA table_info(customer_profiles)').all().map((c) => c.name)
  );
  if (!cols.has('password_hash')) {
    db.exec('ALTER TABLE customer_profiles ADD COLUMN password_hash TEXT;');
  }
  if (!cols.has('password_salt')) {
    db.exec('ALTER TABLE customer_profiles ADD COLUMN password_salt TEXT;');
  }
  if (!cols.has('role')) {
    db.exec("ALTER TABLE customer_profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'customer';");
  }
  if (!cols.has('theme_preference')) {
    db.exec("ALTER TABLE customer_profiles ADD COLUMN theme_preference TEXT NOT NULL DEFAULT 'light';");
  }
  if (!cols.has('created_at')) {
    db.exec('ALTER TABLE customer_profiles ADD COLUMN created_at TEXT;');
  }

  // Enforce uniqueness on registered accounts while leaving optional guest email blank
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_email_unique
    ON customer_profiles(LOWER(email))
    WHERE email IS NOT NULL AND TRIM(email) != '' AND password_hash IS NOT NULL;
  `);

  // Upgrade customer_orders table CHECK constraints safely if running against an older DB
  const orderTableMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'customer_orders'")
    .get();
  if (orderTableMeta && orderTableMeta.sql && !orderTableMeta.sql.includes('out_for_delivery')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE customer_orders_v2 (
          id TEXT PRIMARY KEY,
          profile_id TEXT NOT NULL,
          market_id TEXT NOT NULL,
          address_snapshot_json TEXT NOT NULL,
          items_json TEXT NOT NULL,
          subtotal REAL NOT NULL CHECK (subtotal >= 0),
          delivery_fee REAL NOT NULL CHECK (delivery_fee >= 0),
          coupon_code TEXT,
          coupon_discount REAL NOT NULL DEFAULT 0 CHECK (coupon_discount >= 0),
          total_payable REAL NOT NULL CHECK (total_payable >= 0),
          payment_method TEXT NOT NULL,
          payment_status TEXT NOT NULL DEFAULT 'pending_gateway' CHECK (payment_status IN ('pending_gateway', 'cod_pending', 'paid', 'refunded')),
          order_status TEXT NOT NULL DEFAULT 'prepared' CHECK (
            order_status IN (
              'prepared',
              'confirmed',
              'confirmed_cod',
              'processing',
              'packed',
              'out_for_delivery',
              'delivered',
              'completed',
              'cancelled'
            )
          ),
          created_at TEXT NOT NULL,
          FOREIGN KEY (profile_id) REFERENCES customer_profiles(id) ON DELETE CASCADE
        );
      `);
      db.exec(`
        INSERT INTO customer_orders_v2 (
          id, profile_id, market_id, address_snapshot_json, items_json,
          subtotal, delivery_fee, coupon_code, coupon_discount, total_payable,
          payment_method, payment_status, order_status, created_at
        )
        SELECT
          id, profile_id, market_id, address_snapshot_json, items_json,
          subtotal, delivery_fee, coupon_code, coupon_discount, total_payable,
          payment_method, payment_status, order_status, created_at
        FROM customer_orders;
      `);
      db.exec('DROP TABLE customer_orders;');
      db.exec('ALTER TABLE customer_orders_v2 RENAME TO customer_orders;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_orders_profile ON customer_orders(profile_id, created_at);');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

function seedEnvAdmin(db) {
  const email = String(process.env.FRESH_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.FRESH_ADMIN_PASSWORD || '');
  if (!email || password.length < 6) return;

  const existing = db
    .prepare("SELECT id FROM customer_profiles WHERE LOWER(email) = LOWER(?) AND role = 'admin'")
    .get(email);
  if (existing) return;

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const now = new Date().toISOString();
  const fullName = String(process.env.FRESH_ADMIN_NAME || 'Fresh.in Marketplace Admin').trim();

  db.prepare(
    `INSERT INTO customer_profiles (
      id, full_name, email, mobile, password_hash, password_salt, role,
      theme_preference, preferred_market_id, preferred_payment_method, upi_id, created_at, updated_at
    ) VALUES (?, ?, ?, '', ?, ?, 'admin', 'light', 'hyd', 'UPI', '', ?, ?)`
  ).run(`adm-${Date.now()}`, fullName, email, hash, salt, now, now);
}

function initDatabase(dbPath = process.env.CATALOG_DB_PATH || DEFAULT_DB_PATH) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  migrateCustomerSchema(db);

  seedIfEmpty(db);
  seedEnvAdmin(db);
  return db;
}

function seedIfEmpty(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (count > 0) return { seeded: false, products: count };

  if (!fs.existsSync(SEED_CATALOG_PATH)) {
    return { seeded: false, products: 0 };
  }

  const rawItems = JSON.parse(fs.readFileSync(SEED_CATALOG_PATH, 'utf8'));
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    const insertMarket = db.prepare(`
      INSERT OR IGNORE INTO markets (id, city, state, label, hub_name, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);
    for (const m of SEED_MARKETS) {
      insertMarket.run(m.id, m.city, m.state, m.label, m.hub_name, now);
    }

    const insertSupplier = db.prepare(`
      INSERT OR IGNORE INTO suppliers (id, name, region, contact_email, source_type, verified, created_at)
      VALUES (?, ?, ?, ?, 'sample_seed', 0, ?)
    `);

    const insertProduct = db.prepare(`
      INSERT OR IGNORE INTO products (
        id, name, title, variety, origin_region, category, subcategory,
        extra_subcategories_json, tags_json, asset_key, image_url, description,
        rating, reviews, is_featured, is_deal, is_organic, is_seasonal,
        is_best_seller, is_imported, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertListing = db.prepare(`
      INSERT OR IGNORE INTO vendor_listings (
        id, product_id, supplier_id, market_id, selling_price, original_price,
        unit, discount_label, stock_quantity, availability_status, is_available,
        seasonal_note, data_source, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sample_seed', ?)
    `);

    const seenPairs = new Set();

    for (const item of rawItems) {
      if (!item || !item.id || !item.name || !VALID_CATEGORIES.has(item.category)) continue;
      const variety = String(item.variety || '').trim();
      const pairKey = `${item.name.trim().toLowerCase()}::${variety.toLowerCase()}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      insertProduct.run(
        String(item.id).trim(),
        item.name.trim(),
        (item.title || item.name).trim(),
        variety,
        item.originRegion || null,
        item.category,
        item.subcategory || (item.category === 'Vegetables' ? 'Fresh Vegetables' : 'Fresh Fruits'),
        JSON.stringify(Array.isArray(item.extraSubcategories) ? item.extraSubcategories : []),
        JSON.stringify(Array.isArray(item.tags) ? item.tags : []),
        item.assetKey || null,
        item.imageUrl || null,
        item.description || '',
        item.rating || null,
        item.reviews || null,
        item.isFeatured ? 1 : 0,
        item.isDeal ? 1 : 0,
        item.isOrganic ? 1 : 0,
        item.isSeasonal ? 1 : 0,
        item.isBestSeller ? 1 : 0,
        item.isImported ? 1 : 0,
        now,
        now
      );

      if (item.marketListings && typeof item.marketListings === 'object') {
        for (const [marketId, listing] of Object.entries(item.marketListings)) {
          const supplierName = listing.supplier || 'Fresh.in Regional Partner';
          const supplierId = slugifySupplierId(supplierName);
          insertSupplier.run(
            supplierId,
            supplierName,
            item.originRegion || marketId.toUpperCase(),
            null,
            now
          );

          const priceNum = parsePriceNumber(listing.price || item.price);
          if (priceNum <= 0) continue;
          const origNum = listing.originalPrice ? parsePriceNumber(listing.originalPrice) : null;
          const available = Boolean(listing.available);
          const stockQty = available ? (item.isSeasonal ? 28 : 65) : 0;

          insertListing.run(
            `lst-${item.id}-${marketId}-${supplierId}`,
            String(item.id).trim(),
            supplierId,
            marketId,
            priceNum,
            origNum,
            item.unit || '/ kg',
            item.discount || null,
            stockQty,
            listing.availability || (available ? 'In Stock' : 'Unavailable'),
            available ? 1 : 0,
            item.isSeasonal ? 'Seasonal Harvest' : 'Year-Round',
            now
          );
        }
      }
    }

    db.exec('COMMIT;');
    const finalCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
    return { seeded: true, products: finalCount };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

module.exports = {
  DEFAULT_DB_PATH,
  VALID_CATEGORIES,
  initDatabase,
  slugifySupplierId,
  parsePriceNumber,
};
