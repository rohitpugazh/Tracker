def test_create_list_update_delete(client, make_profile):
    profile = make_profile()
    assert profile["is_active"] is False

    resp = client.patch(f"/goal-profiles/{profile['id']}", json={"cal_target": 2000})
    assert resp.status_code == 200
    assert resp.json()["cal_target"] == 2000
    assert resp.json()["protein_target"] == 160  # untouched fields keep their value

    assert len(client.get("/goal-profiles/").json()) == 1
    assert client.delete(f"/goal-profiles/{profile['id']}").status_code == 204
    assert client.get(f"/goal-profiles/{profile['id']}").status_code == 404


def test_only_one_profile_active_at_a_time(client, make_profile):
    cutting = make_profile(name="Cutting", activate=True)
    bulking = make_profile(name="Bulking")

    client.patch(f"/goal-profiles/{bulking['id']}/activate")

    profiles = {p["name"]: p for p in client.get("/goal-profiles/").json()}
    assert profiles["Bulking"]["is_active"] is True
    assert profiles["Cutting"]["is_active"] is False
    # Active profile is listed first.
    assert client.get("/goal-profiles/").json()[0]["id"] == bulking["id"]
    assert cutting["is_active"] is True  # it *was* active before the switch


def test_rejects_negative_targets_and_blank_name(client, make_profile):
    body = {
        "name": "  ",
        "cal_target": -1,
        "protein_target": 1,
        "carbs_target": 1,
        "fat_target": 1,
        "fiber_target": 1,
    }
    resp = client.post("/goal-profiles/", json=body)
    assert resp.status_code == 422
    bad_fields = {err["loc"][-1] for err in resp.json()["detail"]}
    assert {"name", "cal_target"} <= bad_fields


def test_patch_cannot_null_a_required_column(client, make_profile):
    profile = make_profile()
    resp = client.patch(f"/goal-profiles/{profile['id']}", json={"name": None})
    assert resp.status_code == 422
    assert "name" in resp.text
