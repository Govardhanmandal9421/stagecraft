"""Deterministic NLP query parser converting free-text prompts into EventSearchCriteria."""

import re
from datetime import datetime, timedelta

from app.domain.models import utc_now
from app.domain.schemas import (
    EventSearchCriteria,
    InterpretedFilters,
    SmartSearchResponse,
)
from app.services.event_service import EventService

_CATEGORY_SYNONYMS: dict[str, set[str]] = {
    "concert": {
        "concert",
        "concerts",
        "music",
        "gig",
        "gigs",
        "symphony",
        "acoustic",
        "dj",
        "festival",
        "band",
        "live",
    },
    "conference": {
        "conference",
        "conferences",
        "summit",
        "tech",
        "ai",
        "genai",
        "ml",
        "pydata",
        "hackathon",
        "meetup",
        "seminar",
    },
    "sports": {
        "sports",
        "sport",
        "cricket",
        "football",
        "marathon",
        "run",
        "match",
        "tournament",
        "athletics",
    },
    "theatre": {
        "theatre",
        "theater",
        "play",
        "drama",
        "comedy",
        "standup",
        "musical",
        "stage",
    },
    "workshop": {
        "workshop",
        "workshops",
        "bootcamp",
        "masterclass",
        "training",
        "hands-on",
    },
}

_KNOWN_CITIES: set[str] = {
    "mumbai",
    "pune",
    "bangalore",
    "bengaluru",
    "hyderabad",
    "ahmedabad",
    "delhi",
    "chennai",
    "kolkata",
    "jalgaon",
    "goa",
    "jaipur",
}

_STOPWORDS: set[str] = {
    "in",
    "at",
    "on",
    "for",
    "me",
    "find",
    "show",
    "events",
    "event",
    "tickets",
    "ticket",
    "rs",
    "inr",
    "and",
    "or",
    "the",
    "a",
    "an",
    "with",
    "near",
    "cheap",
    "budget",
    "affordable",
    "under",
    "below",
    "less",
    "than",
    "above",
    "over",
    "between",
    "from",
    "to",
    "next",
    "week",
    "this",
    "weekend",
    "month",
    "today",
    "tomorrow",
    "free",
}


