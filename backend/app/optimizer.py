from __future__ import annotations

import heapq
import math
import time
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from ortools.sat.python import cp_model

from .schemas import (
    OptimizationKPIs,
    ResourceUtilizationItem,
    TaskAssignment,
)


@dataclass
class TaskInput:
    id: str
    name: str
    duration_hours: int
    deadline_hour: int
    priority: int
    required_skills: List[str]
    dependencies: List[str]
    status: str = "pending"


@dataclass
class ResourceInput:
    id: str
    name: str
    skills: List[str]
    shift_start_hour: int
    shift_end_hour: int
    daily_capacity_hours: int


@dataclass
class SolveResult:
    algorithm: str
    status: str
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
    assignments: List[TaskAssignment]
    kpis: OptimizationKPIs
    error_message: Optional[str] = None


def _compatible_resources(task: TaskInput, resources: List[ResourceInput]) -> List[ResourceInput]:
    req = {s.lower() for s in task.required_skills}
    compatible = []
    for r in resources:
        r_skills = {s.lower() for s in r.skills}
        shift_len = r.shift_end_hour - r.shift_start_hour
        if req.issubset(r_skills) and task.duration_hours <= shift_len and task.duration_hours <= r.daily_capacity_hours:
            compatible.append(r)
    return compatible


