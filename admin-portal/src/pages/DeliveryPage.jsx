import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  PackageCheck,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import Pagination from '../components/common/Pagination';
import StateBanner from '../components/common/StateBanner';
import Modal from '../components/common/Modal';
import { useAdmin } from '../context/AdminContext';
import { DELIVERY_STATUS_OPTIONS } from '../services/deliveryService';

const PENDING_DELIVERY_STATUSES = new Set([
  'Pending',
  'Awaiting Dispatch',
  'Partner Assigned',
  'Sorting at Hub',
  'Ready for Pickup',
]);

const TRANSIT_DELIVERY_STATUSES = new Set(['In Transit', 'Out for Delivery']);
const DELIVERED_STATUSES = new Set(['Delivered', 'Delivered at Doorstep']);
const CANCELLED_STATUSES = new Set(['Cancelled', 'Cancelled by Customer']);

export default function DeliveryPage() {
  const navigate = useNavigate();
  const {
    deliveries = [],
    deliveryPartners = [],
    domainStatus,
    catalogLoading,
    refreshBackendData,
    updateDeliveryInfo,
  } = useAdmin();

  const deliveryStatus = domainStatus?.delivery || { status: 'unavailable' };
  const deliveryReady = deliveryStatus.status === 'ready';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const pageSize = 6;

  const safeDeliveries = useMemo(
    () => (Array.isArray(deliveries) ? deliveries : []),
    [deliveries]
  );

  const deliveryMetrics = useMemo(() => {
    if (!deliveryReady) {
      return {
        total: '—',
        pending: '—',
        inTransit: '—',
        delivered: '—',
        cancelled: '—',
      };
    }

    return {
      total: safeDeliveries.length,
      pending: safeDeliveries.filter((d) =>
        PENDING_DELIVERY_STATUSES.has(d.deliveryStatus || d.status)
      ).length,
      inTransit: safeDeliveries.filter((d) =>
        TRANSIT_DELIVERY_STATUSES.has(d.deliveryStatus || d.status)
      ).length,
      delivered: safeDeliveries.filter((d) =>
        DELIVERED_STATUSES.has(d.deliveryStatus || d.status)
      ).length,
      cancelled: safeDeliveries.filter((d) =>
        CANCELLED_STATUSES.has(d.deliveryStatus || d.status)
      ).length,
    };
  }, [deliveryReady, safeDeliveries]);

  const filteredDeliveries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeDeliveries.filter((d) => {
      const currentStatus = d.deliveryStatus || d.status || '';
      if (statusFilter !== 'All' && currentStatus !== statusFilter) return false;
      if (q) {
        const hay = `${d.orderId || d.id || ''} ${d.customerName || ''} ${d.deliveryAddress || ''} ${
          d.deliveryPartner || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [safeDeliveries, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDeliveries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedDeliveries = filteredDeliveries.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const subtitleLabel =
    deliveryStatus.status === 'loading'
      ? 'Fetching delivery records...'
      : deliveryStatus.status === 'error'
        ? 'API request failed'
        : deliveryReady
          ? 'Verified backend delivery feed'
          : 'Backend API pending';

  return (
    <div className="space-y-5">
      {/* Page Header Card */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
              Delivery Management {deliveryReady ? `(${filteredDeliveries.length})` : ''}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Coordinate dispatch queues, assign delivery partners, and track doorstep order fulfillment across Fresh.in hubs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshBackendData}
              disabled={catalogLoading}
              aria-label="Refresh Deliveries"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f0f7e6] dark:bg-[#192b1d] border border-[#dce8da] dark:border-[#273d2c] text-[#0d3c0e] dark:text-[#d2fb64] text-xs font-bold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold hover:opacity-95 transition-opacity"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Dashboard
            </button>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              disabled={!deliveryReady}
              placeholder={
                deliveryReady
                  ? 'Search order ID, customer, partner, area...'
                  : 'Delivery search enabled once API connects'
              }
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-60"
            />
          </div>

          <select
            disabled={!deliveryReady}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-60"
          >
            <option value="All">All Delivery Statuses</option>
            {DELIVERY_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Delivery Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Deliveries"
          value={deliveryMetrics.total}
          subtitle={subtitleLabel}
          icon={PackageCheck}
          accent="green"
        />
        <StatCard
          title="Pending Deliveries"
          value={deliveryMetrics.pending}
          subtitle={subtitleLabel}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="In Transit"
          value={deliveryMetrics.inTransit}
          subtitle={subtitleLabel}
          icon={Truck}
          accent="sky"
        />
        <StatCard
          title="Delivered"
          value={deliveryMetrics.delivered}
          subtitle={subtitleLabel}
          icon={CheckCircle2}
          accent="green"
        />
        <StatCard
          title="Cancelled"
          value={deliveryMetrics.cancelled}
          subtitle={subtitleLabel}
          icon={XCircle}
          accent="rose"
        />
      </div>

      {/* API Status Banner */}
      {deliveryStatus.status === 'loading' && (
        <StateBanner type="loading" title="Loading delivery records..." />
      )}
      {deliveryStatus.status === 'error' && (
        <StateBanner
          type="error"
          title="Unable to Load Deliveries"
          message={deliveryStatus.error}
          onRetry={refreshBackendData}
        />
      )}
      {!deliveryReady &&
        deliveryStatus.status !== 'loading' &&
        deliveryStatus.status !== 'error' && (
          <StateBanner
            type="unavailable"
            title="Backend Integration Pending"
            message="Delivery management data will be available once the backend API is connected."
            onRetry={refreshBackendData}
          />
        )}

      {/* Delivery Table (always structured cleanly, zero fake rows) */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-3">Order ID</th>
                <th className="py-3 pr-3">Customer Name</th>
                <th className="py-3 pr-3">Delivery Address</th>
                <th className="py-3 pr-3">Assigned Delivery Partner</th>
                <th className="py-3 pr-3">Delivery Status</th>
                <th className="py-3 pr-3">Order Date</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
              {!deliveryReady ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center">
                    <Truck className="w-8 h-8 mx-auto text-[#1b7a22]/60 dark:text-[#d2fb64]/60 mb-2" />
                    <p className="text-sm font-bold text-[#0d3c0e] dark:text-white">
                      Delivery management data will be available once the backend API is connected.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Verified dispatch assignments, rider tracking, and delivery status updates will appear here automatically after backend integration.
                    </p>
                  </td>
                </tr>
              ) : safeDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center">
                    <Truck className="w-8 h-8 mx-auto text-[#1b7a22]/60 dark:text-[#d2fb64]/60 mb-2" />
                    <p className="text-sm font-bold text-[#0d3c0e] dark:text-white">
                      No deliveries scheduled yet.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Dispatch records will populate once verified customer orders are assigned for delivery.
                    </p>
                  </td>
                </tr>
              ) : pagedDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No deliveries match your current search or status filter.
                  </td>
                </tr>
              ) : (
                pagedDeliveries.map((ord) => {
                  const displayOrderId = ord.orderId || ord.id;
                  const displayPartner = ord.deliveryPartner || 'Unassigned';
                  const displayStatus = ord.deliveryStatus || ord.status || 'Awaiting Dispatch';
                  const displayDate = ord.orderDate || ord.createdAt || '—';
                  return (
                    <tr key={displayOrderId} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                      <td className="py-3 pr-3 font-extrabold text-[#0d3c0e] dark:text-emerald-200 whitespace-nowrap">
                        {displayOrderId}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-semibold">{ord.customerName || '—'}</p>
                        {ord.mobile && <p className="text-[11px] text-slate-400">{ord.mobile}</p>}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-300 max-w-[220px]">
                        {ord.deliveryAddress || '—'}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <select
                          aria-label={`Assign partner for ${displayOrderId}`}
                          value={displayPartner}
                          onChange={(e) =>
                            updateDeliveryInfo(displayOrderId, { deliveryPartner: e.target.value })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#f4faf1] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                        >
                          <option value="Unassigned">Unassigned</option>
                          {deliveryPartners.map((dp) => (
                            <option key={dp.id || dp.name} value={dp.name}>
                              {dp.name}
                              {dp.zone ? ` (${dp.zone})` : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Update delivery status for ${displayOrderId}`}
                            value={displayStatus}
                            onChange={(e) =>
                              updateDeliveryInfo(displayOrderId, { deliveryStatus: e.target.value })
                            }
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#f4faf1] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                          >
                            {DELIVERY_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <StatusBadge status={displayStatus} />
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {displayDate}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedDelivery(ord)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#eaf5e6] dark:bg-[#192b1d] text-[#1b7a22] dark:text-[#d2fb64] hover:opacity-90"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {deliveryReady && filteredDeliveries.length > 0 && (
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredDeliveries.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}
      </div>

      {/* Delivery Details Modal */}
      <Modal
        open={Boolean(selectedDelivery)}
        title={
          selectedDelivery
            ? `Delivery Details (${selectedDelivery.orderId || selectedDelivery.id})`
            : ''
        }
        subtitle={
          selectedDelivery?.estimatedDelivery
            ? `ETA: ${selectedDelivery.estimatedDelivery}`
            : 'Verified delivery record'
        }
        onClose={() => setSelectedDelivery(null)}
      >
        {selectedDelivery && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c]">
              <div>
                <p className="text-slate-400">Customer Name</p>
                <p className="font-bold mt-0.5">{selectedDelivery.customerName || '—'}</p>
              </div>
              <div>
                <p className="text-slate-400">Order Date</p>
                <p className="font-bold mt-0.5">
                  {selectedDelivery.orderDate || selectedDelivery.createdAt || '—'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-slate-400">Delivery Address</p>
                <p className="font-semibold mt-0.5">{selectedDelivery.deliveryAddress || '—'}</p>
              </div>
              <div>
                <p className="text-slate-400">Assigned Delivery Partner</p>
                <p className="font-bold mt-0.5">
                  {selectedDelivery.deliveryPartner || 'Unassigned'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Delivery Status</p>
                <div className="mt-0.5">
                  <StatusBadge
                    status={
                      selectedDelivery.deliveryStatus ||
                      selectedDelivery.status ||
                      'Awaiting Dispatch'
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
