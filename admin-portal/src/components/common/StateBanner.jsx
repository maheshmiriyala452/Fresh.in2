import React from 'react';
import { Loader2, Inbox, AlertCircle, PlugZap, RefreshCw } from 'lucide-react';

export default function StateBanner({
  type = 'empty',
  title,
  message,
  action,
  onRetry,
  retryLabel = 'Retry Connection',
}) {
  const retryButton =
    !action && typeof onRetry === 'function' ? (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0d3c0e] hover:bg-[#145d1a] text-[#d2fb64] text-xs font-bold transition-colors"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        {retryLabel}
      </button>
    ) : null;

  if (type === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626]">
        <Loader2 className="w-8 h-8 animate-spin text-[#1b7a22] dark:text-[#d2fb64]" />
        <p className="mt-3 text-sm font-bold text-[#0d3c0e] dark:text-white">{title || 'Loading...'}</p>
        {message && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{message}</p>}
      </div>
    );
  }

  if (type === 'unavailable' || type === 'pending') {
    return (
      <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60">
        <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-700 dark:text-amber-300">
          <PlugZap className="w-5 h-5" />
        </div>
        <p className="mt-2.5 text-sm font-bold text-amber-900 dark:text-amber-200">
          {title || 'Backend API Integration Pending'}
        </p>
        {message && (
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300 max-w-lg leading-relaxed">
            {message}
          </p>
        )}
        {(action || retryButton) && <div className="mt-4">{action || retryButton}</div>}
      </div>
    );
  }

  if (type === 'error') {
    return (
      <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900">
        <AlertCircle className="w-8 h-8 text-rose-600 dark:text-rose-400" />
        <p className="mt-2.5 text-sm font-bold text-rose-800 dark:text-rose-200">{title || 'Unable to load records'}</p>
        {message && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300 max-w-md">{message}</p>}
        {(action || retryButton) && <div className="mt-4">{action || retryButton}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-2xl bg-[#f9fcf8] dark:bg-[#132016] border border-dashed border-[#cfe2c9] dark:border-[#2a4230]">
      <div className="w-12 h-12 rounded-2xl bg-[#eaf5e6] dark:bg-[#1b3120] flex items-center justify-center text-[#1b7a22] dark:text-[#d2fb64]">
        <Inbox className="w-6 h-6" />
      </div>
      <p className="mt-3 text-sm font-bold text-[#0d3c0e] dark:text-white">{title || 'No matching records'}</p>
      {message && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">{message}</p>}
      {(action || retryButton) && <div className="mt-4">{action || retryButton}</div>}
    </div>
  );
}
