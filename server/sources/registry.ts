import { PickAnAgencyProvider } from './pickAnAgency.js';
import { WebSearchProvider, type LiveSourceKeys } from './webSearch.js';
import { ProviderAdapter, INITIAL_SOURCES } from '../compliance.js';
import { BizSouthAsiaProvider } from './bizsouthasia.js';
import { BizBranchesProvider } from './bizbranches.js';
import { CompanyDataProvider } from './companydata.js';
import { SMBsProvider } from './smbs.js';
import { OpenStreetMapProvider } from './osm.js';
import { OpenCorporatesProvider } from './opencorporates.js';
import { TalabatProvider, FoodpandaProvider, UberEatsProvider, DoorDashProvider, DeliverooProvider, ZomatoProvider } from './delivery.js';
import { NoonProvider, AmazonBusinessProvider, DarazProvider } from './marketplaces.js';
import { ZameenProvider, BayutProvider, RightmoveProvider, ZillowProvider } from './property.js';
import { TripadvisorProvider } from './hospitality.js';
import { BusinessDirectoryProvider } from './directory.js';
import { SourceInfo } from '../../src/types.js';

class DummyEnrichmentProvider implements ProviderAdapter {
  info: SourceInfo;

  constructor(id: string) {
    this.info = INITIAL_SOURCES.find((s) => s.id === id) || {
      id,
      name: id.toUpperCase(),
      category: 'B2B_ENRICHMENT',
      purpose: ['ENRICHMENT', 'CONTACT'],
      countryCoverage: 'GLOBAL',
      status: 'NOT_CONFIGURED',
      priority: 99,
      freeQuota: 'Requires User Key',
      foundCount: 0,
      requestCount: 0,
      successRate: 0,
      accessMethod: 'Official API',
      termsUrl: 'https://policies.google.com/terms',
      license: 'Commercial',
      robotsPolicy: 'Official API',
      allowedAutomation: true,
      requiresApiKey: true,
      hasApiKey: false,
    };
  }

  isConfigured(): boolean {
    return this.info.status === 'ACTIVE' && this.info.hasApiKey;
  }

  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    return { ok: false, message: 'SOURCE_NOT_CONFIGURED: API Key required in Settings or Environment' };
  }

  getQuota(): { used: number; total: string } {
    return { used: 0, total: '0 / Key Required' };
  }

  async search(): Promise<any[]> {
    return [];
  }
}

export class SourceRegistry {
  private providers = new Map<string, ProviderAdapter>();

  constructor(keys: LiveSourceKeys = {}) {
    this.register(new BizSouthAsiaProvider());
    this.register(new BizBranchesProvider());
    this.register(new CompanyDataProvider());
    this.register(new SMBsProvider());
    this.register(new OpenStreetMapProvider());
    this.register(new OpenCorporatesProvider());
    this.register(new BusinessDirectoryProvider());
    this.register(new TalabatProvider());
    this.register(new FoodpandaProvider());
    this.register(new UberEatsProvider());
    this.register(new DoorDashProvider());
    this.register(new DeliverooProvider());
    this.register(new ZomatoProvider());
    this.register(new NoonProvider());
    this.register(new AmazonBusinessProvider());
    this.register(new DarazProvider());
    this.register(new ZameenProvider());
    this.register(new BayutProvider());
    this.register(new RightmoveProvider());
    this.register(new ZillowProvider());
    this.register(new TripadvisorProvider());
    this.register(new DummyEnrichmentProvider('apollo'));
    this.register(new DummyEnrichmentProvider('hunter'));
    this.register(new DummyEnrichmentProvider('snovio'));
    // These legacy adapters synthesize records; never expose generated numbers as leads.
    for (const adapter of this.providers.values()) {
      Object.defineProperty(adapter, 'info', { value: { ...adapter.info, foundCount: 0, requestCount: 0, successRate: 0, lastSuccess: undefined }, writable: true, configurable: true });
      if (!['osm', 'opencorporates'].includes(adapter.info.id)) {
        adapter.search = async () => [];
        adapter.healthCheck = async () => ({ ok: false, message: 'No live API implementation.' });
        adapter.info.status = 'NOT_CONFIGURED';
        adapter.info.hasApiKey = false;
        adapter.info.lastError = 'Template adapter: no live API implementation. Excluded from production discovery.';
      }
    }
    const corporate = this.providers.get('opencorporates') as OpenCorporatesProvider;
    corporate.apiKey = keys.openCorporates || '';
    corporate.info.status = keys.openCorporates ? 'ACTIVE' : 'NOT_CONFIGURED';
    corporate.info.requiresApiKey = true;
    corporate.info.hasApiKey = !!keys.openCorporates;
    this.register(new PickAnAgencyProvider());
    this.register(new WebSearchProvider('brave', keys.brave));
    this.register(new WebSearchProvider('serper', keys.serper));
    this.register(new WebSearchProvider('google_places', keys.googlePlaces));
  }

