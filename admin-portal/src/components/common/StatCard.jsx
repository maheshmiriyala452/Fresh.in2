import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, trend, accent = 'green', onClick }) {
  const accentMap = {
    green: 'bg-[#eaf5e6] text-[#1b7a22] dark:bg-emerald-950/80 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  };

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card transition-all ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#1b7a22]/50' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0d3c0e] dark:text-emerald-50">{value}</p>
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentMap[accent] || accentMap.green}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      {(subtitle || trend) && (
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">{subtitle}</span>
          {trend && (
            <span className="font-bold text-[#1b7a22] dark:text-[#d2fb64]">{trend}</span>
          )}
        </div>
      )}
    </div>
  );
}
