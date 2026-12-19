"""Notification channel interfaces and batch approval orchestration."""

from .channel import (
    ApprovalAction,
    BatchApprovalService,
    BatchSummary,
    NoOpNotificationChannel,
    NotificationChannel,
)

__all__ = [
    "ApprovalAction",
    "BatchApprovalService",
    "BatchSummary",
    "NoOpNotificationChannel",
    "NotificationChannel",
]
