"""Public service entry points for app.services."""

from __future__ import annotations

from importlib import import_module
from typing import Any

_EXPORTS: dict[str, tuple[str, str]] = {
    "AgentService": (".agent_service", "AgentService"),
    "AssistantService": (".assistant_service", "AssistantService"),
    "CallService": (".call_service", "CallService"),
    "ClinicPackageService": (".clinic_package_service", "ClinicPackageService"),
    "CockpitService": (".cockpit_service", "CockpitService"),
    "HealthService": (".health_service", "HealthService"),
    "HustleService": (".hustle_service", "HustleService"),
    "LeadService": (".lead_service", "LeadService"),
    "LocalCLIProvider": (".ai_providers.local_cli", "LocalCLIProvider"),
    "MessageService": (".message_service", "MessageService"),
    "PipelineService": (".pipeline_service", "PipelineService"),
    "RAGIndexingService": (".rag_service", "RAGIndexingService"),
    "SSE_SUBSCRIBERS": (".event_bus", "SSE_SUBSCRIBERS"),
    "TrackingService": (".tracking_service", "TrackingService"),
    "WorkflowConflictError": (".workflow_runner", "WorkflowConflictError"),
    "broadcast_sse": (".event_bus", "broadcast_sse"),
    "clear_terminal_logs": (".event_bus", "clear_terminal_logs"),
    "emit_pipeline_step": (".event_bus", "emit_pipeline_step"),
    "emit_terminal_log": (".event_bus", "emit_terminal_log"),
    "get_cache_manager": (".cache_manager", "get_cache_manager"),
    "get_job_queue": (".job_queue", "get_job_queue"),
    "get_terminal_logs": (".event_bus", "get_terminal_logs"),
    "is_autopilot_running": (".event_bus", "is_autopilot_running"),
    "run_workflow": (".workflow_runner", "run_workflow"),
    "set_autopilot_running": (".event_bus", "set_autopilot_running"),
    "set_main_event_loop": (".event_bus", "set_main_event_loop"),
}

__all__ = sorted(_EXPORTS)


def __getattr__(name: str) -> Any:
    target = _EXPORTS.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr_name = target
    value = getattr(import_module(module_name, __name__), attr_name)
    globals()[name] = value
    return value
