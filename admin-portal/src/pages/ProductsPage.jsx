import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Upload,
  Apple,
  RefreshCw,
  Power,
  Leaf,
} from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import Pagination from '../components/common/Pagination';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import {
  PRODUCT_UNITS,
  BACKEND_PRODUCT_CATEGORIES,
  deriveProductGroup,
  validateProductForm,
} from '../services/productService.js';

const PRESET_PRODUCE_IMAGES = [
  { label: 'Apples', path: '/assets/fruits/apples.png' },
  { label: 'Mangoes', path: '/assets/fruits/mangoes.png' },
  { label: 'Bananas', path: '/assets/fruits/bananas.png' },
  { label: 'Avocados', path: '/assets/fruits/avocado.png' },
  { label: 'Tomatoes', path: '/assets/vegetables/tomato.png' },
  { label: 'Spinach', path: '/assets/vegetables/spinach.png' },
  { label: 'Onions', path: '/assets/vegetables/onion.png' },
  { label: 'Broccoli', path: '/assets/vegetables/broccoli.png' },
];

const EMPTY_FORM = {
  name: '',
  variety: '',
  category: 'Fruits',
  subcategory: 'Fresh Fruits',
  group: 'Fruits',
  description: '',
  originalPrice: '',
  price: '',
  unit: 'kg',
  stock: '50',
  isActive: true,
  availability: 'In Stock',
  image: '/assets/fruits/apples.png',
  imageUrl: undefined,
  imageFilename: undefined,
  market: 'All Fresh.in Hubs',
};

