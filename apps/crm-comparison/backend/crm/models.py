# models.py - CRM Comparison Model for PlayBeat CRM Platform
# Add this to your Django app models.py

from django.db import models

class CRMComparison(models.Model):
    CATEGORY_CHOICES = [
        ('SMB', 'Small & Medium Business'),
        ('Enterprise', 'Enterprise'),
        ('Sales', 'Sales Focused'),
        ('Marketing', 'Marketing Automation'),
        ('All-in-one', 'All-in-One Platform'),
    ]

    PRICING_CHOICES = [
        ('Freemium', 'Freemium'),
        ('Trial / Paid', 'Trial / Paid'),
        ('Free', 'Free'),
    ]

    id = models.CharField(max_length=50, primary_key=True)
    crm_name = models.CharField(max_length=100)
    best_for = models.CharField(max_length=255)
    free_tier = models.CharField(max_length=255, blank=True)
    whatsapp_integration = models.CharField(max_length=255, blank=True)
    category = models.CharField(max_length=50, choices=CATEGORY_CHOICES)
    pricing_model = models.CharField(max_length=50, choices=PRICING_CHOICES)
    has_free_tier = models.BooleanField(default=False)
    supports_whatsapp = models.BooleanField(default=False)
    is_popular = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'crm_comparison'
        verbose_name = 'CRM Comparison'
        verbose_name_plural = 'CRM Comparisons'
        ordering = ['crm_name']

    def __str__(self):
        return self.crm_name
