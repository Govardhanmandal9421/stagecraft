"""Admin analytics endpoints."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_analytics_service, require_admin
from app.domain.models import User
from app.domain.schemas import AnalyticsSummaryResponse
from app.services.analytics_service import AnalyticsService

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/summary", response_model=AnalyticsSummaryResponse, status_code=status.HTTP_200_OK)
def get_analytics_summary(
    _admin: User = Depends(require_admin),
    analytics_service: AnalyticsService = Depends(get_analytics_service),
) -> AnalyticsSummaryResponse:
    """Return platform revenue, booking conversion, and demand risk insights (Admin only)."""
    return analytics_service.get_summary()
