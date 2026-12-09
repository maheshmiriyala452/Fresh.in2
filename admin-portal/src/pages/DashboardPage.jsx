import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  ShoppingBag,
  Apple,
  Users,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';

function formatKpiValue(val, status, formatter = (v) => v) {
  if (status === 'loading') return '...';
  if (status !== 'ready' || val === null || val === undefined) return '—';
  return formatter(val);
}

function getKpiSubtitle(status, readyText, pendingText = 'Backend API pending') {
  if (status === 'loading') return 'Fetching from backend...';
  if (status === 'error') return 'API request failed';
  if (status === 'ready') return readyText;
  return pendingText;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    dashboardStats,
    domainStatus,
    backendConnected,
    refreshBackendData,
    orders,
    products,
    inventoryItems,
    customers,
    analyticsData,
    theme,
  } = useAdmin();
  const [revenuePeriod, setRevenuePeriod] = useState('weekly');

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#243829' : '#e6efe4';
  const axisTick = isDark ? '#9db5a1' : '#5f7063';

  const chartData = useMemo(
    () => (revenuePeriod === 'monthly' ? analyticsData.monthly : analyticsData.weekly) || [],
    [revenuePeriod, analyticsData]
  );

  const recentOrders = useMemo(() => orders.slice(0, 5), [orders]);

  const topProducts = useMemo(
    () =>
      [...products]
        .filter((p) => Number(p.soldCount || 0) > 0)
        .sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0))
        .slice(0, 5),
    [products]
  );

  const lowStockAlerts = useMemo(
    () =>
      inventoryItems
        .filter(
          (p) =>
            p.availability === 'Low Stock' ||
            p.availability === 'Out of Stock' ||
            Number(p.stock || 0) <= Number(p.lowStockThreshold || 20)
        )
        .slice(0, 5),
    [inventoryItems]
  );

  const recentCustomers = useMemo(() => customers.slice(0, 5), [customers]);

  const anyUnavailable =
    domainStatus.orders.status === 'unavailable' ||
    domainStatus.customers.status === 'unavailable' ||
    domainStatus.analytics.status === 'unavailable';

  return (
    <div className="space-y-6">
      {!backendConnected && anyUnavailable && (
        <StateBanner
          type="unavailable"
          title="Backend API Integration Pending"
          message="All predefined dummy business data has been removed. Orders, revenue, customers, inventory, and sales analytics will populate automatically once the backend APIs are connected."
          onRetry={refreshBackendData}
        />
      )}

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
        <StatCard
          title="Total Revenue"
          value={formatKpiValue(
            dashboardStats.totalRevenue,
            dashboardStats.revenueStatus,
            (v) => `₹${Number(v).toLocaleString('en-IN')}`
          )}
          subtitle={getKpiSubtitle(
            dashboardStats.revenueStatus,
            dashboardStats.totalRevenue === 0 ? 'No paid orders yet' : 'Verified revenue',
            'Orders & Payments API pending'
          )}
          icon={IndianRupee}
          onClick={() => navigate('/reports')}
        />
        <StatCard
          title="Total Orders"
          value={formatKpiValue(dashboardStats.totalOrders, dashboardStats.ordersStatus)}
          subtitle={getKpiSubtitle(
            dashboardStats.ordersStatus,
            dashboardStats.totalOrders === 0 ? 'No orders placed yet' : 'Verified backend orders',
            'Orders API pending'
          )}
          icon={ShoppingBag}
          onClick={() => navigate('/orders')}
        />
        <StatCard
          title="Total Products"
          value={formatKpiValue(dashboardStats.totalProducts, dashboardStats.productsStatus)}
          subtitle={getKpiSubtitle(
            dashboardStats.productsStatus,
            domainStatus.products.readOnly
              ? 'Shared canonical catalog (read-only)'
              : 'Verified backend SKUs',
            'Products API pending'
          )}
          icon={Apple}
          onClick={() => navigate('/products')}
        />
        <StatCard
          title="Total Customers"
          value={formatKpiValue(dashboardStats.totalCustomers, dashboardStats.customersStatus)}
          subtitle={getKpiSubtitle(
            dashboardStats.customersStatus,
            dashboardStats.totalCustomers === 0 ? 'No registered users yet' : 'Registered accounts',
            'Customers API pending'
          )}
          icon={Users}
          onClick={() => navigate('/customers')}
        />
        <StatCard
          title="Pending Orders"
          value={formatKpiValue(dashboardStats.pendingOrders, dashboardStats.ordersStatus)}
          subtitle={getKpiSubtitle(
            dashboardStats.ordersStatus,
            'Awaiting fulfillment',
            'Orders API pending'
          )}
          icon={Clock}
          accent="amber"
          onClick={() => navigate('/orders')}
        />
        <StatCard
          title="Low Stock Products"
          value={formatKpiValue(dashboardStats.lowStockProducts, dashboardStats.inventoryStatus)}
          subtitle={getKpiSubtitle(
            dashboardStats.inventoryStatus,
            'Below hub threshold',
            'Inventory API pending'
          )}
          icon={AlertTriangle}
          accent="rose"
          onClick={() => navigate('/inventory')}
        />
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
                <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">
                  Revenue & Sales Analytics
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Calculated from verified backend order and payment records
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#f0f7e6] dark:bg-[#192b1d] border border-[#dcead8] dark:border-[#273d2c]">
              {['weekly', 'monthly'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRevenuePeriod(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                    revenuePeriod === tab
                      ? 'bg-[#0d3c0e] text-[#d2fb64] shadow-sm'
                      : 'text-[#1c5228] dark:text-emerald-200 hover:bg-white/60 dark:hover:bg-white/5'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {domainStatus.analytics.status === 'loading' ? (
            <StateBanner type="loading" title="Loading analytics..." />
          ) : domainStatus.analytics.status === 'error' ? (
            <StateBanner
              type="error"
              title="Analytics Unavailable"
              message={domainStatus.analytics.error}
              onRetry={refreshBackendData}
            />
          ) : domainStatus.analytics.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Analytics API Integration Pending"
              message="Revenue charts will render automatically once backend Order, Payment, and Analytics APIs are connected."
            />
          ) : chartData.length === 0 ? (
            <StateBanner
              type="empty"
              title="No revenue records yet"
              message="Verified weekly and monthly revenue curves will appear after customers place paid orders."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="freshRevenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1b7a22" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#1b7a22" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="label" tick={{ fill: axisTick, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: axisTick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : `₹${(v / 1000).toFixed(0)}k`)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#142417' : '#ffffff',
                      borderColor: isDark ? '#273d2c' : '#dcead8',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                    formatter={(value, name) => [
                      name === 'revenue' ? `₹${Number(value).toLocaleString('en-IN')}` : value,
                      name === 'revenue' ? 'Revenue' : 'Orders',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#1b7a22"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#freshRevenueFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Orders Volume Bar Chart */}
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="mb-4">
            <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">
              Order Volume Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Verified order count ({revenuePeriod})
            </p>
          </div>

          {domainStatus.analytics.status === 'loading' ? (
            <StateBanner type="loading" title="Loading trend..." />
          ) : domainStatus.analytics.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Order Analytics Pending"
              message="Order trend charts require connected Orders and Analytics APIs."
            />
          ) : chartData.length === 0 ? (
            <StateBanner
              type="empty"
              title="No order volume yet"
              message="Verified order counts will populate here once orders are placed."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 6, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisTick, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: axisTick, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#142417' : '#ffffff',
                      borderColor: isDark ? '#273d2c' : '#dcead8',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="orders" fill="#2e8b34" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders + Top Selling Products */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">Recent Orders</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Latest verified customer orders</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
            >
              View All Orders <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {domainStatus.orders.status === 'loading' ? (
            <StateBanner type="loading" title="Loading recent orders..." />
          ) : domainStatus.orders.status === 'error' ? (
            <StateBanner
              type="error"
              title="Orders Request Failed"
              message={domainStatus.orders.error}
              onRetry={refreshBackendData}
            />
          ) : domainStatus.orders.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Orders API Pending"
              message="Backend API integration is pending. Order information will appear once the backend is connected."
            />
          ) : recentOrders.length === 0 ? (
            <StateBanner
              type="empty"
              title="No orders have been placed yet."
              message="New customer orders from the Fresh.in storefront will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-[11px] uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Order ID</th>
                    <th className="py-2.5 pr-3">Customer</th>
                    <th className="py-2.5 pr-3">Items</th>
                    <th className="py-2.5 pr-3">Total</th>
                    <th className="py-2.5 pr-3">Payment</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#f9fcf8] dark:hover:bg-[#18291c]">
                      <td className="py-3 pr-3 font-bold text-[#0d3c0e] dark:text-emerald-200">{order.id}</td>
                      <td className="py-3 pr-3 font-medium">{order.customerName}</td>
                      <td className="py-3 pr-3 text-xs text-slate-500 dark:text-slate-400">
                        {(order.items || []).length} items
                      </td>
                      <td className="py-3 pr-3 font-bold">₹{order.totalAmount}</td>
                      <td className="py-3 pr-3 text-xs">{order.paymentMethod}</td>
                      <td className="py-3">
                        <StatusBadge status={order.orderStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top-Selling Products */}
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">Top-Selling Products</h2>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
            >
              Manage
            </button>
          </div>

          {domainStatus.products.status === 'loading' ? (
            <StateBanner type="loading" title="Loading top products..." />
          ) : domainStatus.products.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Products API Pending"
              message="Top-selling produce will rank once backend product and sales records are connected."
            />
          ) : topProducts.length === 0 ? (
            <StateBanner
              type="empty"
              title="No sales rankings yet"
              message="Product rankings will appear once customer orders are recorded."
            />
          ) : (
            <div className="space-y-3">
              {topProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#f8fcf6] dark:bg-[#18281c] border border-[#eaf2e8] dark:border-[#243829]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={p.image}
                      alt={p.name}
                      className="w-10 h-10 rounded-lg object-contain bg-white dark:bg-[#111c13] p-1 border border-[#e5eee3] dark:border-[#243829] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0d3c0e] dark:text-white truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.soldCount} sold • ₹{p.price}/{p.unit}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={p.availability} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock Alerts + Recent Customer Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">Low-Stock Alerts</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Produce needing urgent replenishment</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
            >
              Update Stock <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {domainStatus.inventory.status === 'loading' ? (
            <StateBanner type="loading" title="Loading inventory alerts..." />
          ) : domainStatus.inventory.status === 'error' ? (
            <StateBanner
              type="error"
              title="Inventory Request Failed"
              message={domainStatus.inventory.error}
              onRetry={refreshBackendData}
            />
          ) : domainStatus.inventory.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Inventory Data Unavailable"
              message="Low-stock alerts require the backend Inventory API."
            />
          ) : lowStockAlerts.length === 0 ? (
            <StateBanner
              type="empty"
              title="All SKUs adequately stocked"
              message="No low-stock or out-of-stock produce items detected."
            />
          ) : (
            <div className="space-y-2.5">
              {lowStockAlerts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0d3c0e] dark:text-white truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.market}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                      {item.stock} {item.unit} left
                    </span>
                    <StatusBadge status={item.availability} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Customer Activity */}
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">
                Recent Customer Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Latest registered shopper records</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
            >
              All Customers <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {domainStatus.customers.status === 'loading' ? (
            <StateBanner type="loading" title="Loading customer activity..." />
          ) : domainStatus.customers.status === 'error' ? (
            <StateBanner
              type="error"
              title="Customers Request Failed"
              message={domainStatus.customers.error}
              onRetry={refreshBackendData}
            />
          ) : domainStatus.customers.status !== 'ready' ? (
            <StateBanner
              type="unavailable"
              title="Customers API Pending"
              message="Registered customer activity will display once the Customers API is connected."
            />
          ) : recentCustomers.length === 0 ? (
            <StateBanner
              type="empty"
              title="No customers registered yet"
              message="Customer activity will appear once shoppers register on Fresh.in."
            />
          ) : (
            <div className="space-y-2.5">
              {recentCustomers.map((cust) => (
                <div
                  key={cust.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#f8fcf6] dark:bg-[#18281c] border border-[#eaf2e8] dark:border-[#243829]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0d3c0e] dark:text-white">
                      {cust.name}{' '}
                      {cust.city ? <span className="font-normal text-slate-500">({cust.city})</span> : null}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {cust.recentAction || cust.email}
                    </p>
                  </div>
                  <StatusBadge status={cust.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
