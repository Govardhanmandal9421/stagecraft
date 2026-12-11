"""Booking history and cancellation endpoints."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_booking_service, get_current_user
from app.domain.models import User
from app.domain.schemas import BookingPublic
from app.services.booking_service import BookingService

router = APIRouter(prefix="/api/bookings", tags=["Bookings"])


@router.get("/me", response_model=list[BookingPublic], status_code=status.HTTP_200_OK)
def get_my_bookings(
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> list[BookingPublic]:
    """List all bookings made by the currently logged-in user."""
    return booking_service.list_my_bookings(user_id=current_user.id)


@router.post(
    "/{booking_id}/cancel",
    response_model=BookingPublic,
    status_code=status.HTTP_200_OK,
)
def cancel_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> BookingPublic:
    """Cancel an upcoming booking owned by the logged-in user and restore seats."""
    return booking_service.cancel_booking(booking_id=booking_id, user_id=current_user.id)
