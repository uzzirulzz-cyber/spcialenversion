// Reference-only copy of the supplied seed data; UI reads the API.
import records from './crm-comparison-data.json';
export const getAllCRMs=()=>records;
export const getCRMById=id=>records.find(crm=>crm.id===id);
export const getCRMsByCategory=category=>records.filter(crm=>crm.category===category);
export const getPopularCRMs=()=>records.filter(crm=>crm.is_popular);
export const getFreeTierCRMs=()=>records.filter(crm=>crm.has_free_tier);
export const getWhatsAppSupportedCRMs=()=>records.filter(crm=>crm.supports_whatsapp);
export default records;
