import json
from pathlib import Path
from django.test import TestCase
from rest_framework.test import APIClient
from crm.models import CRMComparison


class CRMComparisonAPITests(TestCase):
    fixtures = ['crm_comparison']

    def setUp(self):
        self.client = APIClient()
        self.base = '/api/v1/crm-comparison/'

    def test_fixture_loads_seven_and_matches_canonical_records(self):
        response = self.client.get(self.base)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 7)
        canonical = json.loads((Path(__file__).resolve().parents[2] / 'crm-comparison-data.json').read_text())
        self.assertEqual({row['id'] for row in canonical}, set(CRMComparison.objects.values_list('id', flat=True)))

    def test_detail_and_not_found(self):
        response = self.client.get(self.base + 'hubspot-crm/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['crm_name'], 'HubSpot CRM')
        self.assertEqual(self.client.get(self.base + 'unknown/').status_code, 404)

    def test_search_category_and_ordering(self):
        self.assertEqual(self.client.get(self.base, {'search': 'Zoho'}).data['count'], 1)
        self.assertEqual(self.client.get(self.base, {'category': 'SMB'}).data['count'], 3)
        rows = self.client.get(self.base, {'ordering': '-crm_name'}).data['results']
        self.assertEqual([r['crm_name'] for r in rows], sorted([r['crm_name'] for r in rows], reverse=True))

    def test_popular_action_respects_search(self):
        self.assertEqual(self.client.get(self.base + 'popular/').data['count'], 3)
        response = self.client.get(self.base + 'popular/', {'search': 'Zoho'})
        self.assertEqual(response.data['count'], 1)

    def test_free_tier_excludes_paid_trials(self):
        response = self.client.get(self.base + 'free_tier/')
        self.assertEqual(response.data['count'], 5)
        self.assertTrue(all(row['has_free_tier'] for row in response.data['results']))
        self.assertNotIn('pipedrive', [row['id'] for row in response.data['results']])

    def test_whatsapp_uses_explicit_flag_not_description_keyword(self):
        response = self.client.get(self.base + 'whatsapp_supported/')
        self.assertEqual(response.data['count'], 7)
        CRMComparison.objects.filter(pk='agile-crm').update(supports_whatsapp=False)
        self.assertEqual(self.client.get(self.base + 'whatsapp_supported/').data['count'], 6)

    def test_categories_are_distinct(self):
        categories = self.client.get(self.base + 'categories/').data['categories']
        self.assertEqual(len(categories), 5)
        self.assertEqual(categories, sorted(set(categories)))

    def test_public_writes_are_rejected(self):
        self.assertEqual(self.client.post(self.base, {}, format='json').status_code, 405)
        self.assertEqual(self.client.patch(self.base + 'zoho-crm/', {'crm_name': 'Changed'}, format='json').status_code, 405)
        self.assertEqual(self.client.delete(self.base + 'zoho-crm/').status_code, 405)
        self.assertTrue(CRMComparison.objects.filter(pk='zoho-crm').exists())
