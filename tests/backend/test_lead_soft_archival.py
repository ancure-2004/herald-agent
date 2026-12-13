from fastapi.testclient import TestClient


def _create_lead(client: TestClient, name: str, phone: str) -> int:
    resp = client.post(
        "/api/v1/leads",
        json={
            "hustle_id": 1,
            "name": name,
            "primary_phone": phone,
            "city": "Bengaluru",
            "next_action": "Follow up",
            "next_action_due_at": "2026-12-14T10:00:00Z",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def test_archive_lead_excludes_from_default_listing_and_keeps_db_row(client: TestClient):
    active_id = _create_lead(client, "Active Lead", "+919800000001")
    archived_id = _create_lead(client, "Archived Lead", "+919800000002")

    archive_resp = client.post(f"/api/v1/leads/{archived_id}/archive?reason=No+longer+needed")
    assert archive_resp.status_code == 200, archive_resp.text
    assert archive_resp.json()["is_archived"] is True

    list_resp = client.get("/api/v1/leads")
    assert list_resp.status_code == 200, list_resp.text
    listed_ids = {item["id"] for item in list_resp.json()}
    assert active_id in listed_ids
    assert archived_id not in listed_ids

    all_resp = client.get("/api/v1/leads?include_archived=true")
    assert all_resp.status_code == 200, all_resp.text
    archived_rows = [item for item in all_resp.json() if item["id"] == archived_id]
    assert len(archived_rows) == 1
    assert archived_rows[0]["is_archived"] is True


def test_delete_lead_is_blocked(client: TestClient):
    lead_id = _create_lead(client, "Protected Lead", "+919800000003")
    resp = client.delete(f"/api/v1/leads/{lead_id}")
    assert resp.status_code in (403, 405), resp.text


def test_wipe_leads_soft_archives_instead_of_hard_deleting(client: TestClient):
    lead_id = _create_lead(client, "Wiped Lead", "+919800000004")

    wipe_resp = client.post(
        "/api/v1/admin/wipe-leads",
        headers={"X-Confirm-Wipe": "PERMANENTLY_DELETE_ALL"},
    )
    assert wipe_resp.status_code == 200, wipe_resp.text

    list_resp = client.get("/api/v1/leads")
    assert list_resp.status_code == 200, list_resp.text
    assert all(item["id"] != lead_id for item in list_resp.json())

    all_resp = client.get("/api/v1/leads?include_archived=true")
    assert all_resp.status_code == 200, all_resp.text
    wiped_rows = [item for item in all_resp.json() if item["id"] == lead_id]
    assert len(wiped_rows) == 1
    assert wiped_rows[0]["is_archived"] is True