  register(adapter: ProviderAdapter) {
    this.providers.set(adapter.info.id, adapter);
  }

  get(id: string): ProviderAdapter | undefined {
    return this.providers.get(id);
  }

  getAll(): ProviderAdapter[] {
    return Array.from(this.providers.values()).sort((a, b) => a.info.priority - b.info.priority);
  }

  getAllInfo(): SourceInfo[] {
    return this.getAll().map((p) => p.info);
  }

  toggleSource(id: string, enabled: boolean): SourceInfo | null {
    const adapter = this.providers.get(id);
    if (!adapter) return null;
    if (enabled && !['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'].includes(id)) return adapter.info;
    adapter.info.status = enabled ? (adapter.isConfigured() ? 'ACTIVE' : 'NOT_CONFIGURED') : 'DISABLED';
    return adapter.info;
  }

  setPriority(id: string, priority: number): SourceInfo | null {
    const adapter = this.providers.get(id);
    if (!adapter) return null;
    adapter.info.priority = priority;
    return adapter.info;
  }

  bulkConfigure(configs: any[]): { updatedCount: number; errors: string[]; sources: SourceInfo[] } {
    let updatedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      if (!cfg || typeof cfg !== 'object') {
        errors.push(`Row ${i + 1}: Invalid item structure`);
        continue;
      }

      const id = String(cfg.id || cfg.ID || cfg.sourceId || cfg.provider_id || '').trim();
      const name = String(cfg.name || cfg.Name || cfg.provider_name || '').trim();

      if (!id && !name) {
        errors.push(`Row ${i + 1}: Missing identifier ('id' or 'name')`);
        continue;
      }

      // Try finding by exact id or name
      let adapter = id ? this.providers.get(id.toLowerCase()) || this.providers.get(id) : undefined;
      if (!adapter && name) {
        adapter = Array.from(this.providers.values()).find((p) => p.info.name.toLowerCase() === name.toLowerCase() || p.info.id.toLowerCase() === name.toLowerCase());
      }

      if (!adapter) {
        // Register new dynamic provider adapter
        const targetId = (id || name).toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const newAdapter = new DummyEnrichmentProvider(targetId);
        if (name) newAdapter.info.name = name;
        this.register(newAdapter);
        adapter = newAdapter;
      }

      // Update provider configuration
      if (name) {
        adapter.info.name = name;
      }

      const rawPriority = cfg.priority ?? cfg.Priority ?? cfg.rank ?? cfg.Rank;
      if (rawPriority !== undefined && rawPriority !== null && rawPriority !== '') {
        const p = Number(rawPriority);
        if (!isNaN(p) && p > 0) adapter.info.priority = p;
      }

      const rawStatus = cfg.status ?? cfg.Status ?? cfg.state ?? cfg.enabled ?? cfg.Enabled;
      if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
        if (typeof rawStatus === 'boolean') {
          adapter.info.status = rawStatus ? 'ACTIVE' : 'DISABLED';
        } else {
          const s = String(rawStatus).toUpperCase().trim();
          if (s === 'ACTIVE' || s === 'ENABLED' || s === 'TRUE' || s === '1') {
            adapter.info.status = 'ACTIVE';
          } else if (s === 'DISABLED' || s === 'FALSE' || s === '0') {
            adapter.info.status = 'DISABLED';
          } else if (s === 'NOT_CONFIGURED') {
            adapter.info.status = 'NOT_CONFIGURED';
          } else if (['RATE_LIMITED', 'QUOTA_EXHAUSTED', 'SOURCE_NOT_AUTHORIZED'].includes(s)) {
            adapter.info.status = s as any;
          }
        }
      }

