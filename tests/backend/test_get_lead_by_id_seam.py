def test_get_lead_by_id_in_openapi(client):
    schema = client.app.openapi()
    assert "/api/v1/leads/{lead_id}" in schema["paths"]
    assert "get" in schema["paths"]["/api/v1/leads/{lead_id}"]


def test_get_lead_by_id_returns_active_lead(client):
    list_res = client.get("/api/v1/leads")
    assert list_res.status_code == 200
    items = list_res.json()
    if isinstance(items, dict):
        items = items.get("items", [])
    assert len(items) > 0
    active_lead = items[0]

    res = client.get(f"/api/v1/leads/{active_lead['id']}")
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == active_lead["id"]
    assert body["name"] == active_lead["name"]

    legacy_res = client.get(f"/api/leads/{active_lead['id']}")
    assert legacy_res.status_code == 200
    assert legacy_res.json()["id"] == active_lead["id"]


def test_get_lead_by_id_returns_404_for_missing_or_archived(client):
    missing_res = client.get("/api/v1/leads/999999")
    assert missing_res.status_code == 404

    list_res = client.get("/api/v1/leads")
    assert list_res.status_code == 200
    items = list_res.json()
    if isinstance(items, dict):
        items = items.get("items", [])
    assert len(items) > 0
    lead_id = items[0]["id"]

    archive_res = client.post(f"/api/v1/leads/{lead_id}/archive")
    assert archive_res.status_code == 200

    archived_res = client.get(f"/api/v1/leads/{lead_id}")
    assert archived_res.status_code == 404
