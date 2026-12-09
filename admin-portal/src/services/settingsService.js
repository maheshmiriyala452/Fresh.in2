import { callAdminEndpoint } from './adminApiConfig.js';
import { adminAuthService, validatePasswordChange } from './adminAuthService.js';
import { dashboardService } from './dashboardService.js';

export { validatePasswordChange, adminAuthService, dashboardService };

export const settingsService = {
  getSettings: (options = {}) =>
    callAdminEndpoint({
      domain: 'settings',
      action: 'get',
      method: 'GET',
      ...options,
    }),

  updateSettings: (payload, options = {}) =>
    callAdminEndpoint({
      domain: 'settings',
      action: 'update',
      method: 'PUT',
      body: payload,
      ...options,
    }),

  changePassword: (payload) => adminAuthService.changePassword(payload),
};
