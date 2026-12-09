import React, { useState, useMemo } from 'react';
import { Truck, Search, Clock } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Pagination from '../components/common/Pagination';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { DELIVERY_STATUS_OPTIONS } from '../services/deliveryService';

export default function DeliveryPage() {
  const { deliveries, deliveryPartners, domainStatus, refreshBackendData, updateDeliveryInfo } = useAdmin();
  const deliveryStatus = domainStatus.delivery;
  const deliveryReady = deliveryStatus.status === 'ready';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const filteredDeliveries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliveries.filter((o) => {
      if (statusFilter !== 'All' && o.deliveryStatus !== statusFilter) return false;
      if (q) {
        const hay = `${o.id} ${o.customerName} ${o.deliveryAddress} ${o.deliveryPartner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDeliveries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedDeliveries = filteredDeliveries.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Delivery Dispatch & Tracking {deliveryReady ? `(${filteredDeliveries.length})` : ''}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assign delivery riders, update delivery progress, and monitor ETA
          </p>
        </div>

        {deliveryReady && (
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search order, partner, area..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
            >
              <option value="All">All Delivery Statuses</option>
              {DELIVERY_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {deliveryStatus.status === 'loading' ? (
        <StateBanner type="loading" title="Loading deliveries..." />
      ) : deliveryStatus.status === 'error' ? (
        <StateBanner type="error" title="Unable to Load Deliveries" message={deliveryStatus.error} onRetry={refreshBackendData} />
      ) : !deliveryReady ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Delivery schedules and partner assignments will appear once the backend Delivery API is connected."
          onRetry={refreshBackendData}
        />
      ) : deliveries.length === 0 ? (
        <StateBanner
          type="empty"
          title="No deliveries scheduled yet."
          message="Dispatch assignments will populate here once verified customer orders are ready for delivery."
        />
      ) : pagedDeliveries.length === 0 ? (
        <StateBanner
          type="empty"
          title="No deliveries match your filter"
          message="Change the delivery status filter or search query to inspect dispatches."
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-3">Order ID</th>
                  <th className="py-3 pr-3">Customer</th>
                  <th className="py-3 pr-3">Delivery Address</th>
                  <th className="py-3 pr-3">Delivery Partner</th>
                  <th className="py-3 pr-3">ETA</th>
                  <th className="py-3">Delivery Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                {pagedDeliveries.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                    <td className="py-3 pr-3 font-extrabold text-[#0d3c0e] dark:text-emerald-200 whitespace-nowrap">
                      {ord.id}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <p className="font-semibold">{ord.customerName}</p>
                      <p className="text-[11px] text-slate-400">{ord.mobile}</p>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-300 max-w-[220px]">
                      {ord.deliveryAddress}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <select
                        aria-label={`Assign partner for ${ord.id}`}
                        value={ord.deliveryPartner}
                        onChange={(e) =>
                          updateDeliveryInfo(ord.id, { deliveryPartner: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#f4faf1] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                      >
                        <option value="Unassigned">Unassigned</option>
                        {deliveryPartners.map((dp) => (
                          <option key={dp.id} value={dp.name}>
                            {dp.name} ({dp.zone})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1c5228] dark:text-[#d2fb64]">
                        <Clock className="w-3.5 h-3.5" />
                        {ord.estimatedDelivery}
                      </span>
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Update delivery status for ${ord.id}`}
                          value={ord.deliveryStatus}
                          onChange={(e) =>
                            updateDeliveryInfo(ord.id, { deliveryStatus: e.target.value })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#f4faf1] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                        >
                          {DELIVERY_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <StatusBadge status={ord.deliveryStatus} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredDeliveries.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
