import { callAdminEndpointOrFallback } from './adminApiConfig.js';
import { adminAuthService, validatePasswordChange } from './adminAuthService.js';
import { dashboardService } from './dashboardService.js';

export { validatePasswordChange, adminAuthService, dashboardService };

export const settingsService = {
  getSettings: (fallback) =>
    callAdminEndpointOrFallback({
      domain: 'settings',
      action: 'get',
      method: 'GET',
      localFallback: fallback,
    }),

  updateSettings: (payload) =>
    callAdminEndpointOrFallback({
      domain: 'settings',
      action: 'update',
      method: 'PUT',
      body: payload,
      localFallback: () => payload,
    }),

  changePassword: (payload) => adminAuthService.changePassword(payload),
};
