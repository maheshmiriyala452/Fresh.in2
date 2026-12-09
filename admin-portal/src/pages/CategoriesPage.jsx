import React, { useState } from 'react';
import { FolderTree, Plus, Pencil, Trash2, Upload, Power } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { validateCategoryForm } from '../services/categoryService';

const EMPTY_CATEGORY = {
  name: '',
  group: 'Fruits',
  description: '',
  image: '/assets/fruits/apples.png',
  subcategories: [],
  enabled: true,
};

export default function CategoriesPage() {
  const { categories, domainStatus, refreshBackendData, addCategory, updateCategory, deleteCategory } = useAdmin();
  const catStatus = domainStatus.categories;
  const catReady = catStatus.status === 'ready';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [subInput, setSubInput] = useState('');
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_CATEGORY);
    setSubInput('');
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditingId(cat.id);
    setForm({
      name: cat.name,
      group: cat.group,
      description: cat.description || '',
      image: cat.image || '/assets/fruits/apples.png',
      subcategories: [...(cat.subcategories || [])],
      enabled: cat.enabled !== false,
    });
    setSubInput('');
    setErrors({});
    setModalOpen(true);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((p) => ({ ...p, image: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const addSubcategoryChip = () => {
    const clean = subInput.trim();
    if (!clean) return;
    if (!form.subcategories.includes(clean)) {
      setForm((p) => ({ ...p, subcategories: [...p.subcategories, clean] }));
    }
    setSubInput('');
  };

  const removeSubcategoryChip = (sub) => {
    setForm((p) => ({ ...p, subcategories: p.subcategories.filter((s) => s !== sub) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateCategoryForm(form);
    setErrors(check.errors);
    if (!check.isValid) return;

    try {
      if (editingId) {
        await updateCategory(editingId, form);
      } else {
        await addCategory(form);
      }
      setModalOpen(false);
    } catch {
      // Toast handled in AdminContext
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
        <div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Produce Categories & Subcategories {catReady ? `(${categories.length})` : ''}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize Fruits, Vegetables, Leafy Greens, and Dry Fruit collections
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          disabled={!catReady}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1b7a22] hover:bg-[#145d1a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {/* Category Cards Grid */}
      {catStatus.status === 'loading' ? (
        <StateBanner type="loading" title="Loading categories..." />
      ) : catStatus.status === 'error' ? (
        <StateBanner type="error" title="Unable to Load Categories" message={catStatus.error} onRetry={refreshBackendData} />
      ) : !catReady ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Categories and subcategories will appear once the backend Categories API is connected."
          onRetry={refreshBackendData}
        />
      ) : categories.length === 0 ? (
        <StateBanner type="empty" title="No categories created yet." message="Add a produce category once ready." />
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={cat.image}
                    alt={cat.name}
                    className="w-12 h-12 rounded-xl object-contain bg-[#f4faf1] dark:bg-[#18291c] p-1 border border-[#dce8da] dark:border-[#273d2c] shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white truncate">{cat.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {cat.group} • {cat.productCount} products
                    </p>
                  </div>
                </div>
                <StatusBadge status={cat.enabled ? 'Enabled' : 'Disabled'} />
              </div>

              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {cat.description || 'Fresh farm-harvested category.'}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(cat.subcategories || []).map((sub) => (
                  <span
                    key={sub}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#f0f7e6] dark:bg-[#1b3020] text-[#1c5228] dark:text-emerald-200 border border-[#dcead8] dark:border-[#263c2b]"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#eef4ec] dark:border-[#223626]">
              <button
                type="button"
                onClick={() => updateCategory(cat.id, { enabled: !cat.enabled })}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
              >
                <Power className="w-3.5 h-3.5" />
                {cat.enabled ? 'Disable' : 'Enable'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-2 rounded-lg text-[#1b7a22] dark:text-[#d2fb64] hover:bg-[#eaf5e6] dark:hover:bg-[#1d3122]"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(cat)}
                  aria-label={`Delete ${cat.name}`}
                  className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Category Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Category' : 'Create Category'}
        subtitle="Manage category image, produce group, and subcategories"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4 p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#263c2b]">
            <img
              src={form.image}
              alt="Category preview"
              className="w-14 h-14 rounded-xl object-contain bg-white dark:bg-[#111c13] p-1 border"
            />
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Category Image
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Category Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Organic Greens"
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Produce Group *</label>
              <select
                value={form.group}
                onChange={(e) => setForm((p) => ({ ...p, group: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              >
                <option value="Fruits">Fruits</option>
                <option value="Vegetables">Vegetables</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            />
          </div>

          {/* Subcategories Manager */}
          <div>
            <label className="block text-xs font-bold mb-1">Subcategories</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={subInput}
                onChange={(e) => setSubInput(e.target.value)}
                placeholder="e.g. Exotic Berries"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              <button
                type="button"
                onClick={addSubcategoryChip}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0d3c0e] text-[#d2fb64]"
              >
                Add Subcategory
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {form.subcategories.map((sub) => (
                <span
                  key={sub}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#eaf5e6] dark:bg-[#1d3221] text-[#0d3c0e] dark:text-emerald-100"
                >
                  {sub}
                  <button
                    type="button"
                    onClick={() => removeSubcategoryChip(sub)}
                    className="text-rose-600 font-bold"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
              className="rounded accent-[#1b7a22]"
            />
            Category Enabled on Fresh.in Storefront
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
              className="px-5 py-2 rounded-xl text-sm font-bold bg-[#1b7a22] text-white"
            >
              {editingId ? 'Save Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={`Are you sure you want to delete category "${deleteTarget?.name}"?`}
        confirmLabel="Delete Category"
        onConfirm={async () => {
          await deleteCategory(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
