import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))


def test_manual_reply_stop_passes_without_suppression():
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "pytest",
            "tests/backend/test_milestone2_services.py",
            "-k",
            "test_manual_reply_stop_activates_dnc_and_clears_needs_followup",
        ],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, f"Expected pass, got {result.returncode}:\n{result.stdout}\n{result.stderr}"


def test_embedding_service_lazy_load_and_unload_passes_without_suppression():
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "pytest",
            "tests/backend/test_ai_features_phase3.py",
            "-k",
            "test_embedding_service_lazy_load_and_unload",
        ],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, f"Expected pass, got {result.returncode}:\n{result.stdout}\n{result.stderr}"


def test_unloaded_embedding_service_returns_clean_state():
    script = (
        "import sys; "
        f"sys.path.insert(0, {str(ROOT / 'backend')!r}); "
        "from app.services.rag_service import EmbeddingService; "
        "EmbeddingService.unload_model(); "
        "assert EmbeddingService._model_instance is None; "
        "result = EmbeddingService.embed_texts(['test query']); "
        "assert isinstance(result, list); "
        "assert len(result) == 1"
    )
    result = subprocess.run(
        [sys.executable, "-c", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, f"Expected pass, got {result.returncode}:\n{result.stdout}\n{result.stderr}"
