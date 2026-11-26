import pytest


def test_recipe_mode_multiplies_per_serving_macros(client, make_recipe):
    recipe = make_recipe()
    resp = client.post(
        "/meal-logs/",
        json={
            "date": "2026-04-06",
            "meal_type": "lunch",
            "recipe_id": recipe["id"],
            "servings": 1.5,
        },
    )
    assert resp.status_code == 201, resp.text
    log = resp.json()
    assert log["name"] == "Chicken Rice Bowl"
    assert log["recipe_id"] == recipe["id"]
    assert log["servings"] == 1.5
    assert log["calories"] == pytest.approx(720)
    assert log["protein"] == pytest.approx(63)
    assert log["fiber"] == pytest.approx(6)
    assert log["time"]  # auto-filled to "now"


def test_recipe_mode_name_override_and_missing_recipe(client, make_recipe):
    recipe = make_recipe()
    named = client.post(
        "/meal-logs/",
        json={
            "date": "2026-04-06",
            "meal_type": "dinner",
            "recipe_id": recipe["id"],
            "name": "Half bowl",
        },
    ).json()
    assert named["name"] == "Half bowl"

    missing = client.post(
        "/meal-logs/", json={"date": "2026-04-06", "meal_type": "dinner", "recipe_id": 999}
    )
    assert missing.status_code == 404


def test_editing_recipe_does_not_change_history(client, make_recipe):
    recipe = make_recipe()
    log = client.post(
        "/meal-logs/",
        json={"date": "2026-04-06", "meal_type": "lunch", "recipe_id": recipe["id"]},
    ).json()

    client.patch(f"/recipes/{recipe['id']}", json={"cal_per_serving": 9999})

    assert client.get(f"/meal-logs/{log['id']}").json()["calories"] == 480


def test_manual_mode_stores_values_as_sent(client, manual_entry):
    resp = client.post("/meal-logs/", json=manual_entry(servings=2, calories=760))
    assert resp.status_code == 201
    log = resp.json()
    assert log["recipe_id"] is None
    assert log["servings"] == 2
    assert log["calories"] == 760
    assert log["time"] == "08:00:00"


def test_manual_mode_requires_name_and_all_macros(client):
    resp = client.post(
        "/meal-logs/",
        json={"date": "2026-04-06", "meal_type": "snacks", "name": "Apple", "calories": 95},
    )
    assert resp.status_code == 422
    for field in ("protein", "carbs", "fat", "fiber"):
        assert field in resp.text


@pytest.mark.parametrize("servings", [0, -1])
def test_rejects_non_positive_servings(client, manual_entry, servings):
    assert client.post("/meal-logs/", json=manual_entry(servings=servings)).status_code == 422


def test_list_filters_by_date(client, manual_entry):
    client.post("/meal-logs/", json=manual_entry(date="2026-04-06"))
    client.post("/meal-logs/", json=manual_entry(date="2026-04-07"))

    assert len(client.get("/meal-logs/").json()) == 2
    day = client.get("/meal-logs/", params={"date": "2026-04-07"}).json()
    assert [m["date"] for m in day] == ["2026-04-07"]


def test_changing_servings_rescales_macros(client, make_recipe):
    recipe = make_recipe()
    log = client.post(
        "/meal-logs/",
        json={
            "date": "2026-04-06",
            "meal_type": "lunch",
            "recipe_id": recipe["id"],
            "servings": 2,
        },
    ).json()
    assert log["calories"] == 960

    updated = client.patch(f"/meal-logs/{log['id']}", json={"servings": 3}).json()
    assert updated["servings"] == 3
    assert updated["calories"] == pytest.approx(1440)
    assert updated["protein"] == pytest.approx(126)


def test_explicit_macro_wins_over_rescaling(client, manual_entry):
    log = client.post("/meal-logs/", json=manual_entry()).json()
    updated = client.patch(
        f"/meal-logs/{log['id']}", json={"servings": 2, "calories": 700}
    ).json()
    assert updated["calories"] == 700           # sent explicitly
    assert updated["protein"] == pytest.approx(40)  # scaled 20 -> 40


def test_patch_without_servings_leaves_other_fields(client, manual_entry):
    log = client.post("/meal-logs/", json=manual_entry()).json()
    updated = client.patch(
        f"/meal-logs/{log['id']}", json={"meal_type": "snacks", "time": "10:30:00"}
    ).json()
    assert updated["meal_type"] == "snacks"
    assert updated["time"] == "10:30:00"
    assert updated["calories"] == 380


def test_delete(client, manual_entry):
    log = client.post("/meal-logs/", json=manual_entry()).json()
    assert client.delete(f"/meal-logs/{log['id']}").status_code == 204
    assert client.get(f"/meal-logs/{log['id']}").status_code == 404
    assert client.delete(f"/meal-logs/{log['id']}").status_code == 404
