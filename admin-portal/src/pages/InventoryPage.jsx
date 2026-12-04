import React, { useState, useMemo } from 'react';
import { Boxes, Search, AlertTriangle, PackageX, RefreshCw, History } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import StatCard from '../components/common/StatCard';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import { useAdmin } from '../context/AdminContext';
import { validateStockAdjustment } from '../services/inventoryService';

export default function InventoryPage() {
  const { products, stockLogs, adjustProductStock } = useAdmin();

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [adjustModal, setAdjustModal] = useState(null);
  const [newQty, setNewQty] = useState('');
  const [reason, setReason] = useState('Daily Mandi Replenishment');
  const [errors, setErrors] = useState({});

  const inStockCount = products.filter((p) => p.availability === 'In Stock').length;
  const lowStockCount = products.filter((p) => p.availability === 'Low Stock').length;
  const outOfStockCount = products.filter((p) => p.availability === 'Out of Stock').length;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter !== 'All' && p.availability !== stockFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.id} ${p.market} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, stockFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAdjust = (product) => {
    setAdjustModal(product);
    setNewQty(String(product.stock));
    setReason('Morning Mandi Restock');
    setErrors({});
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    const check = validateStockAdjustment({ quantity: newQty, reason });
    setErrors(check.errors);
    if (!check.isValid) return;

    await adjustProductStock(adjustModal.id, Number(newQty), reason.trim());
    setAdjustModal(null);
  };

  return (
    <div className="space-y-5">
      {/* Stock Health Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="In Stock SKUs"
          value={inStockCount}
          subtitle="Healthy mandi inventory"
          icon={Boxes}
          onClick={() => setStockFilter('In Stock')}
        />
        <StatCard
          title="Low Stock Alerts"
          value={lowStockCount}
          subtitle="Below hub threshold"
          icon={AlertTriangle}
          accent="amber"
          onClick={() => setStockFilter('Low Stock')}
        />
        <StatCard
          title="Out of Stock"
          value={outOfStockCount}
          subtitle="Unavailable on storefront"
          icon={PackageX}
          accent="rose"
          onClick={() => setStockFilter('Out of Stock')}
        />
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search SKU, market hub, produce..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', 'In Stock', 'Low Stock', 'Out of Stock'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setStockFilter(f);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                stockFilter === f
                  ? 'bg-[#0d3c0e] text-[#d2fb64] border-[#0d3c0e]'
                  : 'bg-[#f8fcf6] dark:bg-[#19281d] border-[#dce8da] dark:border-[#273d2c]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4">SKU</th>
                <th className="py-3 pr-4">Market Hub</th>
                <th className="py-3 pr-4">Current Stock</th>
                <th className="py-3 pr-4">Threshold</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Stock Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
              {pagedProducts.map((p) => (
                <tr key={p.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <img src={p.image} alt={p.name} className="w-9 h-9 rounded-lg object-contain bg-[#f8fcf6] p-0.5" />
                      <div>
                        <p className="font-bold text-[#0d3c0e] dark:text-white">{p.name}</p>
                        <p className="text-[11px] text-slate-400">{p.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs">{p.market}</td>
                  <td className="py-3 pr-4 font-extrabold">
                    {p.stock} {p.unit}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-500">
                    Min {p.lowStockThreshold || 20} {p.unit}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={p.availability} />
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openAdjust(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#eaf5e6] dark:bg-[#1c3021] text-[#0d3c0e] dark:text-[#d2fb64]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Update Stock
                    </button>
                  </td>
                </tr>
              ))}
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

      {/* Stock Movement History */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
        <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
          Stock Movement History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-slate-500 uppercase">
                <th className="py-2 pr-3">Log ID</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Change</th>
                <th className="py-2 pr-3">New Stock</th>
                <th className="py-2 pr-3">Reason</th>
                <th className="py-2 pr-3">Updated By</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
              {stockLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-bold">{log.id}</td>
                  <td className="py-2.5 pr-3 font-semibold">{log.productName}</td>
                  <td
                    className={`py-2.5 pr-3 font-extrabold ${
                      String(log.change).startsWith('+')
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {log.change}
                  </td>
                  <td className="py-2.5 pr-3 font-bold">{log.newStock}</td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{log.reason}</td>
                  <td className="py-2.5 pr-3">{log.updatedBy}</td>
                  <td className="py-2.5 text-slate-400">{log.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustModal)}
        title={`Update Stock — ${adjustModal?.name || ''}`}
        subtitle={`Current stock: ${adjustModal?.stock ?? 0} ${adjustModal?.unit || ''}`}
        onClose={() => setAdjustModal(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveStock} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">
              New Stock Quantity ({adjustModal?.unit}) *
            </label>
            <input
              type="number"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            />
            {errors.quantity && <p className="text-xs text-rose-600 mt-1">{errors.quantity}</p>}
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Movement Reason *</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            />
            {errors.reason && <p className="text-xs text-rose-600 mt-1">{errors.reason}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustModal(null)}
              className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-[#273d2c]"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl text-sm font-bold bg-[#1b7a22] text-white">
              Save Stock Update
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
