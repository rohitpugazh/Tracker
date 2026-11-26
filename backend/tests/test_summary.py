import pytest

from app.database import normalize_database_url


def test_summary_without_active_goal(client, manual_entry):
    client.post("/meal-logs/", json=manual_entry())
    client.post("/meal-logs/", json=manual_entry(meal_type="snacks", calories=100))

    summary = client.get("/summary/", params={"date": "2026-04-06"}).json()
    assert len(summary["meals"]) == 2
    assert summary["totals"]["calories"] == 480
    assert summary["goal"] is None
    assert summary["goal_name"] is None
    assert summary["deltas"] is None


def test_summary_deltas_against_active_goal(client, make_profile, manual_entry):
    make_profile(name="Cutting", activate=True)
    make_profile(name="Bulking", cal_target=3000)  # inactive -- must be ignored
    client.post("/meal-logs/", json=manual_entry())

    summary = client.get("/summary/", params={"date": "2026-04-06"}).json()
    assert summary["goal_name"] == "Cutting"
    assert summary["goal"]["calories"] == 1900
    assert summary["deltas"]["calories"] == pytest.approx(380 - 1900)
    assert summary["deltas"]["protein"] == pytest.approx(20 - 160)


def test_summary_for_empty_day(client):
    summary = client.get("/summary/", params={"date": "2020-01-01"}).json()
    assert summary["meals"] == []
    assert summary["totals"] == {
        "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "fiber": 0,
    }


def test_day_totals_groups_by_date(client, manual_entry):
    client.post("/meal-logs/", json=manual_entry(date="2026-04-06"))
    client.post("/meal-logs/", json=manual_entry(date="2026-04-06", calories=120))
    client.post("/meal-logs/", json=manual_entry(date="2026-04-08"))
    client.post("/meal-logs/", json=manual_entry(date="2026-05-01"))  # out of range

    days = client.get(
        "/summary/days", params={"start": "2026-04-01", "end": "2026-04-30"}
    ).json()
    assert [d["date"] for d in days] == ["2026-04-06", "2026-04-08"]
    assert days[0]["entries"] == 2
    assert days[0]["calories"] == 500


@pytest.mark.parametrize(
    "start,end",
    [("2026-04-30", "2026-04-01"), ("2024-01-01", "2026-01-01")],
)
def test_day_totals_rejects_bad_ranges(client, start, end):
    resp = client.get("/summary/days", params={"start": start, "end": end})
    assert resp.status_code == 422


@pytest.mark.parametrize(
    "url,expected",
    [
        ("postgresql://u:p@localhost/tracker", "postgresql+psycopg://u:p@localhost/tracker"),
        ("postgres://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
        ("postgresql+psycopg://u@h/db", "postgresql+psycopg://u@h/db"),
        ("sqlite:///./tracker.db", "sqlite:///./tracker.db"),
    ],
)
def test_normalize_database_url(url, expected):
    assert normalize_database_url(url) == expected