export default function ProductsPage() {
  const {
    products,
    productsReadOnly,
    domainStatus,
    catalogLoading,
    catalogError,
    refreshBackendData,
    addProduct,
    updateProduct,
    toggleProductStatus,
    deleteProduct,
  } = useAdmin();
  const productsStatus = domainStatus.products;
  const productsReady = productsStatus.status === 'ready';

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const uniqueCategories = useMemo(() => {
    const set = new Set(BACKEND_PRODUCT_CATEGORIES);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (groupFilter !== 'All' && p.group !== groupFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && p.availability !== statusFilter) return false;
      if (q) {
        const hay = `${p.id} ${p.name} ${p.variety || ''} ${p.originRegion || ''} ${p.category} ${p.subcategory || ''} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, groupFilter, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAddModal = () => {
    if (productsReadOnly) return;
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    if (productsReadOnly) return;
    setEditingId(product.id);
    setForm({
      name: product.name,
      variety: product.variety || '',
      category: product.category || 'Fruits',
      subcategory: product.subcategory || 'Fresh Fruits',
      group: product.group || deriveProductGroup(product.category, product.subcategory),
      description: product.description || '',
      originalPrice: String(product.originalPrice ?? product.price),
      price: String(product.price),
      unit: product.unit || 'kg',
      stock: String(product.stock ?? 0),
      isActive: product.isActive !== false,
      availability: product.availability || 'In Stock',
      image: product.image || '/assets/fruits/apples.png',
      imageUrl: product.imageUrl || undefined,
      imageFilename: undefined,
      market: product.market || 'All Fresh.in Hubs',
    });
    setErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({
          ...prev,
          image: reader.result,
          imageFilename: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCategoryChange = (catName) => {
    setForm((prev) => ({
      ...prev,
      category: catName,
      group: deriveProductGroup(catName, prev.subcategory),
      subcategory:
        catName === 'Vegetables'
          ? 'Fresh Vegetables'
          : catName === 'Dry Fruits'
            ? 'Dry Fruits'
            : catName === 'Combos' || catName === 'Fruit Combos'
              ? 'Family Combos'
              : 'Fresh Fruits',
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateProductForm(form, products, editingId);
    setErrors(check.errors);
    if (!check.isValid) return;

    setSaving(true);
    setSubmitError('');
    try {
      if (editingId) {
        await updateProduct(editingId, form);
      } else {
        await addProduct(form);
      }
      setModalOpen(false);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to save changes to backend.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
              <Apple className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
              Produce Catalog {productsReady ? `(${filteredProducts.length})` : ''}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {productsReady && productsReadOnly
                ? `Shared canonical catalog (${products.length} Customer Portal SKUs • read-only until backend API connects)`
                : productsReady
                  ? 'Synced with Fresh.in Backend API • Updates reflect on Customer Portal'
                  : 'Backend Products API integration is pending'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshBackendData}
              disabled={catalogLoading}
              aria-label="Refresh Catalog"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#f0f7e6] dark:bg-[#192b1d] border border-[#dce8da] dark:border-[#273d2c] text-[#0d3c0e] dark:text-[#d2fb64] text-xs font-bold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={openAddModal}
              disabled={!productsReady || productsReadOnly}
              title={
                productsReadOnly
                  ? 'Connect backend Products API to add new products'
                  : 'Add New Product'
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1b7a22] hover:bg-[#145d1a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* Filters Row (shown when catalog is loaded) */}
        {productsReady && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ID (e.g. f1), name, category..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c] focus:outline-none focus:ring-2 focus:ring-[#1b7a22]"
              />
            </div>

            <select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            >
              <option value="All">All Groups</option>
              <option value="Fruits">Fruits</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Dry Fruits">Dry Fruits</option>
              <option value="Combos">Combos</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            >
              <option value="All">All Categories</option>
              {uniqueCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            >
              <option value="All">All Availability</option>
              <option value="In Stock">In Stock</option>
              <option value="Seasonal">Seasonal</option>
              <option value="Limited">Limited</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Deactivated">Deactivated</option>
            </select>
          </div>
        )}
      </div>

      {productsReady && productsReadOnly && (
        <StateBanner
          type="unavailable"
          title="Read-Only Canonical Catalog • Backend Products API Pending"
          message={`Showing all ${products.length} verified produce items from the shared Customer Portal catalog. Add Product, Edit, Price Update, Stock Update, Delete, and Activate/Deactivate controls require backend Products API integration so both portals stay synchronized on a single database.`}
          onRetry={refreshBackendData}
        />
      )}

      {/* Loading / Error / Pending / Empty / Table */}
      {productsStatus.status === 'loading' ? (
        <StateBanner type="loading" title="Loading Catalog from Backend" message="Fetching product catalog records..." />
      ) : productsStatus.status === 'error' || (catalogError && !productsReady) ? (
        <StateBanner
          type="error"
          title="Unable to load backend products"
          message={productsStatus.error || catalogError}
          onRetry={refreshBackendData}
        />
      ) : !productsReady ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Product catalog management will activate automatically once the backend Products API endpoint is connected."
          onRetry={refreshBackendData}
        />
      ) : products.length === 0 ? (
        <StateBanner
          type="empty"
          title="No products in catalog yet."
          message="Add fresh fruits or vegetables using Add Product once ready."
        />
      ) : pagedItems.length === 0 ? (
        <StateBanner
          type="empty"
          title="No products match your filter"
          message="Try searching by product ID or clearing category filters."
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Product</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Price</th>
                  <th className="py-3 pr-4">Unit</th>
                  <th className="py-3 pr-4">Stock</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                {pagedItems.map((product) => {
                  const hasDiscount = Number(product.originalPrice) > Number(product.price);
                  return (
                    <tr key={product.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-11 h-11 rounded-xl object-contain bg-[#f8fcf6] dark:bg-[#101c13] p-1 border border-[#e3eee0] dark:border-[#263c2b] shrink-0"
                            />
                          ) : (
                            <div
                              aria-label={`${product.name} produce badge`}
                              className="w-11 h-11 rounded-xl bg-[#eaf5e6] dark:bg-[#182c1d] border border-[#cde3c7] dark:border-[#263c2b] shrink-0 flex items-center justify-center text-[#1b7a22] dark:text-[#d2fb64]"
                            >
                              <Leaf className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#0d3c0e] dark:text-white truncate">
                              {product.name}
                              {product.variety && (
                                <span className="ml-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  ({product.variety})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                              <span className="font-bold text-[#1b7a22] dark:text-[#d2fb64]">ID: {product.id}</span>
                              {product.originRegion ? ` • ${product.originRegion}` : ''} • {product.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span className="font-medium text-slate-700 dark:text-slate-200">{product.category}</span>
                        <span className="block text-[11px] text-slate-400">{product.subcategory || product.group}</span>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span className="font-extrabold text-[#0d3c0e] dark:text-emerald-200">₹{product.price}</span>
                        {hasDiscount && (
                          <span className="ml-1.5 text-xs line-through text-slate-400">
                            ₹{product.originalPrice}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 capitalize text-xs font-semibold">{product.unit}</td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {product.stock === null || product.stock === undefined ? (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                            API pending
                          </span>
                        ) : (
                          <span className="font-bold">{product.stock}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={product.availability} />
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={productsReadOnly}
                            title={
                              productsReadOnly
                                ? 'Requires backend Products API'
                                : product.isActive
                                  ? 'Deactivate product'
                                  : 'Activate product'
                            }
                            onClick={() => toggleProductStatus(product.id, !product.isActive)}
                            aria-label={`${product.isActive ? 'Deactivate' : 'Activate'} ${product.name} (${product.id})`}
                            className={`p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                              product.isActive
                                ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                : 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={productsReadOnly}
                            title={productsReadOnly ? 'Requires backend Products API' : `Edit ${product.name}`}
                            onClick={() => openEditModal(product)}
                            aria-label={`Edit ${product.name} (${product.id})`}
                            className="p-2 rounded-lg text-[#1b7a22] dark:text-[#d2fb64] hover:bg-[#eaf5e6] dark:hover:bg-[#1d3122] disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={productsReadOnly}
                            title={productsReadOnly ? 'Requires backend Products API' : `Delete ${product.name}`}
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`Delete ${product.name} (${product.id})`}
                            className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredProducts.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? `Edit Product (${editingId})` : 'Add New Product'}
        subtitle={
          productsReady
            ? 'Changes save directly to the Fresh.in backend API'
            : 'Backend Products API integration is pending'
        }
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {submitError && (
            <div className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
              {submitError}
            </div>
          )}

          {/* Image Upload & Preview */}
          <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#263c2b]">
            <img
              src={form.image}
              alt="Preview"
              className="w-16 h-16 rounded-xl object-contain bg-white dark:bg-[#111c13] p-1 border border-[#e3eee0] dark:border-[#263c2b]"
            />
            <div className="flex-1 min-w-[200px] space-y-2">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold cursor-pointer hover:opacity-90">
                <Upload className="w-3.5 h-3.5" />
                Upload Product Image
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PRODUCE_IMAGES.map((preset) => (
                  <button
                    key={preset.path}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        image: preset.path,
                        imageUrl: undefined,
                        imageFilename: undefined,
                      }))
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      form.image === preset.path
                        ? 'bg-[#1b7a22] text-white border-[#1b7a22]'
                        : 'bg-white dark:bg-[#122016] text-slate-600 dark:text-slate-300 border-[#dce8da] dark:border-[#273d2c]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Product Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Organic Hass Avocados"
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Category *
              </label>
              <select
                value={form.category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              >
                {BACKEND_PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {errors.category && <p className="text-xs text-rose-600 mt-1">{errors.category}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Original Price (₹)
              </label>
              <input
                type="number"
                value={form.originalPrice}
                onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))}
                placeholder="e.g. 150"
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.originalPrice && <p className="text-xs text-rose-600 mt-1">{errors.originalPrice}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Selling Price (₹) *
              </label>
              <input
                type="number"
                aria-label="Selling Price"
                value={form.price}
                onChange={(e) => {
                  const nextPrice = e.target.value;
                  setForm((p) => ({
                    ...p,
                    price: nextPrice,
                    originalPrice:
                      Number(p.originalPrice) > 0 && Number(p.originalPrice) < Number(nextPrice)
                        ? nextPrice
                        : p.originalPrice,
                  }));
                }}
                placeholder="e.g. 100"
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.price && <p className="text-xs text-rose-600 mt-1">{errors.price}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Unit *
              </label>
              <select
                value={form.unit}
                onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              >
                {PRODUCT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Stock Quantity *
              </label>
              <input
                type="number"
                value={form.stock}
                onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.stock && <p className="text-xs text-rose-600 mt-1">{errors.stock}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Product Description *
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short farm origin and freshness description"
              className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            />
            {errors.description && <p className="text-xs text-rose-600 mt-1">{errors.description}</p>}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.isActive)}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="rounded border-[#dce8da] text-[#1b7a22] focus:ring-[#1b7a22]"
            />
            Active in Customer Portal catalog
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-[#273d2c]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-[#1b7a22] hover:bg-[#145d1a] disabled:opacity-60 text-white"
            >
              {saving ? 'Saving...' : editingId ? 'Save' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Remove "${deleteTarget?.name}" (${deleteTarget?.id}) from the Fresh.in catalog?`}
        confirmLabel="Delete Product"
        onConfirm={async () => {
          await deleteProduct(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
