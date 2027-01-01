from __future__ import annotations

import os
import tempfile
from collections import defaultdict

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.optimizer import ResourceInput, TaskInput, solve_cpsat, solve_greedy
from app.seed import seed_database


def _sample_tasks():
    return [
        TaskInput("T1", "Core Auth", 4, 24, 3, ["backend"], []),
        TaskInput("T2", "Dashboard UI", 6, 32, 2, ["frontend"], ["T1"]),
        TaskInput("T3", "Auth QA", 2, 20, 5, ["qa"], ["T1"]),
        TaskInput("T4", "DB Migration", 8, 40, 1, ["backend"], []),
    ]


def _sample_resources():
    return [
        ResourceInput("R1", "Backend & QA", ["backend", "qa"], 9, 17, 8),
        ResourceInput("R2", "Frontend", ["frontend"], 10, 18, 8),
    ]


def _assert_schedule_valid(result, tasks, resources):
    assert result.status in ("OPTIMAL", "FEASIBLE")
    assert len(result.assignments) == len(tasks)
    by_id = {a.task_id: a for a in result.assignments}
    res_map = {r.id: r for r in resources}
    task_map = {t.id: t for t in tasks}

    # 1. Dependency ordering
    for t in tasks:
        a = by_id[t.id]
        for dep in t.dependencies:
            assert a.start_hour >= by_id[dep].end_hour, (
                f"{t.id} starts at {a.start_hour} before dependency {dep} ends at {by_id[dep].end_hour}"
            )

    # 2. Skill matching
    for a in result.assignments:
        r = res_map[a.resource_id]
        t = task_map[a.task_id]
        assert set(t.required_skills).issubset(set(r.skills))

    # 3. Shift-window feasibility
    for a in result.assignments:
        r = res_map[a.resource_id]
        day = a.start_hour // 24
        win_start = day * 24 + r.shift_start_hour
        win_end = day * 24 + r.shift_end_hour
        assert a.start_hour >= win_start
        assert a.end_hour <= win_end

    # 4. Resource overlap & 5. Daily capacity
    by_res = defaultdict(list)
    by_res_day = defaultdict(int)
    for a in result.assignments:
        by_res[a.resource_id].append((a.start_hour, a.end_hour))
        by_res_day[(a.resource_id, a.start_hour // 24)] += a.duration_hours

    for rid, ivs in by_res.items():
        ivs.sort()
        for i in range(len(ivs) - 1):
            assert ivs[i][1] <= ivs[i + 1][0], f"Overlap on {rid}: {ivs[i]} vs {ivs[i + 1]}"

    for (rid, _day), used in by_res_day.items():
        assert used <= res_map[rid].daily_capacity_hours


@pytest.mark.parametrize("solver_fn", [solve_greedy, solve_cpsat])
def test_optimizers_respect_all_constraints(solver_fn):
    tasks = _sample_tasks()
    resources = _sample_resources()
    res = solver_fn(tasks, resources, horizon_hours=72)
    _assert_schedule_valid(res, tasks, resources)


def test_daily_capacity_enforced():
    # Resource has 8h shift (9..17) but only 5h daily capacity
    tasks = [
        TaskInput("T1", "Task 1", 4, 48, 3, ["backend"], []),
        TaskInput("T2", "Task 2", 4, 48, 3, ["backend"], []),
    ]
    resources = [
        ResourceInput("R1", "Limited Cap", ["backend"], 9, 17, 5),
    ]
    for solver_fn in (solve_greedy, solve_cpsat):
        res = solver_fn(tasks, resources, horizon_hours=72)
        _assert_schedule_valid(res, tasks, resources)
        days = {a.start_hour // 24 for a in res.assignments}
        assert len(days) == 2


def test_infeasible_missing_skill():
    tasks = [TaskInput("T1", "ML Task", 4, 24, 5, ["ml"], [])]
    resources = _sample_resources()
    for solver_fn in (solve_greedy, solve_cpsat):
        res = solver_fn(tasks, resources, horizon_hours=72)
        assert res.status == "INFEASIBLE"
        assert res.assignments == []
        assert res.error_message


def test_infeasible_cyclic_dependency():
    tasks = [
        TaskInput("T1", "A", 2, 24, 3, ["backend"], ["T2"]),
        TaskInput("T2", "B", 2, 24, 3, ["backend"], ["T1"]),
    ]
    resources = _sample_resources()
    for solver_fn in (solve_greedy, solve_cpsat):
        res = solver_fn(tasks, resources, horizon_hours=72)
        assert res.status == "INFEASIBLE"
        assert res.assignments == []


def test_infeasible_horizon_too_short():
    tasks = [
        TaskInput("T1", "Long 1", 6, 24, 3, ["backend"], []),
        TaskInput("T2", "Long 2", 6, 24, 3, ["backend"], ["T1"]),
    ]
    resources = [ResourceInput("R1", "Solo", ["backend"], 9, 17, 8)]
    res = solve_cpsat(tasks, resources, horizon_hours=24)
    assert res.status in ("INFEASIBLE", "MODEL_INVALID")
    assert res.assignments == []


@pytest.fixture()
def client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    test_engine = create_engine(
        f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()
    seed_database(db)
    db.close()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    test_engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def test_api_crud_solve_and_analytics(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    tasks = client.get("/api/tasks").json()
    assert len(tasks) >= 4

    resources = client.get("/api/resources").json()
    assert len(resources) >= 2

    # Create task
    new_t = client.post(
        "/api/tasks",
        json={
            "name": "API Smoke Task",
            "duration_hours": 2,
            "deadline_hour": 48,
            "priority": 4,
            "required_skills": ["backend"],
            "dependencies": ["T1"],
            "status": "pending",
        },
    )
    assert new_t.status_code == 201
    created_id = new_t.json()["id"]

    # Update task
    upd = client.put(f"/api/tasks/{created_id}", json={"priority": 5})
    assert upd.status_code == 200
    assert upd.json()["priority"] == 5

    # Solve with both algorithms
    for alg in ("greedy", "cpsat"):
        solve_resp = client.post(
            "/api/solve",
            json={"algorithm": alg, "horizon_hours": 96, "time_limit_seconds": 5.0},
        )
        assert solve_resp.status_code == 200, f"{alg}: {solve_resp.text}"
        body = solve_resp.json()
        assert body["status"] in ("OPTIMAL", "FEASIBLE")
        assert len(body["assignments"]) == len(tasks) + 1

    # Delete created task
    del_resp = client.delete(f"/api/tasks/{created_id}")
    assert del_resp.status_code == 200

    # Runs and Analytics
    runs_resp = client.get("/api/runs")
    assert runs_resp.status_code == 200
    assert len(runs_resp.json()) >= 2

    analytics_resp = client.get("/api/analytics")
    assert analytics_resp.status_code == 200
    a_data = analytics_resp.json()
    assert a_data["latest_greedy"] is not None
    assert a_data["latest_cpsat"] is not None


def test_whatif_scenario_isolation(client):
    before_tasks = client.get("/api/tasks").json()
    before_resources = client.get("/api/resources").json()
    before_runs = client.get("/api/runs").json()

    resp = client.post(
        "/api/whatif",
        json={
            "algorithm": "cpsat",
            "horizon_hours": 96,
            "hypothetical_tasks": [
                {
                    "name": "Hypothetical Urgent Hotfix",
                    "duration_hours": 4,
                    "deadline_hour": 16,
                    "priority": 5,
                    "required_skills": ["backend"],
                    "dependencies": [],
                }
            ],
            "task_overrides": [{"id": "T2", "deadline_hour": 24}],
            "resource_overrides": [{"id": "R1", "daily_capacity_hours": 6}],
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["baseline"]["kpis"]["total_tasks"] == len(before_tasks)
    assert data["simulated"]["kpis"]["total_tasks"] == len(before_tasks) + 1
    assert "on_time_percentage_delta" in data["delta"]

    # Verify original DB state was NOT mutated
    after_tasks = client.get("/api/tasks").json()
    after_resources = client.get("/api/resources").json()
    after_runs = client.get("/api/runs").json()

    assert len(after_tasks) == len(before_tasks)
    assert after_resources == before_resources
    assert len(after_runs) == len(before_runs)


def test_csv_import_endpoints(client):
    tasks_csv = "id,name,duration_hours,deadline_hour,priority,required_skills,dependencies,status\nT99,Imported Task,2,48,3,backend,,pending\n"
    res_csv = "id,name,skills,shift_start_hour,shift_end_hour,daily_capacity_hours\nR99,Imported Eng,backend;qa,9,17,8\n"

    r1 = client.post(
        "/api/import/tasks",
        files={"file": ("tasks.csv", tasks_csv.encode("utf-8"), "text/csv")},
    )
    assert r1.status_code == 200
    assert r1.json()["imported"] == 1

    r2 = client.post(
        "/api/import/resources",
        files={"file": ("resources.csv", res_csv.encode("utf-8"), "text/csv")},
    )
    assert r2.status_code == 200
    assert r2.json()["imported"] == 1

    task_ids = {t["id"] for t in client.get("/api/tasks").json()}
    res_ids = {r["id"] for r in client.get("/api/resources").json()}
    assert "T99" in task_ids
    assert "R99" in res_ids
