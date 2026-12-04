-- Fresh.in Relational Database Schema
-- Compatible with SQLite (server/db.js via Node built-in node:sqlite)
-- and portable to PostgreSQL / Supabase for cloud production deployment.

CREATE TABLE IF NOT EXISTS markets (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  label TEXT NOT NULL UNIQUE,
  hub_name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL,
  contact_email TEXT,
  source_type TEXT NOT NULL DEFAULT 'sample_seed' CHECK (source_type IN ('sample_seed', 'vendor_api', 'manual_admin')),
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Master Product Catalog (decoupled from per-vendor/per-market pricing & stock)
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  variety TEXT NOT NULL DEFAULT '',
  origin_region TEXT,
  category TEXT NOT NULL CHECK (category IN ('Fruits', 'Vegetables', 'Dry Fruits', 'Fruit Combos', 'Combos')),
  subcategory TEXT NOT NULL,
  extra_subcategories_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  asset_key TEXT,
  image_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  rating TEXT,
  reviews TEXT,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_deal INTEGER NOT NULL DEFAULT 0,
  is_organic INTEGER NOT NULL DEFAULT 0,
  is_seasonal INTEGER NOT NULL DEFAULT 0,
  is_best_seller INTEGER NOT NULL DEFAULT 0,
  is_imported INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(name, variety)
);

-- Vendor Market Inventory & Pricing Listings
-- Supports multiple vendors selling the same product in the same market at different prices.
CREATE TABLE IF NOT EXISTS vendor_listings (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  market_id TEXT NOT NULL,
  selling_price REAL NOT NULL CHECK (selling_price > 0),
  original_price REAL CHECK (original_price IS NULL OR original_price > 0),
  unit TEXT NOT NULL DEFAULT '/ kg',
  discount_label TEXT,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  availability_status TEXT NOT NULL DEFAULT 'In Stock',
  is_available INTEGER NOT NULL DEFAULT 1,
  seasonal_note TEXT,
  data_source TEXT NOT NULL DEFAULT 'sample_seed' CHECK (data_source IN ('sample_seed', 'live_vendor', 'admin_api')),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
  FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE,
  UNIQUE(product_id, supplier_id, market_id)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category, subcategory);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_listings_market_avail ON vendor_listings(market_id, is_available);
CREATE INDEX IF NOT EXISTS idx_listings_product ON vendor_listings(product_id);
CREATE INDEX IF NOT EXISTS idx_listings_supplier ON vendor_listings(supplier_id);

-- Customer Profile, Auth Sessions, Saved Delivery Addresses & Order Lifecycle Records
CREATE TABLE IF NOT EXISTS customer_profiles (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT,
  mobile TEXT,
  password_hash TEXT,
  password_salt TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  theme_preference TEXT NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark')),
  preferred_market_id TEXT,
  preferred_payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK (preferred_payment_method IN ('UPI', 'Card', 'Cash on Delivery')),
  upi_id TEXT,
  created_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES customer_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_addresses (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Home',
  full_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  house_no TEXT NOT NULL,
  street_area TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  instructions TEXT DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES customer_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_orders (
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

CREATE INDEX IF NOT EXISTS idx_customer_sessions_profile ON customer_sessions(profile_id);
CREATE INDEX IF NOT EXISTS idx_addresses_profile ON customer_addresses(profile_id, is_default);
CREATE INDEX IF NOT EXISTS idx_orders_profile ON customer_orders(profile_id, created_at);
