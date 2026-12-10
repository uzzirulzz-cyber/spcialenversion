import React, {useEffect, useState} from 'react';
import {useParams, Link} from 'react-router-dom';
import {crmService} from '../api/crmService';
export default function CRMDetailPage() {
  const {id} = useParams();
  const [crm, setCrm] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setCrm(null); setError('');
    crmService.getCRMById(id, controller.signal).then(data => {if (!controller.signal.aborted) setCrm(data);}).catch(err => {if (err.name !== 'AbortError') setError(err.message);}).finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [id]);
  return <main className="crm-comparison-container"><Link className="back-link" to="/">← Back to comparison</Link>{loading ? <p role="status" className="message">Loading platform…</p> : error ? <p role="alert" className="message error">{error}</p> : crm && <><p className="eyebrow">PLATFORM PROFILE</p><h1>{crm.crm_name}</h1><p className="data-note">Imported reference information. Verify current pricing and available integrations with the provider.</p><dl className="detail-grid">{[['Best for', crm.best_for], ['Free tier / trial', crm.free_tier], ['WhatsApp integration', crm.whatsapp_integration], ['Category', crm.category], ['Pricing model', crm.pricing_model], ['Popular in supplied dataset', crm.is_popular ? 'Yes' : 'No']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not specified'}</dd></div>)}</dl></>}</main>;
}
