"""User profile preferences, Responsible AI consent controls, and role activity summaries."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.models import (
    Booking,
    Event,
    OrganizerSubscription,
    User,
    UserPreference,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import (
    ProfileSummaryResponse,
    UserPreferencesPublic,
    UserPreferencesUpdateRequest,
)


class ProfileService:
    """Manages explicit user preferences, consent state, and role summary metrics."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_preferences(self, user_id: int) -> UserPreferencesPublic:
        """Fetch saved user preferences or return safe privacy-enabled defaults.

        Args:
            user_id: Authenticated user identifier.

        Returns:
            Normalized public preference settings including consent flag.
        """
        pref = self._session.scalar(
            select(UserPreference).where(UserPreference.user_id == user_id)
        )
        if pref is None:
            user = self._session.get(User, user_id)
            return UserPreferencesPublic(
                preferred_categories=[],
                preferred_city="",
                max_budget=None,
                allow_history_personalization=True,
                updated_at=ensure_utc(user.created_at) if user else utc_now(),
            )
        return self._to_public(pref)

    def update_preferences(
        self, user_id: int, payload: UserPreferencesUpdateRequest
    ) -> UserPreferencesPublic:
        """Create or update explicit discovery preferences and personalization consent.

        Args:
            user_id: Authenticated user identifier.
            payload: Validated preference categories, city, max budget, and consent boolean.

        Returns:
            Updated preference configuration persisted in database.
        """
        pref = self._session.scalar(
            select(UserPreference).where(UserPreference.user_id == user_id)
        )
        categories_csv = ",".join(payload.preferred_categories)
        if pref is None:
            pref = UserPreference(
                user_id=user_id,
                preferred_categories=categories_csv,
                preferred_city=payload.preferred_city,
                max_budget=payload.max_budget,
                allow_history_personalization=payload.allow_history_personalization,
            )
            self._session.add(pref)
        else:
            pref.preferred_categories = categories_csv
            pref.preferred_city = payload.preferred_city
            pref.max_budget = payload.max_budget
            pref.allow_history_personalization = payload.allow_history_personalization

        self._session.commit()
        self._session.refresh(pref)
        return self._to_public(pref)

    def get_profile_summary(self, user: User) -> ProfileSummaryResponse:
        """Aggregate profile preferences alongside attendee or admin activity counters.

        Args:
            user: Authenticated user ORM instance.

        Returns:
            Combined role activity metrics and preference snapshot.
        """
        prefs = self.get_preferences(user.id)
        confirmed_bookings = int(
            self._session.scalar(
                select(func.count(Booking.id)).where(
                    Booking.user_id == user.id, Booking.status == "confirmed"
                )
            )
            or 0
        )
        active_subs = int(
            self._session.scalar(
                select(func.count(OrganizerSubscription.id)).where(
                    OrganizerSubscription.user_id == user.id
                )
            )
            or 0
        )
        managed_events = 0
        total_managed_seats = 0
        if user.role == "admin":
            managed_events = int(
                self._session.scalar(select(func.count(Event.id))) or 0
            )
            total_managed_seats = int(
                self._session.scalar(select(func.coalesce(func.sum(Event.total_seats), 0))) or 0
            )

        return ProfileSummaryResponse(
            user_id=user.id,
            name=user.name,
            email=user.email,
            role=user.role,
            confirmed_bookings=confirmed_bookings,
            active_subscriptions=active_subs,
            managed_events=managed_events,
            total_managed_seats=total_managed_seats,
            preferences=prefs,
        )

    @staticmethod
    def _to_public(pref: UserPreference) -> UserPreferencesPublic:
        categories = [c for c in pref.preferred_categories.split(",") if c.strip()]
        return UserPreferencesPublic(
            preferred_categories=categories,
            preferred_city=pref.preferred_city,
            max_budget=pref.max_budget,
            allow_history_personalization=pref.allow_history_personalization,
            updated_at=ensure_utc(pref.updated_at),
        )
