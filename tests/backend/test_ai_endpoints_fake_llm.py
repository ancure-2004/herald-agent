from app.llm import FakeLLMClient


def _create_test_lead_id(client) -> int:
    leads_resp = client.get("/api/v1/leads")
    assert leads_resp.status_code == 200
    hustle_id = leads_resp.json()[0]["hustle_id"]
    resp = client.post(
        "/api/v1/leads",
        json={
            "hustle_id": hustle_id,
            "name": "FakeLLM Test Clinic",
            "city": "Bengaluru",
            "status": "Verified Ready",
            "next_action": "Follow up",
            "next_action_due_at": "2026-12-31T12:00:00Z",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def test_ai_endpoints_use_fake_llm_offline(client):
    lead_id = _create_test_lead_id(client)

    reply_resp = client.get(f"/api/v1/leads/{lead_id}/reply-suggestions")
    assert reply_resp.status_code == 200, reply_resp.text
    reply_data = reply_resp.json()
    assert "suggestions" in reply_data
    assert len(reply_data["suggestions"]) == 3
    for item in reply_data["suggestions"]:
        assert item["category"]
        assert item["text"]
        assert item["tone"]

    brief_resp = client.get(f"/api/v1/leads/{lead_id}/call-brief")
    assert brief_resp.status_code == 200, brief_resp.text
    brief_data = brief_resp.json()
    assert brief_data["prep_brief"]
    assert isinstance(brief_data["past_commitments"], list)
    assert isinstance(brief_data["key_objections"], list)


def test_ai_endpoints_handle_fake_llm_provider_error(client, monkeypatch):
    lead_id = _create_test_lead_id(client)

    def _boom(self, prompt, response_model, **kwargs):
        raise RuntimeError("Simulated provider outage")

    monkeypatch.setattr(FakeLLMClient, "generate_structured", _boom)

    resp = client.get(f"/api/v1/leads/{lead_id}/call-brief?force_regenerate=true")
    assert resp.status_code >= 500
    body = resp.json()
    assert "detail" in body or "error" in body
