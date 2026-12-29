from pathlib import Path
from unittest.mock import MagicMock, patch

from app.autopilot.search.cache import DbCache
from app.autopilot.search.ddgs_provider import DDGSSearchProvider
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

REPO_ROOT = Path(__file__).resolve().parents[2]


def _make_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    return sessionmaker(bind=engine)()


def test_db_cache_roundtrips_list_value():
    db = _make_session()
    key = DbCache.make_key("ddgs", {"q": "dental"})
    payload = [{"title": "Clinic", "link": "https://example.com", "snippet": "care"}]

    DbCache.set(db, key, payload, provider="ddgs", ttl_hours=24)

    assert DbCache.get(db, key) == payload
    db.close()


def test_ddgs_provider_caches_list_results_with_correct_arg_order():
    db = _make_session()
    provider = DDGSSearchProvider()
    fake_ddgs_instance = MagicMock()
    fake_ddgs_instance.__enter__.return_value = fake_ddgs_instance
    fake_ddgs_instance.__exit__.return_value = False
    fake_ddgs_instance.text.return_value = [
        {"title": "Smile Clinic", "href": "https://smile.example.com", "body": "dental"}
    ]

    with patch("ddgs.DDGS", return_value=fake_ddgs_instance):
        first = provider.search("smile clinic saket", max_results=3, db=db, bypass_cache=False)

    assert first == [
        {"title": "Smile Clinic", "link": "https://smile.example.com", "snippet": "dental"}
    ]
    row = db.execute(text("SELECT provider, value FROM search_cache")).fetchone()
    assert row is not None, "Expected DDGSProvider.search to store results in search_cache"
    assert row[0] == "ddgs"
    db.close()


def test_code_of_conduct_has_no_garbled_attack_phrase():
    content = (REPO_ROOT / "CODE_OF_CONDUCT.md").read_text(encoding="utf-8")
    assert "attacking political or personal attacks" not in content
