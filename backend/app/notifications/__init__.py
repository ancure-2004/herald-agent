"""Notification channel interfaces and batch approval orchestration."""

from .channel import (
    ApprovalAction,
    BatchApprovalService,
    BatchSummary,
    NoOpNotificationChannel,
    NotificationChannel,
)
from .slack_channel import SlackNotificationChannel

__all__ = [
    "ApprovalAction",
    "BatchApprovalService",
    "BatchSummary",
    "NoOpNotificationChannel",
    "NotificationChannel",
    "SlackNotificationChannel",
]
