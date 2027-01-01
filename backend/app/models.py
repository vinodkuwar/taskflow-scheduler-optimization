from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, Integer, JSON, String

from .database import Base


class TaskModel(Base):
    __tablename__ = "tasks"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    duration_hours = Column(Integer, nullable=False)
    deadline_hour = Column(Integer, nullable=False)
    priority = Column(Integer, nullable=False, default=3)
    required_skills = Column(JSON, nullable=False, default=list)
    dependencies = Column(JSON, nullable=False, default=list)
    status = Column(String, nullable=False, default="pending")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ResourceModel(Base):
    __tablename__ = "resources"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    skills = Column(JSON, nullable=False, default=list)
    shift_start_hour = Column(Integer, nullable=False, default=9)
    shift_end_hour = Column(Integer, nullable=False, default=17)
    daily_capacity_hours = Column(Integer, nullable=False, default=8)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class OptimizationRunModel(Base):
    __tablename__ = "optimization_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    algorithm = Column(String, nullable=False)
    status = Column(String, nullable=False)
    is_whatif = Column(Boolean, nullable=False, default=False)
    horizon_hours = Column(Integer, nullable=False, default=72)
    lateness_weight = Column(Float, nullable=False, default=10.0)
    makespan_weight = Column(Float, nullable=False, default=1.0)
    makespan_hours = Column(Integer, nullable=False, default=0)
    total_lateness_hours = Column(Integer, nullable=False, default=0)
    weighted_lateness = Column(Float, nullable=False, default=0.0)
    on_time_count = Column(Integer, nullable=False, default=0)
    overdue_count = Column(Integer, nullable=False, default=0)
    on_time_percentage = Column(Float, nullable=False, default=0.0)
    resource_utilization = Column(Float, nullable=False, default=0.0)
    solve_time_ms = Column(Float, nullable=False, default=0.0)
    assignments_json = Column(JSON, nullable=False, default=list)
    kpis_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
