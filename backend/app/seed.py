import csv
from pathlib import Path
from sqlalchemy.orm import Session

from .config import DATA_DIR
from .models import ResourceModel, TaskModel


DEFAULT_RESOURCES = [
    {
        "id": "R1",
        "name": "Backend & QA Lead",
        "skills": ["backend", "qa"],
        "shift_start_hour": 9,
        "shift_end_hour": 17,
        "daily_capacity_hours": 8,
    },
    {
        "id": "R2",
        "name": "Frontend Specialist",
        "skills": ["frontend"],
        "shift_start_hour": 10,
        "shift_end_hour": 18,
        "daily_capacity_hours": 8,
    },
    {
        "id": "R3",
        "name": "Platform & DevOps Engineer",
        "skills": ["devops", "backend", "qa"],
        "shift_start_hour": 8,
        "shift_end_hour": 16,
        "daily_capacity_hours": 8,
    },
    {
        "id": "R4",
        "name": "Fullstack & QA Engineer",
        "skills": ["frontend", "qa", "backend"],
        "shift_start_hour": 9,
        "shift_end_hour": 17,
        "daily_capacity_hours": 7,
    },
]

DEFAULT_TASKS = [
    {
        "id": "T1",
        "name": "Core Auth & API Gateway",
        "duration_hours": 4,
        "deadline_hour": 24,
        "priority": 3,
        "required_skills": ["backend"],
        "dependencies": [],
        "status": "scheduled",
    },
    {
        "id": "T2",
        "name": "Dashboard UI Shell",
        "duration_hours": 6,
        "deadline_hour": 32,
        "priority": 2,
        "required_skills": ["frontend"],
        "dependencies": ["T1"],
        "status": "scheduled",
    },
    {
        "id": "T3",
        "name": "Auth Integration QA",
        "duration_hours": 2,
        "deadline_hour": 20,
        "priority": 5,
        "required_skills": ["qa"],
        "dependencies": ["T1"],
        "status": "scheduled",
    },
    {
        "id": "T4",
        "name": "Database Migration Engine",
        "duration_hours": 8,
        "deadline_hour": 40,
        "priority": 1,
        "required_skills": ["backend"],
        "dependencies": [],
        "status": "pending",
    },
    {
        "id": "T5",
        "name": "Telemetry Collector Service",
        "duration_hours": 4,
        "deadline_hour": 36,
        "priority": 4,
        "required_skills": ["backend"],
        "dependencies": ["T1"],
        "status": "pending",
    },
    {
        "id": "T6",
        "name": "Gantt Timeline Component",
        "duration_hours": 6,
        "deadline_hour": 48,
        "priority": 3,
        "required_skills": ["frontend"],
        "dependencies": ["T2"],
        "status": "pending",
    },
    {
        "id": "T7",
        "name": "E2E Regression Suite",
        "duration_hours": 3,
        "deadline_hour": 52,
        "priority": 4,
        "required_skills": ["qa"],
        "dependencies": ["T2", "T3"],
        "status": "pending",
    },
    {
        "id": "T8",
        "name": "CI/CD Pipeline Hardening",
        "duration_hours": 4,
        "deadline_hour": 30,
        "priority": 5,
        "required_skills": ["devops"],
        "dependencies": [],
        "status": "pending",
    },
]


def _parse_semi_list(raw: str) -> list[str]:
    if not raw:
        return []
    return [x.strip() for x in raw.replace(";", ",").split(",") if x.strip()]


def seed_database(db: Session) -> None:
    if db.query(ResourceModel).count() == 0:
        resources_csv = DATA_DIR / "resources.csv"
        if resources_csv.exists():
            with resources_csv.open("r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    db.add(
                        ResourceModel(
                            id=row["id"].strip(),
                            name=row["name"].strip(),
                            skills=_parse_semi_list(row.get("skills", "")),
                            shift_start_hour=int(row["shift_start_hour"]),
                            shift_end_hour=int(row["shift_end_hour"]),
                            daily_capacity_hours=int(row["daily_capacity_hours"]),
                        )
                    )
        else:
            for r in DEFAULT_RESOURCES:
                db.add(ResourceModel(**r))

    if db.query(TaskModel).count() == 0:
        tasks_csv = DATA_DIR / "tasks.csv"
        if tasks_csv.exists():
            with tasks_csv.open("r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    db.add(
                        TaskModel(
                            id=row["id"].strip(),
                            name=row["name"].strip(),
                            duration_hours=int(row["duration_hours"]),
                            deadline_hour=int(row["deadline_hour"]),
                            priority=int(row["priority"]),
                            required_skills=_parse_semi_list(row.get("required_skills", "")),
                            dependencies=_parse_semi_list(row.get("dependencies", "")),
                            status=row.get("status", "pending").strip() or "pending",
                        )
                    )
        else:
            for t in DEFAULT_TASKS:
                db.add(TaskModel(**t))

    db.commit()
