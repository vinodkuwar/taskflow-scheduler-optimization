from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from typing import Dict, List

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from .config import CORS_ORIGINS, DEFAULT_HORIZON_HOURS, SOLVER_TIME_LIMIT_SECONDS
from .database import Base, SessionLocal, engine, get_db
from .models import OptimizationRunModel, ResourceModel, TaskModel
from .optimizer import ResourceInput, SolveResult, TaskInput, solve_cpsat, solve_greedy
from .schemas import (
    AnalyticsResponse,
    OptimizationKPIs,
    OptimizationRunOut,
    ResourceCreate,
    ResourceOut,
    ResourceUpdate,
    SolveRequest,
    TaskAssignment,
    TaskCreate,
    TaskOut,
    TaskUpdate,
    WhatIfComparison,
    WhatIfRequest,
)
from .seed import seed_database


def _to_task_inputs(rows: List[TaskModel]) -> List[TaskInput]:
    return [
        TaskInput(
            id=t.id,
            name=t.name,
            duration_hours=t.duration_hours,
            deadline_hour=t.deadline_hour,
            priority=t.priority,
            required_skills=list(t.required_skills or []),
            dependencies=list(t.dependencies or []),
            status=t.status,
        )
        for t in rows
    ]


def _to_resource_inputs(rows: List[ResourceModel]) -> List[ResourceInput]:
    return [
        ResourceInput(
            id=r.id,
            name=r.name,
            skills=list(r.skills or []),
            shift_start_hour=r.shift_start_hour,
            shift_end_hour=r.shift_end_hour,
            daily_capacity_hours=r.daily_capacity_hours,
        )
        for r in rows
    ]


def _run_model_to_out(row: OptimizationRunModel) -> OptimizationRunOut:
    assignments = [TaskAssignment(**a) for a in (row.assignments_json or [])]
    kpis = OptimizationKPIs(**(row.kpis_json or {}))
    return OptimizationRunOut(
        id=row.id,
        algorithm=row.algorithm,
        status=row.status,
        is_whatif=row.is_whatif,
        horizon_hours=row.horizon_hours,
        lateness_weight=row.lateness_weight,
        makespan_weight=row.makespan_weight,
        makespan_hours=row.makespan_hours,
        total_lateness_hours=row.total_lateness_hours,
        weighted_lateness=row.weighted_lateness,
        on_time_count=row.on_time_count,
        overdue_count=row.overdue_count,
        on_time_percentage=row.on_time_percentage,
        resource_utilization=row.resource_utilization,
        solve_time_ms=row.solve_time_ms,
        assignments=assignments,
        kpis=kpis,
        created_at=row.created_at,
    )


def _solve_result_to_out(res: SolveResult, run_id: int = 0, is_whatif: bool = False) -> OptimizationRunOut:
    return OptimizationRunOut(
        id=run_id,
        algorithm=res.algorithm,
        status=res.status,
        is_whatif=is_whatif,
        horizon_hours=res.horizon_hours,
        lateness_weight=res.lateness_weight,
        makespan_weight=res.makespan_weight,
        makespan_hours=res.makespan_hours,
        total_lateness_hours=res.total_lateness_hours,
        weighted_lateness=res.weighted_lateness,
        on_time_count=res.on_time_count,
        overdue_count=res.overdue_count,
        on_time_percentage=res.on_time_percentage,
        resource_utilization=res.resource_utilization,
        solve_time_ms=res.solve_time_ms,
        assignments=res.assignments,
        kpis=res.kpis,
        created_at=None,
    )


