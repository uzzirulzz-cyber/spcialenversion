# urls.py - API Routes for Leadpulse21 CRM Comparison
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CRMComparisonViewSet

router = DefaultRouter()
router.register(r'crm-comparison', CRMComparisonViewSet, basename='crm-comparison')

urlpatterns = [
    path('', include(router.urls)),
]
