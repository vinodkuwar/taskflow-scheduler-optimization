from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


TaskStatus = Literal["pending", "scheduled", "in_progress", "completed"]
AlgorithmType = Literal["greedy", "cpsat"]


class TaskBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    duration_hours: int = Field(..., ge=1, le=24)
    deadline_hour: int = Field(..., ge=1, le=720)
    priority: int = Field(default=3, ge=1, le=5)
    required_skills: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    status: TaskStatus = "pending"

    @field_validator("required_skills", "dependencies", mode="before")
    @classmethod
    def normalize_list(cls, v: Any) -> List[str]:
        if v is None:
            return []
        if isinstance(v, str):
            return [item.strip() for item in v.replace(";", ",").split(",") if item.strip()]
        return [str(item).strip() for item in v if str(item).strip()]


class TaskCreate(TaskBase):
    id: Optional[str] = Field(default=None, min_length=1, max_length=32)


class TaskUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    duration_hours: Optional[int] = Field(default=None, ge=1, le=24)
    deadline_hour: Optional[int] = Field(default=None, ge=1, le=720)
    priority: Optional[int] = Field(default=None, ge=1, le=5)
    required_skills: Optional[List[str]] = None
    dependencies: Optional[List[str]] = None
    status: Optional[TaskStatus] = None


class TaskOut(TaskBase):
    id: str
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class ResourceBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    skills: List[str] = Field(default_factory=list)
    shift_start_hour: int = Field(default=9, ge=0, le=23)
    shift_end_hour: int = Field(default=17, ge=1, le=24)
    daily_capacity_hours: int = Field(default=8, ge=1, le=24)

    @field_validator("skills", mode="before")
    @classmethod
    def normalize_skills(cls, v: Any) -> List[str]:
        if v is None:
            return []
        if isinstance(v, str):
            return [item.strip() for item in v.replace(";", ",").split(",") if item.strip()]
        return [str(item).strip() for item in v if str(item).strip()]

    @model_validator(mode="after")
    def validate_shift(self):
        if self.shift_end_hour <= self.shift_start_hour:
            raise ValueError("shift_end_hour must be greater than shift_start_hour")
        shift_len = self.shift_end_hour - self.shift_start_hour
        if self.daily_capacity_hours > shift_len:
            self.daily_capacity_hours = shift_len
        return self


class ResourceCreate(ResourceBase):
    id: Optional[str] = Field(default=None, min_length=1, max_length=32)


class ResourceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    skills: Optional[List[str]] = None
    shift_start_hour: Optional[int] = Field(default=None, ge=0, le=23)
    shift_end_hour: Optional[int] = Field(default=None, ge=1, le=24)
    daily_capacity_hours: Optional[int] = Field(default=None, ge=1, le=24)


class ResourceOut(ResourceBase):
    id: str
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SolveRequest(BaseModel):
    algorithm: AlgorithmType = "cpsat"
    horizon_hours: int = Field(default=72, ge=24, le=336)
    time_limit_seconds: float = Field(default=10.0, ge=0.5, le=120.0)
    lateness_weight: float = Field(default=10.0, ge=0.0, le=1000.0)
    makespan_weight: float = Field(default=1.0, ge=0.0, le=1000.0)


class TaskAssignment(BaseModel):
    task_id: str
    task_name: str
    resource_id: str
    resource_name: str
    start_hour: int
    end_hour: int
    duration_hours: int
    deadline_hour: int
    lateness_hours: int
    priority: int
    status: str
    required_skills: List[str]
    dependencies: List[str]


class ResourceUtilizationItem(BaseModel):
    resource_id: str
    resource_name: str
    assigned_hours: int
    available_hours: int
    utilization_pct: float
    task_count: int
    skills: List[str]
    shift_start_hour: int
    shift_end_hour: int
    daily_capacity_hours: int


class OptimizationKPIs(BaseModel):
    total_tasks: int
    scheduled_tasks: int
    on_time_count: int
    overdue_count: int
    on_time_percentage: float
    total_lateness_hours: int
    weighted_lateness: float
    makespan_hours: int
    resource_utilization: float
    resource_breakdown: List[ResourceUtilizationItem] = Field(default_factory=list)


class OptimizationRunOut(BaseModel):
    id: int
    algorithm: str
    status: str
    is_whatif: bool
    horizon_hours: int
    lateness_weight: float
    makespan_weight: float
    makespan_hours: int
    total_lateness_hours: int
    weighted_lateness: float
    on_time_count: int
    overdue_count: int
    on_time_percentage: float
    resource_utilization: float
    solve_time_ms: float
    assignments: List[TaskAssignment] = Field(default_factory=list)
    kpis: OptimizationKPIs
    created_at: Optional[datetime] = None


class WhatIfTaskOverride(BaseModel):
    id: str
    deadline_hour: Optional[int] = Field(default=None, ge=1, le=720)
    duration_hours: Optional[int] = Field(default=None, ge=1, le=24)
    priority: Optional[int] = Field(default=None, ge=1, le=5)


class WhatIfResourceOverride(BaseModel):
    id: str
    shift_start_hour: Optional[int] = Field(default=None, ge=0, le=23)
    shift_end_hour: Optional[int] = Field(default=None, ge=1, le=24)
    daily_capacity_hours: Optional[int] = Field(default=None, ge=1, le=24)


class WhatIfRequest(BaseModel):
    algorithm: AlgorithmType = "cpsat"
    horizon_hours: int = Field(default=72, ge=24, le=336)
    time_limit_seconds: float = Field(default=10.0, ge=0.5, le=120.0)
    lateness_weight: float = Field(default=10.0, ge=0.0, le=1000.0)
    makespan_weight: float = Field(default=1.0, ge=0.0, le=1000.0)
    hypothetical_tasks: List[TaskCreate] = Field(default_factory=list)
    task_overrides: List[WhatIfTaskOverride] = Field(default_factory=list)
    resource_overrides: List[WhatIfResourceOverride] = Field(default_factory=list)


class WhatIfComparison(BaseModel):
    baseline: OptimizationRunOut
    simulated: OptimizationRunOut
    delta: Dict[str, float]


class AnalyticsResponse(BaseModel):
    latest_greedy: Optional[OptimizationRunOut] = None
    latest_cpsat: Optional[OptimizationRunOut] = None
    recent_runs: List[OptimizationRunOut] = Field(default_factory=list)
    priority_distribution: List[Dict[str, Any]] = Field(default_factory=list)
    status_distribution: List[Dict[str, Any]] = Field(default_factory=list)
    upcoming_deadlines: List[TaskOut] = Field(default_factory=list)
