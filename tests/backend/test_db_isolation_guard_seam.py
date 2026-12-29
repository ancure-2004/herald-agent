import pytest

from app.db.session import ensure_safe_test_database_url


def test_pytest_blocks_non_test_postgres_url(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "1")
    with pytest.raises(RuntimeError, match="_test"):
        ensure_safe_test_database_url("postgresql://user:pass@localhost/herald")


def test_pytest_allows_sqlite_and_test_postgres_urls(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "1")

    ensure_safe_test_database_url("sqlite:///:memory:")
    ensure_safe_test_database_url("postgresql://user:pass@localhost/herald_test")