class NLPSearchService:
    """Translates natural-language event searches into structured search queries."""

    def __init__(self, event_service: EventService) -> None:
        self._event_service = event_service

    def parse_query(
        self, raw_query: str, now: datetime | None = None
    ) -> tuple[InterpretedFilters, list[str]]:
        """Extract category, venue, price range, date window, and keywords."""
        current = now or utc_now()
        text = raw_query.strip()
        lowered = text.lower()
        signals: list[str] = []
        consumed_tokens: set[str] = set()

        min_price, max_price, price_signals = self._extract_prices(lowered)
        signals.extend(price_signals)

        start_date, end_date, date_signals = self._extract_dates(lowered, current)
        signals.extend(date_signals)

        venue = self._extract_venue(lowered)
        if venue:
            signals.append(f"venue:{venue}")
            consumed_tokens.add(venue.lower())

        category = self._extract_category(lowered, consumed_tokens)
        if category:
            signals.append(f"category:{category}")

        keywords = self._extract_residual_keywords(lowered, consumed_tokens)
        if keywords:
            signals.append(f"keywords:{keywords}")

        interpreted = InterpretedFilters(
            category=category,
            venue=venue,
            min_price=min_price,
            max_price=max_price,
            start_date=start_date,
            end_date=end_date,
            keywords=keywords,
        )
        return interpreted, signals

    def smart_search(
        self, raw_query: str, now: datetime | None = None
    ) -> SmartSearchResponse:
        """Parse natural language query and execute corresponding event search."""
        current = now or utc_now()
        interpreted, signals = self.parse_query(raw_query, now=current)
        criteria = EventSearchCriteria(
            venue=interpreted.venue,
            category=interpreted.category,
            start_date=interpreted.start_date,
            end_date=interpreted.end_date,
            min_price=interpreted.min_price,
            max_price=interpreted.max_price,
            query=interpreted.keywords,
            include_past=False,
        )
        results = self._event_service.search_events(criteria=criteria, now=current)
        return SmartSearchResponse(
            raw_query=raw_query,
            interpreted_filters=interpreted,
            signals=signals,
            results=results,
        )

    def _extract_prices(self, lowered: str) -> tuple[float | None, float | None, list[str]]:
        min_price: float | None = None
        max_price: float | None = None
        signals: list[str] = []

        between_match = re.search(
            r"between\s+(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s+(?:and|to|-)\s+(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)",
            lowered,
        )
        if between_match:
            low, high = float(between_match.group(1)), float(between_match.group(2))
            min_price, max_price = min(low, high), max(low, high)
            signals.append(f"price:{min_price:.0f}-{max_price:.0f}")
            return min_price, max_price, signals

        max_match = re.search(
            r"(?:under|below|less than|max|up to|upto|<=)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)",
            lowered,
        )
        if max_match:
            max_price = float(max_match.group(1))
            signals.append(f"max_price<={max_price:.0f}")

        min_match = re.search(
            r"(?:above|over|more than|min|minimum|>=)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)",
            lowered,
        )
        if min_match:
            min_price = float(min_match.group(1))
            signals.append(f"min_price>={min_price:.0f}")

        if max_price is None:
            if re.search(r"\bfree\b", lowered):
                max_price = 0.0
                signals.append("free_events")
            elif any(word in lowered for word in ("cheap", "budget", "affordable")):
                max_price = 1500.0
                signals.append("budget<=1500")

        return min_price, max_price, signals

    def _extract_dates(
        self, lowered: str, now: datetime
    ) -> tuple[datetime | None, datetime | None, list[str]]:
        if "today" in lowered:
            end = now.replace(hour=23, minute=59, second=59)
            return now, end, ["window:today"]
        if "tomorrow" in lowered:
            tmrw = now + timedelta(days=1)
            start = tmrw.replace(hour=0, minute=0, second=0)
            end = tmrw.replace(hour=23, minute=59, second=59)
            return start, end, ["window:tomorrow"]
        if "this weekend" in lowered:
            days_until_sat = (5 - now.weekday()) % 7
            sat = (now + timedelta(days=days_until_sat)).replace(hour=0, minute=0, second=0)
            sun = (sat + timedelta(days=1)).replace(hour=23, minute=59, second=59)
            return max(now, sat), sun, ["window:this_weekend"]
        if "next week" in lowered or "this week" in lowered:
            return now, now + timedelta(days=8), ["window:next_7_days"]
        if "this month" in lowered:
            return now, now + timedelta(days=31), ["window:this_month"]
        return None, None, []

    def _extract_venue(self, lowered: str) -> str | None:
        tokens = set(re.findall(r"[a-z]+", lowered))
        for city in sorted(_KNOWN_CITIES):
            if city in tokens:
                return city.title()

        in_match = re.search(
            r"\bin\s+([a-z]{3,25})(?=\s+(?:under|below|above|over|between|this|next|today|tomorrow|$))",
            lowered,
        )
        if in_match:
            candidate = in_match.group(1)
            if candidate not in _STOPWORDS:
                return candidate.title()
        return None

    def _extract_category(self, lowered: str, consumed_tokens: set[str]) -> str | None:
        tokens = re.findall(r"[a-z-]+", lowered)
        best_category: str | None = None
        best_hits = 0
        for category, synonyms in _CATEGORY_SYNONYMS.items():
            hits = [tok for tok in tokens if tok in synonyms]
            if len(hits) > best_hits:
                best_hits = len(hits)
                best_category = category
        if best_category is not None:
            consumed_tokens.update(_CATEGORY_SYNONYMS[best_category])
        return best_category

    def _extract_residual_keywords(
        self, lowered: str, consumed_tokens: set[str]
    ) -> str | None:
        cleaned = re.sub(r"[₹$€,]|\b\d+(?:\.\d+)?\b", " ", lowered)
        tokens = re.findall(r"[a-z]{2,}", cleaned)
        residual = [
            tok
            for tok in tokens
            if tok not in _STOPWORDS and tok not in consumed_tokens
        ]
        if not residual:
            return None
        return " ".join(residual)
