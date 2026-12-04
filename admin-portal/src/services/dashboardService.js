import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export const dashboardService = {
  /**
   * BACKEND INTEGRATION POINT: Dashboard Overview KPIs
   */
  getOverview: (fallback) =>
    callAdminEndpointOrFallback({
      domain: 'dashboard',
      action: 'overview',
      localFallback: fallback,
    }),

  /**
   * BACKEND INTEGRATION POINT: Sales & Revenue Analytics Series
   */
  getAnalytics: (period = 'weekly', fallback) =>
    callAdminEndpointOrFallback({
      domain: 'dashboard',
      action: 'analytics',
      method: 'GET',
      localFallback: fallback,
    }),
};

export default dashboardService;
