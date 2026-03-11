from __future__ import annotations


def test_people_crud_flow(client, auth_headers):
    create_response = client.post(
        "/api/people",
        json={
            "full_name": "Jordan Rivera",
            "nickname": "Jordan",
            "reference_code": "J-001",
            "notes": "Test profile",
            "status": "active",
        },
        headers=auth_headers,
    )
    assert create_response.status_code == 201
    person_id = create_response.json()["id"]

    list_response = client.get("/api/people", headers=auth_headers)
    assert list_response.status_code == 200
    assert list_response.json()["total"] == 1

    update_response = client.patch(
        f"/api/people/{person_id}",
        json={"status": "inactive"},
        headers=auth_headers,
    )
    assert update_response.status_code == 200
    assert update_response.json()["status"] == "inactive"
