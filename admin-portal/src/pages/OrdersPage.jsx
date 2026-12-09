import React, { useState, useMemo } from 'react';
import { ShoppingBag, Search, Eye } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { ORDER_STATUS_FILTERS } from '../services/orderService';

const EDITABLE_STATUSES = ORDER_STATUS_FILTERS.filter((s) => s !== 'All Orders');

export default function OrdersPage() {
  const { orders, domainStatus, refreshBackendData, updateOrderStatus } = useAdmin();
  const ordersStatus = domainStatus.orders;

  const [statusFilter, setStatusFilter] = useState('All Orders');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const pageSize = 6;

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All Orders' && o.orderStatus !== statusFilter) return false;
      if (q) {
        const itemsText = (o.items || []).map((i) => i.name).join(' ');
        const hay = `${o.id} ${o.customerName} ${o.deliveryAddress} ${o.paymentMethod} ${itemsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = filteredOrders.slice((safePage - 1) * pageSize, safePage * pageSize);

  const liveSelectedOrder = selectedOrder
    ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder
    : null;

  const handleStatusChange = async (orderId, nextStatus) => {
    setUpdatingOrderId(orderId);
    try {
      await updateOrderStatus(orderId, nextStatus);
    } catch {
      // Toast already surfaced by AdminContext
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
              Customer Orders {ordersStatus.status === 'ready' ? `(${filteredOrders.length})` : ''}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              View verified customer orders, payment states, and manage fulfillment progression
            </p>
          </div>
          {ordersStatus.status === 'ready' && (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Order ID, customer, product..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>
          )}
        </div>

        {/* Status Filter Pills (only when backend orders API is ready) */}
        {ordersStatus.status === 'ready' && (
          <div className="flex flex-wrap gap-1.5">
            {ORDER_STATUS_FILTERS.map((tab) => {
              const count =
                tab === 'All Orders'
                  ? orders.length
                  : orders.filter((o) => o.orderStatus === tab).length;
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    active
                      ? 'bg-[#0d3c0e] text-[#d2fb64] border-[#0d3c0e]'
                      : 'bg-[#f8fcf6] dark:bg-[#19281d] text-slate-700 dark:text-slate-300 border-[#dce8da] dark:border-[#273d2c] hover:bg-[#eaf5e6]'
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {ordersStatus.status === 'loading' ? (
        <StateBanner
          type="loading"
          title="Loading customer orders..."
          message="Fetching verified orders from backend."
        />
      ) : ordersStatus.status === 'error' ? (
        <StateBanner
          type="error"
          title="Unable to Load Customer Orders"
          message={ordersStatus.error}
          onRetry={refreshBackendData}
        />
      ) : ordersStatus.status !== 'ready' ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Backend API integration is pending. Order information will appear once the backend is connected."
          onRetry={refreshBackendData}
        />
      ) : orders.length === 0 ? (
        <StateBanner
          type="empty"
          title="No orders have been placed yet."
          message="Once customers place orders through the Fresh.in Customer Portal, verified order records will appear here."
        />
      ) : pagedOrders.length === 0 ? (
        <StateBanner
          type="empty"
          title="No orders match this filter"
          message="Switch filter pills or clear the search field to inspect existing orders."
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-3">Order ID</th>
                  <th className="py-3 pr-3">Customer</th>
                  <th className="py-3 pr-3">Date</th>
                  <th className="py-3 pr-3">Products</th>
                  <th className="py-3 pr-3">Total</th>
                  <th className="py-3 pr-3">Payment</th>
                  <th className="py-3 pr-3">Delivery Address</th>
                  <th className="py-3 pr-3">Order Status</th>
                  <th className="py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                {pagedOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                    <td className="py-3 pr-3 font-extrabold text-[#0d3c0e] dark:text-emerald-200 whitespace-nowrap">
                      {order.id}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <p className="font-semibold">{order.customerName}</p>
                      <p className="text-[11px] text-slate-400">{order.mobile}</p>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-500 whitespace-nowrap">{order.orderDate}</td>
                    <td className="py-3 pr-3 text-xs max-w-[180px]">
                      <span className="line-clamp-2">
                        {(order.items || []).map((i) => `${i.name} (${i.qty} ${i.unit})`).join(', ')}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-extrabold whitespace-nowrap">₹{order.totalAmount}</td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <p className="text-xs font-semibold">{order.paymentMethod}</p>
                      <StatusBadge status={order.paymentStatus} />
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-500 dark:text-slate-400 max-w-[200px]">
                      <span className="line-clamp-2">{order.deliveryAddress}</span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <select
                        aria-label={`Update status for ${order.id}`}
                        value={order.orderStatus}
                        disabled={updatingOrderId === order.id}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#f4faf1] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-60"
                      >
                        {EDITABLE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#eaf5e6] dark:bg-[#1c3021] text-[#0d3c0e] dark:text-[#d2fb64]"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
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
            totalItems={filteredOrders.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Order Details Modal */}
      <Modal
        open={Boolean(liveSelectedOrder)}
        title={`Order ${liveSelectedOrder?.id || ''}`}
        subtitle={`${liveSelectedOrder?.customerName || ''} • Placed ${liveSelectedOrder?.orderDate || ''}`}
        onClose={() => setSelectedOrder(null)}
        maxWidth="max-w-2xl"
      >
        {liveSelectedOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#273d2c]">
                <p className="font-bold text-slate-500 uppercase text-[10px]">Delivery Address</p>
                <p className="mt-1 font-semibold text-[#0d3c0e] dark:text-white leading-relaxed">
                  {liveSelectedOrder.deliveryAddress}
                </p>
                <p className="mt-1 text-slate-500">Phone: {liveSelectedOrder.mobile}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#273d2c]">
                <p className="font-bold text-slate-500 uppercase text-[10px]">Payment & Status</p>
                <p className="mt-1 font-semibold">
                  Method: {liveSelectedOrder.paymentMethod} ({liveSelectedOrder.paymentStatus})
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span>Current Status:</span>
                  <StatusBadge status={liveSelectedOrder.orderStatus} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e3eee0] dark:border-[#243829] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f4faf1] dark:bg-[#19281d] text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Produce Item</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2">Unit Price</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff5ed] dark:divide-[#203324]">
                  {(liveSelectedOrder.items || []).map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="px-3 py-2.5 font-semibold">{item.name}</td>
                      <td className="px-3 py-2.5">
                        {item.qty} {item.unit}
                      </td>
                      <td className="px-3 py-2.5">₹{item.price}</td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        ₹{Number(item.qty) * Number(item.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between px-3 py-2.5 bg-[#f8fcf6] dark:bg-[#18281c] border-t border-[#e3eee0] dark:border-[#243829] font-extrabold text-sm">
                <span>Order Total</span>
                <span className="text-[#1b7a22] dark:text-[#d2fb64]">₹{liveSelectedOrder.totalAmount}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="text-xs font-bold">Update Order Status:</label>
              <select
                value={liveSelectedOrder.orderStatus}
                disabled={updatingOrderId === liveSelectedOrder.id}
                onChange={(e) => handleStatusChange(liveSelectedOrder.id, e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-60"
              >
                {EDITABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
