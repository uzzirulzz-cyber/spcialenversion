-- PostgreSQL reference schema. Prefer Django migrations for an application database.
CREATE TABLE crm_comparison (
 id varchar(50) PRIMARY KEY,
 crm_name varchar(100) NOT NULL,
 best_for varchar(255) NOT NULL,
 free_tier varchar(255) NOT NULL DEFAULT '',
 whatsapp_integration varchar(255) NOT NULL DEFAULT '',
 category varchar(50) NOT NULL,
 pricing_model varchar(50) NOT NULL,
 has_free_tier boolean NOT NULL DEFAULT false,
 supports_whatsapp boolean NOT NULL DEFAULT false,
 is_popular boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- updated_at is maintained by Django, not a database ON UPDATE clause.

-- Imported reference data; timestamps record seed preparation, not provider verification.
INSERT INTO crm_comparison (id, crm_name, best_for, free_tier, whatsapp_integration, category, pricing_model, is_popular, has_free_tier, supports_whatsapp, created_at, updated_at) VALUES
('hubspot-crm', 'HubSpot CRM', 'Small to mid-size businesses', 'Free for up to 1M contacts', 'Via WhatsApp Business API partners', 'SMB', 'Freemium', TRUE, TRUE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('zoho-crm', 'Zoho CRM', 'Affordable, feature-rich plans', 'Free for up to 3 users', 'Native + third-party extensions', 'SMB', 'Freemium', TRUE, TRUE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('salesforce', 'Salesforce', 'Enterprise-scale lead management', '30-day trial', 'Via Twilio, 360dialog, or native integrations', 'Enterprise', 'Trial / Paid', TRUE, FALSE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('pipedrive', 'Pipedrive', 'Sales pipeline focus', 'Trial only', 'Via third-party tools like WhatsApp API partners', 'Sales', 'Trial / Paid', FALSE, FALSE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('freshsales', 'Freshsales (Freshworks)', 'Easy setup, automation', 'Free tier available', 'Via marketplace integrations', 'SMB', 'Freemium', FALSE, TRUE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('bitrix24', 'Bitrix24', 'All-in-one (CRM + collaboration)', 'Free for unlimited users', 'Via integrations', 'All-in-one', 'Freemium', FALSE, TRUE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'),
('agile-crm', 'Agile CRM', 'Marketing automation + CRM', 'Free for up to 10 users', 'Via API/webhooks', 'Marketing', 'Freemium', FALSE, TRUE, TRUE, '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z');