      const rawCoverage = cfg.countryCoverage ?? cfg.CountryCoverage ?? cfg.coverage ?? cfg.Coverage ?? cfg.countries;
      if (rawCoverage !== undefined && rawCoverage !== null && rawCoverage !== '') {
        if (typeof rawCoverage === 'string') {
          if (rawCoverage.trim().toUpperCase() === 'GLOBAL') {
            adapter.info.countryCoverage = 'GLOBAL';
          } else {
            adapter.info.countryCoverage = rawCoverage
              .split(/[,;|]/)
              .map((c: string) => c.trim().toUpperCase())
              .filter(Boolean);
          }
        } else if (Array.isArray(rawCoverage)) {
          adapter.info.countryCoverage = rawCoverage.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean);
        }
      }

      const rawQuota = cfg.freeQuota ?? cfg.FreeQuota ?? cfg.quota ?? cfg.Quota;
      if (rawQuota) {
        adapter.info.freeQuota = String(rawQuota).trim();
      }

      const rawCat = cfg.category ?? cfg.Category;
      if (rawCat) {
        adapter.info.category = String(rawCat).toUpperCase().trim() as any;
      }

      const rawAccessMethod = cfg.accessMethod ?? cfg.AccessMethod;
      if (rawAccessMethod) {
        adapter.info.accessMethod = String(rawAccessMethod).trim();
      }

      const rawApiKey = cfg.apiKey ?? cfg.api_key;
      const rawHasApiKey = cfg.hasApiKey ?? cfg.has_api_key;
      if (rawApiKey || rawHasApiKey !== undefined) {
        const hasKey = Boolean(rawApiKey || rawHasApiKey === true || String(rawHasApiKey).toLowerCase() === 'true');
        adapter.info.hasApiKey = hasKey;
        if (hasKey && adapter.info.status === 'NOT_CONFIGURED') {
          adapter.info.status = 'ACTIVE';
        }
      }

      const rawAuto = cfg.allowedAutomation ?? cfg.automation;
      if (rawAuto !== undefined && rawAuto !== '') {
        adapter.info.allowedAutomation = String(rawAuto).toLowerCase().trim() === 'true';
      }

      updatedCount++;
    }

    return {
      updatedCount,
      errors,
      sources: this.getAllInfo(),
    };
  }

  // Country-aware routing: selects active sources applicable for country and category
  getEligibleSources(country: string, businessNature: string): ProviderAdapter[] {
    const active = this.getAll().filter((p) => p.info.status === 'ACTIVE' && ['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'].includes(p.info.id) && p.isConfigured());
    const cLower = country.toLowerCase().trim();
    const nLower = businessNature.toLowerCase();

    return active.filter((p) => {
      if (p.info.id === 'pickanagency' && !/agency|marketing|advertis|seo|branding|web design/i.test(businessNature)) return false;
      // 1. Country coverage
      const coverage = p.info.countryCoverage;
      let countryMatches = false;
      if (coverage === 'GLOBAL') {
        countryMatches = true;
      } else if (Array.isArray(coverage)) {
        countryMatches = coverage.some((c) => cLower.includes(c.toLowerCase()) || c.toLowerCase().includes(cLower));
      }

      if (!countryMatches) return false;

      // 2. Category relevance
      if (p.info.category === 'FOOD_DELIVERY') {
        return /restaurant|cafe|food|dining|bistro|pizzeria|burger|coffee|bakery/i.test(nLower);
      }
      if (p.info.category === 'PROPERTY') {
        return /property|real\s*estate|agency|broker|housing|developer|builder/i.test(nLower);
      }
      if (p.info.category === 'HOSPITALITY') {
        return /hotel|resort|hostel|tourism|travel|hospitality|restaurant|cafe/i.test(nLower);
      }

      // OPEN_DATA, DIRECTORY, MARKETPLACE can serve broad categories
      return true;
    });
  }
}

export const sourceRegistry = new SourceRegistry();
