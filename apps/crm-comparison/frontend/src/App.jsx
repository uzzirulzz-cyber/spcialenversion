import React from 'react';
import {BrowserRouter, Routes, Route, Link} from 'react-router-dom';
import CRMComparisonPage from './pages/CRMComparisonPage';
import CRMDetailPage from './pages/CRMDetailPage';
import './crm-comparison.css';
export default function App() {
  return <BrowserRouter><nav className="top-nav"><Link to="/">LeadPulse21 / CRM</Link><span>Compare. Evaluate. Decide.</span></nav><Routes><Route path="/" element={<CRMComparisonPage/>}/><Route path="/crm/:id" element={<CRMDetailPage/>}/><Route path="*" element={<main className="crm-comparison-container"><h1>Page not found</h1><Link to="/">Return to comparison</Link></main>}/></Routes><footer className="site-footer">PlayBeat · LeadPulse21 CRM Comparison · Reference information, not a provider endorsement.</footer></BrowserRouter>;
}
