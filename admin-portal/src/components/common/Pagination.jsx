import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({ page, totalPages, totalItems, pageSize, onPageChange }) {
  if (totalItems <= pageSize && page === 1) return null;

  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#e8f0e6] dark:border-[#223626] text-xs text-slate-600 dark:text-slate-300">
      <span>
        Showing <strong className="text-[#0d3c0e] dark:text-white">{start}–{end}</strong> of{' '}
        <strong className="text-[#0d3c0e] dark:text-white">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-40 hover:bg-[#f0f7e6] dark:hover:bg-[#1b2e20]"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2.5 font-semibold text-[#0d3c0e] dark:text-emerald-200">
          Page {page} / {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dce8da] dark:border-[#273d2c] disabled:opacity-40 hover:bg-[#f0f7e6] dark:hover:bg-[#1b2e20]"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
