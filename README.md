# TaskFlow — Intelligent Task Scheduling & Optimization Platform

## Project Overview

**TaskFlow** is an intelligent task scheduling and resource optimization platform that automatically assigns tasks to qualified resources and available time slots while respecting task deadlines, dependency chains, required skills, working shift windows, and daily capacity limits.

Manual scheduling in engineering and operations teams breaks down quickly as soon as tasks have precedence dependencies, heterogeneous skill requirements, and tight deadlines. Small changes—such as a new urgent task or a reduced shift—often cause cascading delays that are difficult to spot in spreadsheets. TaskFlow solves this by combining a fast **Greedy priority heuristic** with an exact **Google OR-Tools CP-SAT** constraint-programming solver, paired with an interactive Gantt planner, real-time KPIs, and an isolated What-If simulator.

---

## Key Features

- **Greedy Scheduling Algorithm**: Topological priority-queue scheduling (`(-priority, deadline_hour, -duration_hours)`) with least-flexible-resource tiebreaking.
- **Google OR-Tools CP-SAT Optimization**: Exact constraint-programming solver using optional interval variables, resource exclusivity, non-overlap, precedence, shift windows, and daily capacity constraints.
- **Dependency-Aware Task Scheduling**: Enforces directed acyclic precedence (`start[task] >= end[dependency]`) and detects cyclic dependencies before solving.
- **Skill-Based Resource Allocation**: Matches each task's `required_skills` against resource skill sets.
- **Working-Hour & Daily-Capacity Constraints**: Schedules tasks strictly inside each resource's daily shift (`[shift_start_hour, shift_end_hour]`) without exceeding `daily_capacity_hours`.
- **Hybrid Optimization Objectives**: Configurable weights for **weighted lateness** (`priority * lateness_hours`) and **makespan** minimization.
- **Interactive Gantt Chart**: Resource-grouped timeline with priority/status color coding, overdue highlighting, deadline markers, dependency indicators, hover/click inspection, zoom controls, and horizontal scrolling.
- **Real-Time Dashboard KPIs**: Live metrics for total tasks, scheduled tasks, on-time completion %, overdue tasks, resource utilization %, and total lateness hours.
- **What-If Scenario Simulation**: Isolated in-memory simulation for hypothetical tasks, deadline overrides, and resource shift/capacity changes with before/after delta comparisons—never mutating saved production data.
- **Task & Resource Management**: Full CRUD modals and tables for tasks and resources.
- **SQLite Database Persistence**: Persists tasks, resources, and optimization run history via SQLAlchemy.
- **CSV Import / Export**: Upload `tasks.csv` and `resources.csv`, and export optimization run analytics to CSV.
- **Scheduling Analytics**: Side-by-side Greedy vs CP-SAT benchmarking, resource workload charts, and historical run quality metrics.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python, FastAPI, Uvicorn, Google OR-Tools (`ortools`), SQLAlchemy, Pydantic, SQLite |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Lucide React |
| **Testing** | Pytest, FastAPI `TestClient` (`httpx`) |

---

## System Architecture

TaskFlow follows a decoupled client-server architecture:

1. **React + Vite Frontend (`frontend/`)**: Provides the enterprise dashboard UI (Overview, Schedule Planner, Tasks, Resources, What-If Simulator, Analytics, Settings) and communicates with the backend via a REST API client (`src/services/api.js`).
2. **FastAPI Backend (`backend/app/main.py`)**: Exposes RESTful endpoints for CRUD operations, CSV import/export, solver execution, what-if simulation, and analytics aggregation, validated with Pydantic schemas (`backend/app/schemas.py`).
3. **Optimization Engine (`backend/app/optimizer.py`)**: Runs independent `solve_greedy` and `solve_cpsat` engines, validates input feasibility (missing skills, cycles, horizon bounds), checks solver status (`OPTIMAL` / `FEASIBLE`), and returns HTTP `422` diagnostics when infeasible.
4. **SQLite Persistence (`backend/app/database.py`, `backend/app/models.py`)**: Stores `tasks`, `resources`, and `optimization_runs` (with serialized assignments and KPIs) and auto-seeds sample data from `data/tasks.csv` and `data/resources.csv` on startup.

```mermaid
flowchart LR
    UI["React + Vite Dashboard<br/>(Tailwind CSS & Recharts)"] -->|REST JSON / CSV| API["FastAPI Backend<br/>(Pydantic Validation)"]
    API --> OPT["Optimization Engine<br/>(Greedy & OR-Tools CP-SAT)"]
    API --> DB[("SQLite Database<br/>(SQLAlchemy ORM)")]
    DATA["Sample CSVs<br/>(data/tasks.csv, resources.csv)"] -->|Initial Seed| DB
```

---

## Dashboard Screenshots

### Dashboard Overview
<img src="Screenshots/Screenshot%20(990).png" width="880" alt="TaskFlow Dashboard Overview" />

### Schedule Planner and Gantt Chart
<img src="Screenshots/Screenshot%20(991).png" width="880" alt="TaskFlow Schedule Planner and Gantt Chart" />

### Task Management
<img src="Screenshots/Screenshot%20(992).png" width="880" alt="TaskFlow Task Management" />

<details>
<summary>Create New Task Modal</summary>
<br />
<img src="Screenshots/Screenshot%20(993).png" width="760" alt="TaskFlow Create New Task Modal" />
</details>

