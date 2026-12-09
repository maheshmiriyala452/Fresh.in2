import { callAdminEndpoint } from './adminApiConfig.js';

export const reportService = {
  fetchAnalyticsSummary: (options = {}) =>
    callAdminEndpoint({
      domain: 'reports',
      action: 'summary',
      ...options,
    }),
};

export function buildCsvDownload(filename, headers, rows) {
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
