# admin.py - CRM Comparison Admin for PlayBeat CRM Platform
# Add this to your Django app admin.py

from django.contrib import admin
from .models import CRMComparison

@admin.register(CRMComparison)
class CRMComparisonAdmin(admin.ModelAdmin):
    list_display = ['crm_name', 'category', 'pricing_model', 'is_popular', 'has_free_tier', 'supports_whatsapp', 'updated_at']
    list_filter = ['category', 'pricing_model', 'is_popular', 'has_free_tier', 'supports_whatsapp']
    search_fields = ['crm_name', 'best_for']
    ordering = ['crm_name']