### Resource Management
<img src="Screenshots/Screenshot%20(994).png" width="880" alt="TaskFlow Resource Management" />

### What-if Simulator
<img src="Screenshots/Screenshot%20(995).png" width="880" alt="TaskFlow What-If Simulator" />

### Analytics Dashboard
<img src="Screenshots/Screenshot%20(996).png" width="880" alt="TaskFlow Optimization Analytics" />

### Solver & Platform Settings
<img src="Screenshots/Screenshot%20(997).png" width="880" alt="TaskFlow Solver and Platform Settings" />

---

## Installation and Setup

### Backend Setup (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Interactive Swagger API documentation is available at:
- http://127.0.0.1:8000/docs

### Frontend Setup (Windows PowerShell)

```powershell
cd frontend
npm install
npm run dev
```

Vite will start the development server and print the local URL (typically `http://localhost:5173`, or the next available port such as `http://localhost:5174` if `5173` is in use), proxying `/api/*` requests to `http://127.0.0.1:8000`.

---

## How to Use

1. **Add Tasks**: Open **Tasks** to create tasks with durations, deadlines, priorities (`P1`–`P5`), required skills, or import from CSV.
2. **Configure Resources & Skills**: Open **Resources** to define team members, skill tags, shift start/end hours, and daily capacity.
3. **Define Task Dependencies**: Link prerequisite tasks in the task editor so dependent tasks start only after predecessors finish.
4. **Run Optimization**: Click **Run Optimization** (Overview) or **Solve Schedule** (Schedule Planner) using either **CP-SAT** or **Greedy**.
5. **Inspect the Gantt Chart**: Review resource rows, shift timing, priority/overdue colors, deadline flags, and dependency links in **Schedule Planner**.
6. **Run What-If Simulations**: Open **What-If Simulator** to add hypothetical tasks or override deadlines and resource capacities, then compare before/after KPIs without altering saved data.
7. **Review Analytics & KPIs**: Open **Analytics** to benchmark Greedy vs CP-SAT, inspect resource workloads, and export run metrics to CSV.

---

## API Documentation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health and database record counts |
| `GET` | `/api/tasks` | List all tasks |
| `POST` | `/api/tasks` | Create a new task |
| `PUT` | `/api/tasks/{task_id}` | Update an existing task |
| `DELETE` | `/api/tasks/{task_id}` | Delete a task and clean dependency references |
| `GET` | `/api/resources` | List all resources |
| `POST` | `/api/resources` | Create a new resource |
| `PUT` | `/api/resources/{resource_id}` | Update an existing resource |
| `DELETE` | `/api/resources/{resource_id}` | Delete a resource |
| `POST` | `/api/solve` | Run Greedy or CP-SAT optimization and persist run |
| `POST` | `/api/whatif` | Run isolated what-if simulation and return before/after deltas |
| `GET` | `/api/runs` | List recent persisted optimization runs |
| `GET` | `/api/analytics` | Retrieve Greedy vs CP-SAT comparison, distributions, and deadlines |
| `GET` | `/api/export/analytics.csv` | Export optimization run metrics as CSV |
| `POST` | `/api/import/tasks` | Bulk import/upsert tasks from CSV |
| `POST` | `/api/import/resources` | Bulk import/upsert resources from CSV |

---

## Optimization Algorithms

### 1. Greedy Priority Heuristic (`solve_greedy`)
- Validates skill coverage, shift/capacity feasibility, and acyclic dependencies via Kahn's topological sort.
- Uses a priority queue ordered by `(-priority, deadline_hour, -duration_hours, task_id)` to schedule ready tasks as early as possible.
- Selects the compatible resource and day slot minimizing finish time, lateness, and resource flexibility (preferring specialized resources first).
- Fast execution, ideal for quick baselines, though not guaranteed globally optimal.

### 2. Google OR-Tools CP-SAT (`solve_cpsat`)
- Models each `(task, compatible_resource)` pair with `NewOptionalIntervalVar` and enforces `AddExactlyOne` resource assignment.
- Enforces `AddNoOverlap` per resource, precedence (`task_start[i] >= task_end[dep]`), shift-window bounds per day, and daily capacity limits (`sum(duration * on_day) <= daily_capacity_hours`).
- Minimizes a configurable hybrid objective: `lateness_weight * sum(priority * lateness) + makespan_weight * makespan`.
- Verifies solver status (`OPTIMAL` or `FEASIBLE`) before extracting values and returns a structured `INFEASIBLE` diagnostic on unsatisfiable inputs.

---

## Testing

Run the automated backend test suite from `backend/`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -W ignore -v
```

Verified test results:
- **9 passed** (`tests/test_taskflow.py`), covering Greedy and CP-SAT constraint satisfaction, daily capacity enforcement, missing-skill/cyclic-dependency/horizon infeasibility, API CRUD + solve + analytics endpoints, What-If scenario isolation, and CSV import endpoints.

---

## Future Improvements

- Calendar integration and employee leave/holiday management
- Multi-project portfolio scheduling and cross-project resource sharing
- Real-time employee progress tracking and actual-vs-planned variance
- Advanced constraints (setup times, split/preemptive tasks, resource affinity)
- User authentication and role-based access control (RBAC)
- Cloud deployment with PostgreSQL and containerized CI/CD

---

## Author

**Author:** Vinod Kumar
