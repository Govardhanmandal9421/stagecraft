"""Domain exceptions decoupled from HTTP transport."""


class DomainError(Exception):
    """Base class for domain and application business rule violations."""

    def __init__(self, message: str) -> None:
        self.message = message
        super().__init__(message)


class ConflictError(DomainError):
    """Raised when an operation violates uniqueness or state invariants."""


class UnauthorizedError(DomainError):
    """Raised when authentication credentials or tokens are missing or invalid."""


class ForbiddenError(DomainError):
    """Raised when an authenticated actor lacks required permissions."""


class NotFoundError(DomainError):
    """Raised when a requested resource does not exist."""


class BusinessRuleError(DomainError):
    """Raised when a domain constraint (past event, ticket limit) is violated."""
