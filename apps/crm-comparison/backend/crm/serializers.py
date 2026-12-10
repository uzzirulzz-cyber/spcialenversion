# serializers.py - CRM Comparison Serializers for Leadpulse21
from rest_framework import serializers
from .models import CRMComparison

class CRMComparisonSerializer(serializers.ModelSerializer):
    class Meta:
        model = CRMComparison
        fields = [
            'id', 'crm_name', 'best_for', 'free_tier',
            'whatsapp_integration', 'category', 'pricing_model',
            'is_popular', 'has_free_tier', 'supports_whatsapp', 'created_at', 'updated_at'
        ]
        read_only_fields = ['created_at', 'updated_at']
