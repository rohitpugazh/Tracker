def test_create_get_update_list(client, make_recipe):
    recipe = make_recipe(
        description="Weekly meal prep staple",
        ingredients_raw="600g chicken breast\n300g basmati rice",
    )
    assert recipe["ingredients_raw"].startswith("600g")

    resp = client.patch(f"/recipes/{recipe['id']}", json={"cal_per_serving": 500})
    assert resp.status_code == 200
    assert resp.json()["cal_per_serving"] == 500

    make_recipe(name="Apple Pie")
    names = [r["name"] for r in client.get("/recipes/").json()]
    assert names == ["Apple Pie", "Chicken Rice Bowl"]  # alphabetical


def test_optional_text_fields_can_be_cleared(client, make_recipe):
    recipe = make_recipe(description="old", ingredients_url="https://example.com/r")
    resp = client.patch(
        f"/recipes/{recipe['id']}", json={"description": None, "ingredients_url": None}
    )
    assert resp.status_code == 200
    assert resp.json()["description"] is None
    assert resp.json()["ingredients_url"] is None


def test_rejects_zero_servings(client):
    resp = client.post(
        "/recipes/",
        json={
            "name": "Broken",
            "total_servings": 0,
            "cal_per_serving": 1,
            "protein_per_serving": 1,
            "carbs_per_serving": 1,
            "fat_per_serving": 1,
            "fiber_per_serving": 1,
        },
    )
    assert resp.status_code == 422


def test_deleting_recipe_keeps_logged_meals(client, make_recipe):
    recipe = make_recipe()
    log = client.post(
        "/meal-logs/",
        json={"date": "2026-04-06", "meal_type": "lunch", "recipe_id": recipe["id"]},
    ).json()

    assert client.delete(f"/recipes/{recipe['id']}").status_code == 204

    kept = client.get(f"/meal-logs/{log['id']}").json()
    assert kept["recipe_id"] is None
    assert kept["name"] == "Chicken Rice Bowl"
    assert kept["calories"] == 480
