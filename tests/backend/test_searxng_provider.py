from unittest.mock import MagicMock, patch

import httpx
import pytest

from app.autopilot.search.base import SearchUnavailable
from app.autopilot.search.searxng_provider import SearXNGSearchProvider, SearXNGSession


def test_session_starts_and_stops_container_on_normal_exit():
    ok_proc = MagicMock(returncode=0)
    ok_resp = MagicMock(status_code=200)

    with (
        patch("app.autopilot.search.searxng_provider.subprocess.run", return_value=ok_proc) as mock_run,
        patch("app.autopilot.search.searxng_provider.httpx.get", return_value=ok_resp),
    ):
        with SearXNGSession(container_name="test-searxng", port=8080, ready_timeout=2.0) as session:
            assert session.base_url == "http://localhost:8080"
            assert mock_run.call_count == 1
            start_cmd = mock_run.call_args_list[0].args[0]
            assert start_cmd[0] == "docker"
            assert "run" in start_cmd
            assert "searxng/searxng" in start_cmd

        assert mock_run.call_count == 2
        stop_cmd = mock_run.call_args_list[1].args[0]
        assert stop_cmd[0] == "docker"
        assert "rm" in stop_cmd
        assert "test-searxng" in stop_cmd


def test_session_stops_container_on_exception():
    ok_proc = MagicMock(returncode=0)
    ok_resp = MagicMock(status_code=200)

    with (
        patch("app.autopilot.search.searxng_provider.subprocess.run", return_value=ok_proc) as mock_run,
        patch("app.autopilot.search.searxng_provider.httpx.get", return_value=ok_resp),
    ):
        with pytest.raises(RuntimeError, match="boom"):
            with SearXNGSession(container_name="test-searxng", ready_timeout=2.0):
                raise RuntimeError("boom")

        assert mock_run.call_count == 2
        stop_cmd = mock_run.call_args_list[1].args[0]
        assert "rm" in stop_cmd
        assert "test-searxng" in stop_cmd


def test_search_normalizes_searxng_json_results():
    payload = {
        "results": [
            {
                "title": "Smile Dental Clinic",
                "url": "https://smiledental.example",
                "content": "Best dental clinic in Noida Sector 18.",
            },
            {
                "title": "Care Dental Noida",
                "url": "https://caredental.example",
                "content": "Affordable implants and root canal.",
            },
        ]
    }
    mock_resp = MagicMock(status_code=200)
    mock_resp.json.return_value = payload

    with patch("app.autopilot.search.searxng_provider.httpx.get", return_value=mock_resp) as mock_get:
        provider = SearXNGSearchProvider(base_url="http://localhost:8080")
        results = provider.search("dental clinic Noida", max_results=1)

    mock_get.assert_called_once()
    call_kwargs = mock_get.call_args.kwargs
    assert call_kwargs["params"] == {"format": "json", "q": "dental clinic Noida"}
    assert results == [
        {
            "title": "Smile Dental Clinic",
            "link": "https://smiledental.example",
            "snippet": "Best dental clinic in Noida Sector 18.",
        }
    ]


def test_search_supports_num_results_kwarg():
    payload = {
        "results": [
            {"title": f"Clinic {i}", "url": f"https://c{i}.example", "content": f"Desc {i}"}
            for i in range(5)
        ]
    }
    mock_resp = MagicMock(status_code=200)
    mock_resp.json.return_value = payload

    with patch("app.autopilot.search.searxng_provider.httpx.get", return_value=mock_resp):
        provider = SearXNGSearchProvider()
        results = provider.search("dental clinic Noida", num_results=2)

    assert len(results) == 2


def test_search_raises_on_http_503_and_session_exits_cleanly():
    ok_proc = MagicMock(returncode=0)
    ready_resp = MagicMock(status_code=200)
    err_resp = MagicMock(status_code=503)

    with (
        patch("app.autopilot.search.searxng_provider.subprocess.run", return_value=ok_proc) as mock_run,
        patch("app.autopilot.search.searxng_provider.httpx.get", side_effect=[ready_resp, err_resp]),
    ):
        with pytest.raises(SearchUnavailable, match="503"):
            with SearXNGSession(container_name="test-searxng", ready_timeout=2.0):
                provider = SearXNGSearchProvider()
                provider.search("dental clinic Noida")

        assert mock_run.call_count == 2
        assert "rm" in mock_run.call_args_list[1].args[0]


def test_search_raises_on_connection_error():
    with patch(
        "app.autopilot.search.searxng_provider.httpx.get",
        side_effect=httpx.ConnectError("Connection refused"),
    ):
        provider = SearXNGSearchProvider()
        with pytest.raises(SearchUnavailable):
            provider.search("dental clinic Noida")


def test_session_mounts_settings_with_json_and_cleans_up_temp_file():
    import os

    ok_proc = MagicMock(returncode=0)
    ready_resp = MagicMock(status_code=200)
    mounted_path = None

    with (
        patch("app.autopilot.search.searxng_provider.subprocess.run", return_value=ok_proc) as mock_run,
        patch("app.autopilot.search.searxng_provider.httpx.get", return_value=ready_resp),
    ):
        with SearXNGSession(container_name="test-searxng", ready_timeout=2.0):
            run_cmd = mock_run.call_args_list[0].args[0]
            assert "-v" in run_cmd
            mount_spec = run_cmd[run_cmd.index("-v") + 1]
            assert mount_spec.endswith(":/etc/searxng/settings.yml:ro")
            mounted_path = mount_spec.split(":", 1)[0]
            assert os.path.exists(mounted_path)
            with open(mounted_path, "r", encoding="utf-8") as fh:
                content = fh.read()
            assert "json" in content
            assert "limiter: false" in content

    assert mounted_path is not None
    assert not os.path.exists(mounted_path)
