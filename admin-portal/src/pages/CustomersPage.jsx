import React, { useState, useMemo } from 'react';
import { Users, Search, Eye } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';

export default function CustomersPage() {
  const { customers, orders, domainStatus, refreshBackendData, updateCustomerStatus } = useAdmin();
  const customersStatus = domainStatus.customers;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const pageSize = 6;

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.email} ${c.mobile} ${c.city} ${c.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedCustomers = filteredCustomers.slice((safePage - 1) * pageSize, safePage * pageSize);

  const liveCustomer = selectedCustomer
    ? customers.find((c) => c.id === selectedCustomer.id) || selectedCustomer
    : null;

  const customerOrders = useMemo(() => {
    if (!liveCustomer) return [];
    return orders.filter(
      (o) => o.customerId === liveCustomer.id || o.customerName === liveCustomer.name
    );
  }, [orders, liveCustomer]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Customer Directory {customersStatus.status === 'ready' ? `(${filteredCustomers.length})` : ''}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search verified Fresh.in customers, inspect spend history, and manage account statuses
          </p>
        </div>

        {customersStatus.status === 'ready' && (
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name, email, mobile..."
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
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>
        )}
      </div>

      {customersStatus.status === 'loading' ? (
        <StateBanner
          type="loading"
          title="Loading customers..."
          message="Retrieving registered customer accounts from backend."
        />
      ) : customersStatus.status === 'error' ? (
        <StateBanner
          type="error"
          title="Unable to Load Customers"
          message={customersStatus.error}
          onRetry={refreshBackendData}
        />
      ) : customersStatus.status !== 'ready' ? (
        <StateBanner
          type="unavailable"
          title="Backend API integration is pending."
          message="Customer accounts and activity will appear once the backend Customers API is connected."
          onRetry={refreshBackendData}
        />
      ) : customers.length === 0 ? (
        <StateBanner
          type="empty"
          title="No customers have registered yet."
          message="Registered Fresh.in shopper profiles will appear here once customers create accounts."
        />
      ) : pagedCustomers.length === 0 ? (
        <StateBanner
          type="empty"
          title="No matching customers"
          message="Try adjusting your search query or account status filter."
        />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Customer</th>
                  <th className="py-3 pr-4">Email & Mobile</th>
                  <th className="py-3 pr-4">Registered</th>
                  <th className="py-3 pr-4">Orders</th>
                  <th className="py-3 pr-4">Total Spending</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                {pagedCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p className="font-bold text-[#0d3c0e] dark:text-white">{c.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.id} {c.city ? `• ${c.city}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs whitespace-nowrap">
                      <p className="font-medium">{c.email}</p>
                      <p className="text-slate-500">{c.mobile}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500 whitespace-nowrap">{c.registeredAt}</td>
                    <td className="py-3 pr-4 font-bold">{c.totalOrders ?? 0}</td>
                    <td className="py-3 pr-4 font-extrabold text-[#1b7a22] dark:text-[#d2fb64]">
                      ₹{Number(c.totalSpend || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#eaf5e6] dark:bg-[#1c3021] text-[#0d3c0e] dark:text-[#d2fb64]"
                      >
                        <Eye className="w-3.5 h-3.5" /> Details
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
            totalItems={filteredCustomers.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(liveCustomer)}
        title={liveCustomer?.name || 'Customer Details'}
        subtitle={`${liveCustomer?.id || ''}${liveCustomer?.city ? ` • ${liveCustomer.city}` : ''}`}
        onClose={() => setSelectedCustomer(null)}
        maxWidth="max-w-xl"
      >
        {liveCustomer && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#273d2c]">
                <p className="text-slate-500">Contact</p>
                <p className="font-bold mt-1">{liveCustomer.email}</p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{liveCustomer.mobile}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#273d2c]">
                <p className="text-slate-500">Lifetime Value</p>
                <p className="font-extrabold text-base text-[#1b7a22] dark:text-[#d2fb64] mt-0.5">
                  ₹{Number(liveCustomer.totalSpend || 0).toLocaleString('en-IN')}
                </p>
                <p className="text-slate-600 dark:text-slate-300">{liveCustomer.totalOrders ?? 0} total orders</p>
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1.5">Account Status Control</label>
              <div className="flex flex-wrap gap-2">
                {['Active', 'Inactive', 'Blocked'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateCustomerStatus(liveCustomer.id, st).catch(() => {})}
                    className={`px-3 py-1.5 rounded-lg font-bold border ${
                      liveCustomer.status === st
                        ? 'bg-[#0d3c0e] text-[#d2fb64] border-[#0d3c0e]'
                        : 'bg-white dark:bg-[#18281c] border-[#dce8da] dark:border-[#273d2c]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-bold mb-2">Verified Orders for {liveCustomer.name}</p>
              {customerOrders.length === 0 ? (
                <p className="text-slate-500 py-3">No orders placed by this customer yet.</p>
              ) : (
                <div className="space-y-2">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#f8fcf6] dark:bg-[#18281c] border border-[#e3eee0] dark:border-[#243829]"
                    >
                      <div>
                        <p className="font-bold text-[#0d3c0e] dark:text-white">{ord.id}</p>
                        <p className="text-slate-500">{ord.orderDate}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold">₹{ord.totalAmount}</span>
                        <StatusBadge status={ord.orderStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
