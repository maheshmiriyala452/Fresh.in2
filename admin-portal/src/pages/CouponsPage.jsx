import React, { useState } from 'react';
import { TicketPercent, Plus, Pencil, Trash2, Power } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { validateCouponForm } from '../services/couponService';

const EMPTY_COUPON = {
  code: '',
  discountType: 'fixed',
  discountValue: '50',
  minOrderValue: '199',
  expiryDate: '2027-03-31',
  usageLimit: '500',
  active: true,
  description: '',
};

export default function CouponsPage() {
  const { coupons, domainStatus, refreshBackendData, saveCoupon, deleteCoupon } = useAdmin();
  const couponsStatus = domainStatus.coupons;
  const couponsReady = couponsStatus.status === 'ready';

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);

  const openCreate = () => {
    setForm(EMPTY_COUPON);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (coupon) => {
    setForm({
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      minOrderValue: String(coupon.minOrderValue),
      expiryDate: coupon.expiryDate,
      usageLimit: String(coupon.usageLimit),
      active: Boolean(coupon.active),
      description: coupon.description || '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateCouponForm(form);
    setErrors(check.errors);
    if (!check.isValid) return;

    try {
      await saveCoupon(form);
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
            <TicketPercent className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Coupons & Offers {couponsReady ? `(${coupons.length})` : ''}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create flat or percentage promo codes with minimum order values, expiry dates, and redemption caps
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={!couponsReady}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1b7a22] hover:bg-[#145d1a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold"
        >
          <Plus className="w-4 h-4" />
          Create Coupon
        </button>
      </div>

      {couponsStatus.status === 'loading' ? (
        <StateBanner type="loading" title="Loading coupons..." />
      ) : couponsStatus.status === 'error' ? (
        <StateBanner type="error" title="Unable to Load Coupons" message={couponsStatus.error} onRetry={refreshBackendData} />
      ) : !couponsReady ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Coupons and promotional offers will appear once the backend Coupons API is connected."
          onRetry={refreshBackendData}
        />
      ) : coupons.length === 0 ? (
        <StateBanner type="empty" title="No coupons created yet." message="Create your first Fresh.in promotional code using Create Coupon." />
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {coupons.map((coupon) => (
          <div
            key={coupon.id}
            className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="px-3 py-1 rounded-xl bg-[#0d3c0e] text-[#d2fb64] text-sm font-extrabold tracking-wider">
                    {coupon.code}
                  </span>
                  <span className="text-sm font-bold text-[#1b7a22] dark:text-emerald-300">
                    {coupon.discountType === 'percent'
                      ? `${coupon.discountValue}% OFF`
                      : `₹${coupon.discountValue} OFF`}
                  </span>
                </div>
                <StatusBadge status={coupon.active ? 'Active' : 'Inactive'} />
              </div>

              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                {coupon.description || 'Promotional offer for Fresh.in checkout baskets.'}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#f7fbf5] dark:bg-[#18281c] text-xs">
                <div>
                  <span className="block text-[10px] text-slate-400">Min Order</span>
                  <strong>₹{coupon.minOrderValue}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Expires</span>
                  <strong>{coupon.expiryDate}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Usage</span>
                  <strong>
                    {coupon.usedCount}/{coupon.usageLimit}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#eef4ec] dark:border-[#223626]">
              <button
                type="button"
                onClick={() => saveCoupon({ ...coupon, active: !coupon.active })}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
              >
                <Power className="w-3.5 h-3.5" />
                {coupon.active ? 'Deactivate' : 'Activate'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(coupon)}
                  aria-label={`Edit ${coupon.code}`}
                  className="p-2 rounded-lg text-[#1b7a22] dark:text-[#d2fb64] hover:bg-[#eaf5e6]"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(coupon)}
                  aria-label={`Delete ${coupon.code}`}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={form.id ? `Edit Coupon ${form.code}` : 'Create Promo Coupon'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Coupon Code *</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="e.g. SUMMER25"
                className="w-full px-3 py-2 rounded-xl text-sm uppercase bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.code && <p className="text-xs text-rose-600 mt-1">{errors.code}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Discount Type *</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm((p) => ({ ...p, discountType: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              >
                <option value="fixed">Fixed Amount (₹)</option>
                <option value="percent">Percentage (%)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Discount Value ({form.discountType === 'percent' ? '%' : '₹'}) *
              </label>
              <input
                type="number"
                value={form.discountValue}
                onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.discountValue && <p className="text-xs text-rose-600 mt-1">{errors.discountValue}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Minimum Order Value (₹) *</label>
              <input
                type="number"
                value={form.minOrderValue}
                onChange={(e) => setForm((p) => ({ ...p, minOrderValue: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.minOrderValue && <p className="text-xs text-rose-600 mt-1">{errors.minOrderValue}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Expiry Date *</label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.expiryDate && <p className="text-xs text-rose-600 mt-1">{errors.expiryDate}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Usage Limit *</label>
              <input
                type="number"
                value={form.usageLimit}
                onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {errors.usageLimit && <p className="text-xs text-rose-600 mt-1">{errors.usageLimit}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Offer Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="e.g. Save 20% on organic seasonal fruits"
              className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              className="accent-[#1b7a22]"
            />
            Activate Coupon Immediately
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-[#273d2c]"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl text-sm font-bold bg-[#1b7a22] text-white">
              {form.id ? 'Save Coupon' : 'Create Coupon'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Coupon"
        message={`Delete promo code "${deleteTarget?.code}"? Customers will no longer see it in local preview state.`}
        confirmLabel="Delete Coupon"
        onConfirm={async () => {
          await deleteCoupon(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