def _validate_inputs(
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    horizon_hours: int,
) -> Optional[str]:
    if not tasks:
        return "No tasks available to schedule."
    if not resources:
        return "No resources available for scheduling."

    task_map = {t.id: t for t in tasks}
    for t in tasks:
        for dep in t.dependencies:
            if dep not in task_map:
                return f"Task '{t.id}' depends on unknown task '{dep}'."
            if dep == t.id:
                return f"Task '{t.id}' cannot depend on itself."
        if t.duration_hours > horizon_hours:
            return f"Task '{t.id}' duration ({t.duration_hours}h) exceeds horizon ({horizon_hours}h)."
        if not _compatible_resources(t, resources):
            return (
                f"Task '{t.id}' ({t.name}) has no compatible resource with required skills "
                f"{t.required_skills} and sufficient shift/daily capacity for {t.duration_hours}h."
            )

    # Cycle detection via Kahn's algorithm
    in_degree = {t.id: len(t.dependencies) for t in tasks}
    children: Dict[str, List[str]] = defaultdict(list)
    for t in tasks:
        for dep in t.dependencies:
            children[dep].append(t.id)

    queue = [tid for tid, deg in in_degree.items() if deg == 0]
    visited = 0
    while queue:
        curr = queue.pop()
        visited += 1
        for nxt in children[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    if visited != len(tasks):
        return "Cyclic dependency detected among tasks. Please remove circular dependencies."

    return None


def _compute_kpis(
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    assignments: List[TaskAssignment],
    horizon_hours: int,
) -> OptimizationKPIs:
    num_days = max(1, math.ceil(horizon_hours / 24))
    makespan = max((a.end_hour for a in assignments), default=0)
    total_lateness = sum(a.lateness_hours for a in assignments)
    weighted_lateness = float(sum(a.priority * a.lateness_hours for a in assignments))
    on_time_count = sum(1 for a in assignments if a.lateness_hours == 0)
    overdue_count = len(assignments) - on_time_count
    on_time_pct = round((on_time_count / len(assignments)) * 100.0, 2) if assignments else 0.0

    by_res: Dict[str, List[TaskAssignment]] = defaultdict(list)
    for a in assignments:
        by_res[a.resource_id].append(a)

    breakdown: List[ResourceUtilizationItem] = []
    total_assigned_hours = 0
    total_available_hours = 0

    for r in resources:
        res_tasks = by_res.get(r.id, [])
        assigned_h = sum(a.duration_hours for a in res_tasks)
        effective_daily = min(r.daily_capacity_hours, r.shift_end_hour - r.shift_start_hour)
        avail_h = effective_daily * num_days
        util_pct = round((assigned_h / avail_h) * 100.0, 2) if avail_h > 0 else 0.0
        total_assigned_hours += assigned_h
        total_available_hours += avail_h
        breakdown.append(
            ResourceUtilizationItem(
                resource_id=r.id,
                resource_name=r.name,
                assigned_hours=assigned_h,
                available_hours=avail_h,
                utilization_pct=util_pct,
                task_count=len(res_tasks),
                skills=r.skills,
                shift_start_hour=r.shift_start_hour,
                shift_end_hour=r.shift_end_hour,
                daily_capacity_hours=r.daily_capacity_hours,
            )
        )

    overall_util = (
        round((total_assigned_hours / total_available_hours) * 100.0, 2)
        if total_available_hours > 0
        else 0.0
    )

    return OptimizationKPIs(
        total_tasks=len(tasks),
        scheduled_tasks=len(assignments),
        on_time_count=on_time_count,
        overdue_count=overdue_count,
        on_time_percentage=on_time_pct,
        total_lateness_hours=total_lateness,
        weighted_lateness=weighted_lateness,
        makespan_hours=makespan,
        resource_utilization=overall_util,
        resource_breakdown=breakdown,
    )


def _infeasible_result(
    algorithm: str,
    status: str,
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    horizon_hours: int,
    lateness_weight: float,
    makespan_weight: float,
    solve_time_ms: float,
    error_message: str,
) -> SolveResult:
    empty_kpis = _compute_kpis(tasks, resources, [], horizon_hours)
    return SolveResult(
        algorithm=algorithm,
        status=status,
        horizon_hours=horizon_hours,
        lateness_weight=lateness_weight,
        makespan_weight=makespan_weight,
        makespan_hours=0,
        total_lateness_hours=0,
        weighted_lateness=0.0,
        on_time_count=0,
        overdue_count=0,
        on_time_percentage=0.0,
        resource_utilization=0.0,
        solve_time_ms=round(solve_time_ms, 2),
        assignments=[],
        kpis=empty_kpis,
        error_message=error_message,
    )


def solve_greedy(
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    horizon_hours: int = 72,
    lateness_weight: float = 10.0,
    makespan_weight: float = 1.0,
) -> SolveResult:
    t0 = time.perf_counter()
    validation_error = _validate_inputs(tasks, resources, horizon_hours)
    if validation_error:
        return _infeasible_result(
            "greedy",
            "INFEASIBLE",
            tasks,
            resources,
            horizon_hours,
            lateness_weight,
            makespan_weight,
            (time.perf_counter() - t0) * 1000.0,
            validation_error,
        )

    task_map = {t.id: t for t in tasks}
    in_degree = {t.id: len(t.dependencies) for t in tasks}
    children: Dict[str, List[str]] = defaultdict(list)
    for t in tasks:
        for dep in t.dependencies:
            children[dep].append(t.id)

    # Priority queue: (-priority, deadline_hour, -duration_hours, task_id)
    ready_heap: List[Tuple[int, int, int, str]] = []
    for t in tasks:
        if in_degree[t.id] == 0:
            heapq.heappush(ready_heap, (-t.priority, t.deadline_hour, -t.duration_hours, t.id))

    num_days = max(1, math.ceil(horizon_hours / 24))
    # Track intervals [(start, end)] per resource per day, and used capacity
    res_day_intervals: Dict[str, Dict[int, List[Tuple[int, int]]]] = {
        r.id: defaultdict(list) for r in resources
    }
    res_day_used: Dict[str, Dict[int, int]] = {r.id: defaultdict(int) for r in resources}
    task_end_times: Dict[str, int] = {}
    assignments: List[TaskAssignment] = []

    while ready_heap:
        _, _, _, tid = heapq.heappop(ready_heap)
        task = task_map[tid]
        earliest_dep_end = max((task_end_times[dep] for dep in task.dependencies), default=0)
        compatible = _compatible_resources(task, resources)

        best_choice: Optional[Tuple[int, int, int, int, ResourceInput, int]] = None
        # Tuple: (end_hour, lateness, res_total_used, start_hour, resource, day_idx)

        for r in compatible:
            start_day = earliest_dep_end // 24
            for d in range(start_day, num_days):
                if res_day_used[r.id][d] + task.duration_hours > r.daily_capacity_hours:
                    continue

                win_start = d * 24 + r.shift_start_hour
                win_end = min(d * 24 + r.shift_end_hour, horizon_hours)
                if win_end - win_start < task.duration_hours:
                    continue

                cand_start = max(earliest_dep_end, win_start)
                intervals = sorted(res_day_intervals[r.id][d])
                for iv_start, iv_end in intervals:
                    if cand_start + task.duration_hours <= iv_start:
                        break
                    if cand_start < iv_end:
                        cand_start = iv_end

                cand_end = cand_start + task.duration_hours
                if cand_end <= win_end:
                    lateness = max(0, cand_end - task.deadline_hour)
                    total_used_r = sum(res_day_used[r.id].values())
                    candidate_key = (cand_end, lateness, len(r.skills), total_used_r, cand_start)
                    if best_choice is None or candidate_key < best_choice[:5]:
                        best_choice = (*candidate_key, r, d)
                    break  # earliest feasible day for this resource found

        if best_choice is None:
            return _infeasible_result(
                "greedy",
                "INFEASIBLE",
                tasks,
                resources,
                horizon_hours,
                lateness_weight,
                makespan_weight,
                (time.perf_counter() - t0) * 1000.0,
                f"Greedy scheduler could not place task '{task.id}' ({task.name}) within {horizon_hours}h horizon.",
            )

        cand_end, lateness, _, _, cand_start, chosen_res, chosen_day = best_choice
        res_day_intervals[chosen_res.id][chosen_day].append((cand_start, cand_end))
        res_day_used[chosen_res.id][chosen_day] += task.duration_hours
        task_end_times[task.id] = cand_end

        assignments.append(
            TaskAssignment(
                task_id=task.id,
                task_name=task.name,
                resource_id=chosen_res.id,
                resource_name=chosen_res.name,
                start_hour=cand_start,
                end_hour=cand_end,
                duration_hours=task.duration_hours,
                deadline_hour=task.deadline_hour,
                lateness_hours=lateness,
                priority=task.priority,
                status="scheduled",
                required_skills=task.required_skills,
                dependencies=task.dependencies,
            )
        )

        for nxt in children[task.id]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                nt = task_map[nxt]
                heapq.heappush(ready_heap, (-nt.priority, nt.deadline_hour, -nt.duration_hours, nt.id))

    assignments.sort(key=lambda a: (a.start_hour, a.task_id))
    kpis = _compute_kpis(tasks, resources, assignments, horizon_hours)
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return SolveResult(
        algorithm="greedy",
        status="FEASIBLE",
        horizon_hours=horizon_hours,
        lateness_weight=lateness_weight,
        makespan_weight=makespan_weight,
        makespan_hours=kpis.makespan_hours,
        total_lateness_hours=kpis.total_lateness_hours,
        weighted_lateness=kpis.weighted_lateness,
        on_time_count=kpis.on_time_count,
        overdue_count=kpis.overdue_count,
        on_time_percentage=kpis.on_time_percentage,
        resource_utilization=kpis.resource_utilization,
        solve_time_ms=elapsed_ms,
        assignments=assignments,
        kpis=kpis,
    )


def solve_cpsat(
    tasks: List[TaskInput],
    resources: List[ResourceInput],
    horizon_hours: int = 72,
    time_limit_seconds: float = 10.0,
    lateness_weight: float = 10.0,
    makespan_weight: float = 1.0,
) -> SolveResult:
    t0 = time.perf_counter()
    validation_error = _validate_inputs(tasks, resources, horizon_hours)
    if validation_error:
        return _infeasible_result(
            "cpsat",
            "INFEASIBLE",
            tasks,
            resources,
            horizon_hours,
            lateness_weight,
            makespan_weight,
            (time.perf_counter() - t0) * 1000.0,
            validation_error,
        )

    model = cp_model.CpModel()
    num_days = max(1, math.ceil(horizon_hours / 24))
    res_map = {r.id: r for r in resources}

    task_start: Dict[str, cp_model.IntVar] = {}
    task_end: Dict[str, cp_model.IntVar] = {}
    is_assigned: Dict[Tuple[str, str], cp_model.IntVar] = {}
    on_day: Dict[Tuple[str, str, int], cp_model.IntVar] = {}
    res_intervals: Dict[str, List[cp_model.IntervalVar]] = defaultdict(list)
    res_tasks: Dict[str, List[TaskInput]] = defaultdict(list)

    for task in tasks:
        t_start = model.NewIntVar(0, horizon_hours - task.duration_hours, f"start_{task.id}")
        t_end = model.NewIntVar(task.duration_hours, horizon_hours, f"end_{task.id}")
        model.Add(t_end == t_start + task.duration_hours)
        task_start[task.id] = t_start
        task_end[task.id] = t_end

        compat = _compatible_resources(task, resources)
        assigned_vars = []

        for r in compat:
            pres = model.NewBoolVar(f"assign_{task.id}_{r.id}")
            is_assigned[(task.id, r.id)] = pres
            assigned_vars.append(pres)
            res_tasks[r.id].append(task)

            r_start = model.NewIntVar(0, horizon_hours - task.duration_hours, f"s_{task.id}_{r.id}")
            r_end = model.NewIntVar(task.duration_hours, horizon_hours, f"e_{task.id}_{r.id}")
            iv = model.NewOptionalIntervalVar(
                r_start, task.duration_hours, r_end, pres, f"iv_{task.id}_{r.id}"
            )
            res_intervals[r.id].append(iv)

            model.Add(t_start == r_start).OnlyEnforceIf(pres)
            model.Add(t_end == r_end).OnlyEnforceIf(pres)

            day_vars = []
            for d in range(num_days):
                win_start = d * 24 + r.shift_start_hour
                win_end = min(d * 24 + r.shift_end_hour, horizon_hours)
                d_var = model.NewBoolVar(f"day_{task.id}_{r.id}_{d}")
                on_day[(task.id, r.id, d)] = d_var
                day_vars.append(d_var)

                if win_end - win_start < task.duration_hours:
                    model.Add(d_var == 0)
                else:
                    model.Add(r_start >= win_start).OnlyEnforceIf(d_var)
                    model.Add(r_end <= win_end).OnlyEnforceIf(d_var)

            model.Add(sum(day_vars) == pres)

        model.AddExactlyOne(assigned_vars)

    # No overlapping tasks per resource
    for r_id, intervals in res_intervals.items():
        if len(intervals) > 1:
            model.AddNoOverlap(intervals)

    # Daily working capacity per resource per day
    for r_id, r_task_list in res_tasks.items():
        r = res_map[r_id]
        for d in range(num_days):
            model.Add(
                sum(t.duration_hours * on_day[(t.id, r_id, d)] for t in r_task_list)
                <= r.daily_capacity_hours
            )

    # Precedence constraints
    for task in tasks:
        for dep_id in task.dependencies:
            model.Add(task_start[task.id] >= task_end[dep_id])

    # Weighted lateness + Makespan hybrid objective
    lateness_vars: Dict[str, cp_model.IntVar] = {}
    for task in tasks:
        l_var = model.NewIntVar(0, horizon_hours, f"late_{task.id}")
        model.AddMaxEquality(l_var, [0, task_end[task.id] - task.deadline_hour])
        lateness_vars[task.id] = l_var

    makespan_var = model.NewIntVar(0, horizon_hours, "makespan")
    model.AddMaxEquality(makespan_var, [task_end[t.id] for t in tasks])

    lateness_scale = max(0, int(round(lateness_weight * 100)))
    makespan_scale = max(0, int(round(makespan_weight * 100)))

    weighted_lateness_expr = sum(t.priority * lateness_vars[t.id] for t in tasks)
    model.Minimize(lateness_scale * weighted_lateness_expr + makespan_scale * makespan_var)

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(time_limit_seconds)
    solver.parameters.num_search_workers = 4

    status = solver.Solve(model)
    status_name = solver.StatusName(status)
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return _infeasible_result(
            "cpsat",
            status_name,
            tasks,
            resources,
            horizon_hours,
            lateness_weight,
            makespan_weight,
            elapsed_ms,
            f"CP-SAT solver returned status '{status_name}'. No feasible schedule exists within {horizon_hours}h horizon and current shift/capacity constraints.",
        )

    assignments: List[TaskAssignment] = []
    for task in tasks:
        chosen_res: Optional[ResourceInput] = None
        for r in _compatible_resources(task, resources):
            if solver.Value(is_assigned[(task.id, r.id)]) == 1:
                chosen_res = r
                break
        if chosen_res is None:
            continue
        s_val = solver.Value(task_start[task.id])
        e_val = solver.Value(task_end[task.id])
        l_val = solver.Value(lateness_vars[task.id])
        assignments.append(
            TaskAssignment(
                task_id=task.id,
                task_name=task.name,
                resource_id=chosen_res.id,
                resource_name=chosen_res.name,
                start_hour=s_val,
                end_hour=e_val,
                duration_hours=task.duration_hours,
                deadline_hour=task.deadline_hour,
                lateness_hours=l_val,
                priority=task.priority,
                status="scheduled",
                required_skills=task.required_skills,
                dependencies=task.dependencies,
            )
        )

    assignments.sort(key=lambda a: (a.start_hour, a.task_id))
    kpis = _compute_kpis(tasks, resources, assignments, horizon_hours)

    return SolveResult(
        algorithm="cpsat",
        status=status_name,
        horizon_hours=horizon_hours,
        lateness_weight=lateness_weight,
        makespan_weight=makespan_weight,
        makespan_hours=kpis.makespan_hours,
        total_lateness_hours=kpis.total_lateness_hours,
        weighted_lateness=kpis.weighted_lateness,
        on_time_count=kpis.on_time_count,
        overdue_count=kpis.overdue_count,
        on_time_percentage=kpis.on_time_percentage,
        resource_utilization=kpis.resource_utilization,
        solve_time_ms=elapsed_ms,
        assignments=assignments,
        kpis=kpis,
    )