def _persist_run(db: Session, res: SolveResult, is_whatif: bool = False) -> OptimizationRunModel:
    run = OptimizationRunModel(
        algorithm=res.algorithm,
        status=res.status,
        is_whatif=is_whatif,
        horizon_hours=res.horizon_hours,
        lateness_weight=res.lateness_weight,
        makespan_weight=res.makespan_weight,
        makespan_hours=res.makespan_hours,
        total_lateness_hours=res.total_lateness_hours,
        weighted_lateness=res.weighted_lateness,
        on_time_count=res.on_time_count,
        overdue_count=res.overdue_count,
        on_time_percentage=res.on_time_percentage,
        resource_utilization=res.resource_utilization,
        solve_time_ms=res.solve_time_ms,
        assignments_json=[a.model_dump() for a in res.assignments],
        kpis_json=res.kpis.model_dump(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        if db.query(OptimizationRunModel).count() == 0:
            tasks = _to_task_inputs(db.query(TaskModel).all())
            resources = _to_resource_inputs(db.query(ResourceModel).all())
            if tasks and resources:
                greedy_res = solve_greedy(tasks, resources, horizon_hours=DEFAULT_HORIZON_HOURS)
                if greedy_res.status in ("OPTIMAL", "FEASIBLE"):
                    _persist_run(db, greedy_res, is_whatif=False)
                cpsat_res = solve_cpsat(
                    tasks,
                    resources,
                    horizon_hours=DEFAULT_HORIZON_HOURS,
                    time_limit_seconds=SOLVER_TIME_LIMIT_SECONDS,
                )
                if cpsat_res.status in ("OPTIMAL", "FEASIBLE"):
                    _persist_run(db, cpsat_res, is_whatif=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="TaskFlow — Intelligent Task Scheduling & Optimization API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "service": "taskflow-backend",
        "tasks_count": db.query(TaskModel).count(),
        "resources_count": db.query(ResourceModel).count(),
        "runs_count": db.query(OptimizationRunModel).count(),
    }


def _next_id(existing_ids: List[str], prefix: str) -> str:
    nums = []
    for eid in existing_ids:
        if eid.startswith(prefix) and eid[len(prefix) :].isdigit():
            nums.append(int(eid[len(prefix) :]))
    next_num = max(nums, default=0) + 1
    return f"{prefix}{next_num}"


@app.get("/api/tasks", response_model=List[TaskOut])
def list_tasks(db: Session = Depends(get_db)):
    return db.query(TaskModel).order_by(TaskModel.id).all()


@app.post("/api/tasks", response_model=TaskOut, status_code=201)
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    existing_ids = [r[0] for r in db.query(TaskModel.id).all()]
    task_id = payload.id or _next_id(existing_ids, "T")
    if db.query(TaskModel).filter(TaskModel.id == task_id).first():
        raise HTTPException(status_code=409, detail=f"Task '{task_id}' already exists.")

    task = TaskModel(
        id=task_id,
        name=payload.name,
        duration_hours=payload.duration_hours,
        deadline_hour=payload.deadline_hour,
        priority=payload.priority,
        required_skills=payload.required_skills,
        dependencies=payload.dependencies,
        status=payload.status,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@app.put("/api/tasks/{task_id}", response_model=TaskOut)
def update_task(task_id: str, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail=f"Task '{task_id}' not found.")

    update_data = payload.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(task, k, v)
    db.commit()
    db.refresh(task)
    return task


@app.delete("/api/tasks/{task_id}")
def delete_task(task_id: str, db: Session = Depends(get_db)):
    task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail=f"Task '{task_id}' not found.")

    # Remove references to this task from other tasks' dependencies
    for other in db.query(TaskModel).all():
        deps = list(other.dependencies or [])
        if task_id in deps:
            other.dependencies = [d for d in deps if d != task_id]

    db.delete(task)
    db.commit()
    return {"deleted": task_id}


@app.get("/api/resources", response_model=List[ResourceOut])
def list_resources(db: Session = Depends(get_db)):
    return db.query(ResourceModel).order_by(ResourceModel.id).all()


@app.post("/api/resources", response_model=ResourceOut, status_code=201)
def create_resource(payload: ResourceCreate, db: Session = Depends(get_db)):
    existing_ids = [r[0] for r in db.query(ResourceModel.id).all()]
    res_id = payload.id or _next_id(existing_ids, "R")
    if db.query(ResourceModel).filter(ResourceModel.id == res_id).first():
        raise HTTPException(status_code=409, detail=f"Resource '{res_id}' already exists.")

    res = ResourceModel(
        id=res_id,
        name=payload.name,
        skills=payload.skills,
        shift_start_hour=payload.shift_start_hour,
        shift_end_hour=payload.shift_end_hour,
        daily_capacity_hours=payload.daily_capacity_hours,
    )
    db.add(res)
    db.commit()
    db.refresh(res)
    return res


@app.put("/api/resources/{resource_id}", response_model=ResourceOut)
def update_resource(resource_id: str, payload: ResourceUpdate, db: Session = Depends(get_db)):
    res = db.query(ResourceModel).filter(ResourceModel.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail=f"Resource '{resource_id}' not found.")

    update_data = payload.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(res, k, v)
    if res.shift_end_hour <= res.shift_start_hour:
        raise HTTPException(status_code=422, detail="shift_end_hour must be greater than shift_start_hour.")
    shift_len = res.shift_end_hour - res.shift_start_hour
    if res.daily_capacity_hours > shift_len:
        res.daily_capacity_hours = shift_len

    db.commit()
    db.refresh(res)
    return res


@app.delete("/api/resources/{resource_id}")
def delete_resource(resource_id: str, db: Session = Depends(get_db)):
    res = db.query(ResourceModel).filter(ResourceModel.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail=f"Resource '{resource_id}' not found.")
    db.delete(res)
    db.commit()
    return {"deleted": resource_id}


def _execute_solver(
    algorithm: str,
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    horizon_hours: int,
    time_limit_seconds: float,
    lateness_weight: float,
    makespan_weight: float,
) -> SolveResult:
    if algorithm == "greedy":
        return solve_greedy(
            tasks=tasks,
            resources=resources,
            horizon_hours=horizon_hours,
            lateness_weight=lateness_weight,
            makespan_weight=makespan_weight,
        )
    return solve_cpsat(
        tasks=tasks,
        resources=resources,
        horizon_hours=horizon_hours,
        time_limit_seconds=time_limit_seconds,
        lateness_weight=lateness_weight,
        makespan_weight=makespan_weight,
    )


@app.post("/api/solve", response_model=OptimizationRunOut)
def solve_schedule(payload: SolveRequest, db: Session = Depends(get_db)):
    task_rows = db.query(TaskModel).all()
    res_rows = db.query(ResourceModel).all()
    tasks = _to_task_inputs(task_rows)
    resources = _to_resource_inputs(res_rows)

    res = _execute_solver(
        algorithm=payload.algorithm,
        tasks=tasks,
        resources=resources,
        horizon_hours=payload.horizon_hours,
        time_limit_seconds=payload.time_limit_seconds,
        lateness_weight=payload.lateness_weight,
        makespan_weight=payload.makespan_weight,
    )

    if res.status not in ("OPTIMAL", "FEASIBLE"):
        raise HTTPException(
            status_code=422,
            detail=res.error_message or f"Optimization failed with status {res.status}.",
        )

    # Update pending tasks to scheduled
    for t in task_rows:
        if t.status == "pending":
            t.status = "scheduled"
    db.commit()

    run = _persist_run(db, res, is_whatif=False)
    return _run_model_to_out(run)


@app.post("/api/whatif", response_model=WhatIfComparison)
def run_whatif_simulation(payload: WhatIfRequest, db: Session = Depends(get_db)):
    # Read-only snapshot from DB — never mutates original tasks or resources
    base_tasks = _to_task_inputs(db.query(TaskModel).all())
    base_resources = _to_resource_inputs(db.query(ResourceModel).all())

    baseline_res = _execute_solver(
        algorithm=payload.algorithm,
        tasks=base_tasks,
        resources=base_resources,
        horizon_hours=payload.horizon_hours,
        time_limit_seconds=payload.time_limit_seconds,
        lateness_weight=payload.lateness_weight,
        makespan_weight=payload.makespan_weight,
    )
    if baseline_res.status not in ("OPTIMAL", "FEASIBLE"):
        raise HTTPException(
            status_code=422,
            detail=f"Baseline scenario is infeasible: {baseline_res.error_message}",
        )

    # Build isolated scenario copy
    sim_task_map: Dict[str, TaskInput] = {
        t.id: TaskInput(
            id=t.id,
            name=t.name,
            duration_hours=t.duration_hours,
            deadline_hour=t.deadline_hour,
            priority=t.priority,
            required_skills=list(t.required_skills),
            dependencies=list(t.dependencies),
            status=t.status,
        )
        for t in base_tasks
    }
    for ov in payload.task_overrides:
        if ov.id in sim_task_map:
            t = sim_task_map[ov.id]
            if ov.deadline_hour is not None:
                t.deadline_hour = ov.deadline_hour
            if ov.duration_hours is not None:
                t.duration_hours = ov.duration_hours
            if ov.priority is not None:
                t.priority = ov.priority

    for idx, ht in enumerate(payload.hypothetical_tasks, start=1):
        hid = ht.id or f"WHATIF-{idx}"
        if hid in sim_task_map:
            hid = f"{hid}-SIM{idx}"
        sim_task_map[hid] = TaskInput(
            id=hid,
            name=ht.name,
            duration_hours=ht.duration_hours,
            deadline_hour=ht.deadline_hour,
            priority=ht.priority,
            required_skills=list(ht.required_skills),
            dependencies=list(ht.dependencies),
            status="pending",
        )

    sim_res_map: Dict[str, ResourceInput] = {
        r.id: ResourceInput(
            id=r.id,
            name=r.name,
            skills=list(r.skills),
            shift_start_hour=r.shift_start_hour,
            shift_end_hour=r.shift_end_hour,
            daily_capacity_hours=r.daily_capacity_hours,
        )
        for r in base_resources
    }
    for rov in payload.resource_overrides:
        if rov.id in sim_res_map:
            r = sim_res_map[rov.id]
            if rov.shift_start_hour is not None:
                r.shift_start_hour = rov.shift_start_hour
            if rov.shift_end_hour is not None:
                r.shift_end_hour = rov.shift_end_hour
            if rov.daily_capacity_hours is not None:
                r.daily_capacity_hours = rov.daily_capacity_hours
            if r.shift_end_hour <= r.shift_start_hour:
                raise HTTPException(
                    status_code=422,
                    detail=f"What-if resource '{r.id}' has invalid shift ({r.shift_start_hour}:00-{r.shift_end_hour}:00).",
                )
            shift_len = r.shift_end_hour - r.shift_start_hour
            if r.daily_capacity_hours > shift_len:
                r.daily_capacity_hours = shift_len

    sim_res = _execute_solver(
        algorithm=payload.algorithm,
        tasks=list(sim_task_map.values()),
        resources=list(sim_res_map.values()),
        horizon_hours=payload.horizon_hours,
        time_limit_seconds=payload.time_limit_seconds,
        lateness_weight=payload.lateness_weight,
        makespan_weight=payload.makespan_weight,
    )
    if sim_res.status not in ("OPTIMAL", "FEASIBLE"):
        raise HTTPException(
            status_code=422,
            detail=f"Simulated scenario is infeasible: {sim_res.error_message}",
        )

    baseline_out = _solve_result_to_out(baseline_res, run_id=0, is_whatif=False)
    simulated_out = _solve_result_to_out(sim_res, run_id=0, is_whatif=True)

    delta = {
        "on_time_percentage_delta": round(
            simulated_out.on_time_percentage - baseline_out.on_time_percentage, 2
        ),
        "total_lateness_hours_delta": float(
            simulated_out.total_lateness_hours - baseline_out.total_lateness_hours
        ),
        "makespan_hours_delta": float(
            simulated_out.makespan_hours - baseline_out.makespan_hours
        ),
        "resource_utilization_delta": round(
            simulated_out.resource_utilization - baseline_out.resource_utilization, 2
        ),
    }

    return WhatIfComparison(baseline=baseline_out, simulated=simulated_out, delta=delta)


@app.get("/api/runs", response_model=List[OptimizationRunOut])
def list_runs(limit: int = 20, db: Session = Depends(get_db)):
    rows = (
        db.query(OptimizationRunModel)
        .filter(OptimizationRunModel.is_whatif.is_(False))
        .order_by(OptimizationRunModel.id.desc())
        .limit(limit)
        .all()
    )
    return [_run_model_to_out(r) for r in rows]


@app.get("/api/analytics", response_model=AnalyticsResponse)
def get_analytics(db: Session = Depends(get_db)):
    recent_rows = (
        db.query(OptimizationRunModel)
        .filter(OptimizationRunModel.is_whatif.is_(False))
        .order_by(OptimizationRunModel.id.desc())
        .limit(15)
        .all()
    )
    latest_greedy_row = (
        db.query(OptimizationRunModel)
        .filter(OptimizationRunModel.is_whatif.is_(False), OptimizationRunModel.algorithm == "greedy")
        .order_by(OptimizationRunModel.id.desc())
        .first()
    )
    latest_cpsat_row = (
        db.query(OptimizationRunModel)
        .filter(OptimizationRunModel.is_whatif.is_(False), OptimizationRunModel.algorithm == "cpsat")
        .order_by(OptimizationRunModel.id.desc())
        .first()
    )

    tasks = db.query(TaskModel).all()
    priority_counts: Dict[int, int] = {p: 0 for p in range(1, 6)}
    status_counts: Dict[str, int] = {}
    for t in tasks:
        priority_counts[t.priority] = priority_counts.get(t.priority, 0) + 1
        status_counts[t.status] = status_counts.get(t.status, 0) + 1

    priority_dist = [
        {"priority": f"P{p}", "level": p, "count": count}
        for p, count in sorted(priority_counts.items())
    ]
    status_dist = [
        {"status": st, "count": count} for st, count in sorted(status_counts.items())
    ]
    upcoming = (
        db.query(TaskModel)
        .filter(TaskModel.status != "completed")
        .order_by(TaskModel.deadline_hour.asc())
        .limit(6)
        .all()
    )

    return AnalyticsResponse(
        latest_greedy=_run_model_to_out(latest_greedy_row) if latest_greedy_row else None,
        latest_cpsat=_run_model_to_out(latest_cpsat_row) if latest_cpsat_row else None,
        recent_runs=[_run_model_to_out(r) for r in recent_rows],
        priority_distribution=priority_dist,
        status_distribution=status_dist,
        upcoming_deadlines=upcoming,
    )


@app.get("/api/export/analytics.csv")
def export_analytics_csv(db: Session = Depends(get_db)):
    rows = (
        db.query(OptimizationRunModel)
        .filter(OptimizationRunModel.is_whatif.is_(False))
        .order_by(OptimizationRunModel.id.desc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "run_id",
            "algorithm",
            "status",
            "horizon_hours",
            "makespan_hours",
            "total_lateness_hours",
            "weighted_lateness",
            "on_time_count",
            "overdue_count",
            "on_time_percentage",
            "resource_utilization",
            "solve_time_ms",
            "created_at",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.id,
                r.algorithm,
                r.status,
                r.horizon_hours,
                r.makespan_hours,
                r.total_lateness_hours,
                r.weighted_lateness,
                r.on_time_count,
                r.overdue_count,
                r.on_time_percentage,
                r.resource_utilization,
                r.solve_time_ms,
                r.created_at.isoformat() if r.created_at else "",
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=taskflow_analytics.csv"},
    )


@app.post("/api/import/tasks")
async def import_tasks_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    raw = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(raw))
    imported = 0
    for row in reader:
        tid = (row.get("id") or "").strip()
        if not tid:
            continue
        skills = [s.strip() for s in (row.get("required_skills") or "").replace(";", ",").split(",") if s.strip()]
        deps = [d.strip() for d in (row.get("dependencies") or "").replace(";", ",").split(",") if d.strip()]
        existing = db.query(TaskModel).filter(TaskModel.id == tid).first()
        if existing:
            existing.name = (row.get("name") or existing.name).strip()
            existing.duration_hours = int(row.get("duration_hours") or existing.duration_hours)
            existing.deadline_hour = int(row.get("deadline_hour") or existing.deadline_hour)
            existing.priority = int(row.get("priority") or existing.priority)
            existing.required_skills = skills
            existing.dependencies = deps
            existing.status = (row.get("status") or existing.status).strip()
        else:
            db.add(
                TaskModel(
                    id=tid,
                    name=(row.get("name") or tid).strip(),
                    duration_hours=int(row["duration_hours"]),
                    deadline_hour=int(row["deadline_hour"]),
                    priority=int(row.get("priority") or 3),
                    required_skills=skills,
                    dependencies=deps,
                    status=(row.get("status") or "pending").strip(),
                )
            )
        imported += 1
    db.commit()
    return {"imported": imported}


@app.post("/api/import/resources")
async def import_resources_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    raw = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(raw))
    imported = 0
    for row in reader:
        rid = (row.get("id") or "").strip()
        if not rid:
            continue
        skills = [s.strip() for s in (row.get("skills") or "").replace(";", ",").split(",") if s.strip()]
        shift_start = int(row.get("shift_start_hour") or 9)
        shift_end = int(row.get("shift_end_hour") or 17)
        cap = min(int(row.get("daily_capacity_hours") or 8), shift_end - shift_start)
        existing = db.query(ResourceModel).filter(ResourceModel.id == rid).first()
        if existing:
            existing.name = (row.get("name") or existing.name).strip()
            existing.skills = skills
            existing.shift_start_hour = shift_start
            existing.shift_end_hour = shift_end
            existing.daily_capacity_hours = cap
        else:
            db.add(
                ResourceModel(
                    id=rid,
                    name=(row.get("name") or rid).strip(),
                    skills=skills,
                    shift_start_hour=shift_start,
                    shift_end_hour=shift_end,
                    daily_capacity_hours=cap,
                )
            )
        imported += 1
    db.commit()
    return {"imported": imported}
