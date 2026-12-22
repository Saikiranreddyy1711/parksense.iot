# ParkSense IoT — Smart Parking Management

An IoT-inspired smart parking management application built with **Python (FastAPI + WebSockets)** and **React (Vite)**. It simulates ultrasonic, magnetometer, and infrared bay sensors across a multi-floor parking garage and streams live availability, sensor telemetry, and MQTT-style events to an interactive operations dashboard.

## Architecture

- **`backend/` (Python 3.13 + FastAPI)**
  - `app/models.py`: Pydantic schemas for parking bays, IoT sensor telemetry (`distance_cm`, `magnetic_ut`, `battery_pct`, `rssi_dbm`, MQTT `topic`), events, simulation configuration, and facility summaries.
  - `app/simulator.py`: `ParkingIoTSimulator` engine simulating 40 bays across 2 floors / 4 zones (`A`–`D`), stochastic vehicle arrivals/departures weighted by traffic profiles, sensor noise, battery drain, and fault/recovery cycles.
  - `app/main.py`: REST API (`/api/health`, `/api/parking/state`, `/api/slots/{slot_id}/action`, `/api/simulation/config`, `/api/simulation/scenario`) and live WebSocket broadcast endpoint (`/ws/telemetry`). Also serves `frontend/dist` when built.
- **`frontend/` (React + Vite)**
  - Interactive 2D parking deck map with floor switcher, status/type/search filtering, and visual bay occupancy indicators.
  - Live IoT Bay Inspector with distance-vs-threshold gauge, magnetic flux, RSSI, battery, and manual override actions (arrive, vacate, reserve, release, fault, recover).
  - Simulation Engine Controls (play/pause, step tick, tick interval, arrival/departure rates, traffic profiles, rush burst, clear, reset).
  - Live SVG occupancy trend chart, per-zone utilization bars, and real-time MQTT event stream.

## Running Locally

### 1. Backend
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Dev Mode)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Production Build (Served by FastAPI)
```powershell
cd frontend
npm run build
cd ..\backend
python -m uvicorn app.main:app --port 8000
```
Open `http://localhost:8000`.
