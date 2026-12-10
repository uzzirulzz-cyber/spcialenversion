from rest_framework import viewsets, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from .models import CRMComparison
from .serializers import CRMComparisonSerializer


class CRMComparisonViewSet(viewsets.ReadOnlyModelViewSet):
    """Public comparison reads; edits require the authenticated Django admin."""
    queryset = CRMComparison.objects.all()
    serializer_class = CRMComparisonSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['category', 'pricing_model', 'is_popular', 'has_free_tier', 'supports_whatsapp']
    search_fields = ['crm_name', 'best_for']
    ordering_fields = ['crm_name', 'category']
    lookup_field = 'id'

    def subset(self, queryset):
        queryset = self.filter_queryset(queryset)
        page = self.paginate_queryset(queryset)
        if page is not None:
            return self.get_paginated_response(self.get_serializer(page, many=True).data)
        return Response(self.get_serializer(queryset, many=True).data)

    @action(detail=False, methods=['get'])
    def popular(self, request):
        return self.subset(self.get_queryset().filter(is_popular=True))

    @action(detail=False, methods=['get'])
    def free_tier(self, request):
        return self.subset(self.get_queryset().filter(has_free_tier=True))

    @action(detail=False, methods=['get'])
    def whatsapp_supported(self, request):
        return self.subset(self.get_queryset().filter(supports_whatsapp=True))

    @action(detail=False, methods=['get'])
    def categories(self, request):
        # Clear default name ordering so SQL DISTINCT removes repeated categories.
        categories = self.get_queryset().order_by('category').values_list('category', flat=True).distinct()
        return Response({'categories': list(categories)})
