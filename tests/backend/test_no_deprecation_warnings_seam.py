import warnings

from sqlalchemy.exc import SADeprecationWarning

from app.database import SessionLocal
from app.repositories.lead_repo import LeadRepository


def test_list_leads_emits_no_sa_deprecation_warning(client):
    db = SessionLocal()
    try:
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always", SADeprecationWarning)
            leads = LeadRepository.list_leads(db)
    finally:
        db.close()

    sa_deprecations = [
        str(w.message) for w in caught if issubclass(w.category, SADeprecationWarning)
    ]
    assert sa_deprecations == [], f"Unexpected SADeprecationWarning(s): {sa_deprecations}"
    assert isinstance(leads, list)
