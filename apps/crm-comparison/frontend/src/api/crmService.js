const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');
async function request(path, params = {}, signal) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null));
  const response = await fetch(`${API_BASE_URL}/crm-comparison/${path}${query.size ? '?' + query : ''}`, {signal});
  if (!response.ok) throw new Error(response.status === 404 ? 'CRM not found.' : `Comparison service unavailable (HTTP ${response.status}).`);
  return response.json();
}
export const crmService = {
  getAllCRMs: (params, signal) => request('', params, signal),
  getCRMById: (id, signal) => request(encodeURIComponent(id) + '/', {}, signal),
  getPopularCRMs: (signal) => request('popular/', {}, signal),
  getFreeTierCRMs: (signal) => request('free_tier/', {}, signal),
  getWhatsAppSupportedCRMs: (signal) => request('whatsapp_supported/', {}, signal),
  getCategories: (signal) => request('categories/', {}, signal),
  filterCRMs: (params, signal) => request('', params, signal),
};
