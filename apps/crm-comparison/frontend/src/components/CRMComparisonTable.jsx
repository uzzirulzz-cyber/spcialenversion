import React, {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {crmService} from '../api/crmService';

export default function CRMComparisonTable() {
  const [filter, setFilter] = useState('all'), [search, setSearch] = useState('');
  const [page, setPage] = useState(1), [result, setResult] = useState({results: [], count: 0});
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = setTimeout(() => {
      const params = {search, page};
      if (filter === 'popular') params.is_popular = true;
      if (filter === 'free') params.has_free_tier = true;
      if (filter === 'whatsapp') params.supports_whatsapp = true;
      if (filter === 'enterprise') params.category = 'Enterprise';
      if (filter === 'smb') params.category = 'SMB';
      crmService.getAllCRMs(params, controller.signal)
        .then(data => {if (!controller.signal.aborted) setResult(data);})
        .catch(err => {if (err.name !== 'AbortError') setError(err.message);})
        .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    }, 200);
    return () => {clearTimeout(timer); controller.abort();};
  }, [filter, search, page, retry]);
  return <section className="crm-comparison-container">
    <div className="section-heading"><div><p className="eyebrow">PLAYBEAT / DECISION TOOLS</p><h1>Find the CRM that fits.</h1><p>Compare seven platforms by focus, free-tier information and WhatsApp integration options.</p></div><span className="count-badge">7 platforms</span></div>
    <aside className="data-note">Supplied reference dataset. Pricing, plan limits and integration descriptions have not been verified as current. Confirm details with the provider before purchasing.</aside>
    <label className="search-label">Search platforms<input type="search" placeholder="Search CRM or business focus" value={search} onChange={e => {setSearch(e.target.value); setPage(1);}}/></label>
    <div className="filter-buttons" aria-label="Comparison filters">{[['all', 'All CRMs'], ['popular', 'Popular'], ['free', 'Free Tier'], ['whatsapp', 'WhatsApp'], ['enterprise', 'Enterprise'], ['smb', 'SMB']].map(([key, label]) => <button key={key} aria-pressed={filter === key} className={filter === key ? 'active' : ''} onClick={() => {setFilter(key); setPage(1);}}>{label}</button>)}</div>
    {error ? <div className="message error" role="alert">{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></div> : loading ? <div className="message" role="status">Loading comparison…</div> : <><p className="results-count">{result.count} matching platform{result.count === 1 ? '' : 's'}</p><div className="table-scroll"><table className="crm-comparison-table"><thead><tr>{['CRM', 'Best for', 'Free tier / trial', 'WhatsApp integration', 'Category'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead><tbody>{result.results.map(crm => <tr key={crm.id}><td><Link to={`/crm/${crm.id}`}>{crm.crm_name}</Link>{crm.is_popular && <span className="badge popular">Popular</span>}</td><td>{crm.best_for}</td><td>{crm.free_tier}</td><td>{crm.whatsapp_integration}</td><td><span className="category-tag">{crm.category}</span></td></tr>)}</tbody></table></div>{!result.results.length && <p className="message">No platforms match these filters.</p>}<div className="pagination"><button disabled={!result.previous} onClick={() => setPage(n => n - 1)}>Previous</button><span>Page {page}</span><button disabled={!result.next} onClick={() => setPage(n => n + 1)}>Next</button></div></>}
  </section>;
}
