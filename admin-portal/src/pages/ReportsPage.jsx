import React, { useState, useMemo } from 'react';
import { BarChart3, Download } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import StatCard from '../components/common/StatCard';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { buildCsvDownload } from '../services/reportService';

const PIE_COLORS = ['#16a34a', '#22c55e', '#4ade80', '#84cc16', '#d2fb64'];

export default function ReportsPage() {
  const {
    products,
    orders,
    customers,
    analyticsData,
    domainStatus,
    refreshBackendData,
    theme,
    showToast,
  } = useAdmin();
  const [timeframe, setTimeframe] = useState('weekly');

  const analyticsStatus = domainStatus.analytics;
  const ordersReady = domainStatus.orders.status === 'ready';
  const customersReady = domainStatus.customers.status === 'ready';
  const productsReady = domainStatus.products.status === 'ready';

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#243829' : '#e6efe4';
  const axisTick = isDark ? '#9db5a1' : '#5f7063';

  const seriesData = useMemo(
    () => analyticsData[timeframe] || [],
    [analyticsData, timeframe]
  );

  const categorySales = useMemo(
    () => analyticsData.categorySales || [],
    [analyticsData]
  );

  const bestSelling = useMemo(
    () =>
      [...products]
        .filter((p) => Number(p.soldCount || 0) > 0)
        .sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0))
        .slice(0, 6),
    [products]
  );

  const orderStats = useMemo(() => {
    const delivered = ordersReady ? orders.filter((o) => o.orderStatus === 'Delivered').length : null;
    const cancelled = ordersReady ? orders.filter((o) => o.orderStatus === 'Cancelled').length : null;
    const avgBasket =
      ordersReady && orders.length > 0
        ? Math.round(orders.reduce((s, o) => s + Number(o.totalAmount || 0), 0) / orders.length)
        : ordersReady
          ? 0
          : null;
    const repeatRate =
      customersReady && customers.length > 0
        ? Math.round((customers.filter((c) => Number(c.totalOrders || 0) > 1).length / customers.length) * 100)
        : customersReady
          ? 0
          : null;
    return { delivered, cancelled, avgBasket, repeatRate };
  }, [ordersReady, customersReady, orders, customers]);

  const canExportCsv = analyticsStatus.status === 'ready' && seriesData.length > 0;

  const handleExportCsv = () => {
    if (!canExportCsv) return;
    buildCsvDownload(
      `freshin-${timeframe}-sales-report.csv`,
      ['Period', 'Revenue (INR)', 'Orders', 'Active Customers'],
      seriesData.map((r) => [r.label, r.revenue, r.orders, r.customers])
    );
    showToast(`Exported ${timeframe} sales report CSV`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Timeframe Filters */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Sales Reports & Marketplace Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily, weekly, and monthly revenue, category share, and verified order analytics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-[#f0f7e6] dark:bg-[#192b1d] border border-[#dcead8] dark:border-[#273d2c]">
            {['daily', 'weekly', 'monthly'].map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                  timeframe === tf
                    ? 'bg-[#0d3c0e] text-[#d2fb64]'
                    : 'text-[#1c5228] dark:text-emerald-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!canExportCsv}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b7a22] text-white text-xs font-bold hover:bg-[#145d1a] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Order Statistics KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Average Order Value"
          value={orderStats.avgBasket !== null ? `₹${orderStats.avgBasket}` : '—'}
          subtitle={ordersReady ? 'Verified order average' : 'Orders API pending'}
        />
        <StatCard
          title="Delivered Orders"
          value={orderStats.delivered !== null ? orderStats.delivered : '—'}
          subtitle={ordersReady ? 'Completed orders' : 'Orders API pending'}
        />
        <StatCard
          title="Cancelled Orders"
          value={orderStats.cancelled !== null ? orderStats.cancelled : '—'}
          subtitle={ordersReady ? 'Cancelled records' : 'Orders API pending'}
          accent="amber"
        />
        <StatCard
          title="Repeat Customer Rate"
          value={orderStats.repeatRate !== null ? `${orderStats.repeatRate}%` : '—'}
          subtitle={customersReady ? 'Customers with 2+ orders' : 'Customers API pending'}
        />
      </div>

      {/* Revenue & Customer Trends + Category Share */}
      {analyticsStatus.status === 'loading' ? (
        <StateBanner type="loading" title="Loading analytics reports..." />
      ) : analyticsStatus.status === 'error' ? (
        <StateBanner
          type="error"
          title="Unable to Load Analytics Reports"
          message={analyticsStatus.error}
          onRetry={refreshBackendData}
        />
      ) : analyticsStatus.status !== 'ready' ? (
        <StateBanner
          type="unavailable"
          title="Sales Analytics API Integration Pending"
          message="Revenue trends, category share, and best-selling SKU reports will render from verified order and payment data once backend APIs are connected."
          onRetry={refreshBackendData}
        />
      ) : seriesData.length === 0 && categorySales.length === 0 ? (
        <StateBanner
          type="empty"
          title="No verified sales analytics yet"
          message="Analytics charts will populate automatically after verified customer orders are placed."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
            <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white mb-3">
              {timeframe.charAt(0).toUpperCase() + timeframe.slice(1)} Sales & Customer Trends
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={seriesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="label" tick={{ fill: axisTick, fontSize: 12 }} />
                  <YAxis yAxisId="left" tick={{ fill: axisTick, fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: axisTick, fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#142417' : '#ffffff',
                      borderColor: isDark ? '#273d2c' : '#dcead8',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Legend />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue (₹)"
                    stroke="#22c55e"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="customers"
                    name="Purchasing Customers"
                    stroke="#a3e635"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
            <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white mb-3">
              Category-Wise Sales Share
            </h3>
            {categorySales.length === 0 ? (
              <StateBanner type="empty" title="No category sales yet" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySales}
                      dataKey="sales"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={3}
                      isAnimationActive={false}
                    >
                      {categorySales.map((entry, idx) => (
                        <Cell key={entry.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                      contentStyle={{
                        backgroundColor: isDark ? '#142417' : '#ffffff',
                        borderColor: isDark ? '#273d2c' : '#dcead8',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Category Bar + Best Selling Produce Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white mb-4">
            Orders by Produce Category
          </h3>
          {analyticsStatus.status !== 'ready' ? (
            <StateBanner type="unavailable" title="Analytics API Pending" />
          ) : categorySales.length === 0 ? (
            <StateBanner type="empty" title="No category order counts yet" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySales} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" tick={{ fill: axisTick, fontSize: 11 }} />
                  <YAxis type="category" dataKey="category" width={115} tick={{ fill: axisTick, fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#142417' : '#ffffff',
                      borderColor: isDark ? '#273d2c' : '#dcead8',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="orders" name="Orders" fill="#22c55e" radius={[0, 6, 6, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card">
          <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white mb-4">
            Best-Selling Produce SKUs
          </h3>
          {!productsReady ? (
            <StateBanner type="unavailable" title="Products API Pending" />
          ) : bestSelling.length === 0 ? (
            <StateBanner type="empty" title="No best-selling produce data yet" message="Sales rankings will populate once verified orders are completed." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e8f0e6] dark:border-[#223626] text-slate-500 uppercase">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Units Sold</th>
                    <th className="py-2 text-right">Verified Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff5ed] dark:divide-[#1e3123]">
                  {bestSelling.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-bold text-[#0d3c0e] dark:text-white">{p.name}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{p.category}</td>
                      <td className="py-2.5 pr-3 font-bold">{p.soldCount}</td>
                      <td className="py-2.5 text-right font-extrabold text-[#1b7a22] dark:text-[#d2fb64]">
                        ₹{(Number(p.price) * Number(p.soldCount)).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
