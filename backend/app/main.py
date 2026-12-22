from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional, Set

from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .auth import AuthManager, LoginRequest, LoginResponse, UserAccount
from .models import (
    ParkingSnapshot,
    ScenarioRequest,
    SimulationConfigPatch,
    SlotActionRequest,
)
from .simulator import ParkingIoTSimulator


def create_app(simulator: Optional[ParkingIoTSimulator] = None) -> FastAPI:
    sim = simulator or ParkingIoTSimulator()
    auth = AuthManager()
    active_sockets: Set[WebSocket] = set()

    async def broadcast(snapshot: ParkingSnapshot) -> None:
        if not active_sockets:
            return
        payload = snapshot.model_dump(mode="json")
        stale: list[WebSocket] = []
        for ws in list(active_sockets):
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            active_sockets.discard(ws)

    def require_user(x_auth_token: Optional[str] = Header(default=None)) -> UserAccount:
        user = auth.get_user(x_auth_token)
        if user is None:
            raise HTTPException(status_code=401, detail="Authentication required")
        return user

    def require_admin(user: UserAccount = Depends(require_user)) -> UserAccount:
        if user.role != "admin":
            raise HTTPException(
                status_code=403,
                detail="Admin privileges required for this operation",
            )
        return user

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        sim.subscribe(broadcast)
        sim.start()
        try:
            yield
        finally:
            sim.unsubscribe(broadcast)
            await sim.stop()

    app = FastAPI(
        title="ParkGrid IoT — Smart Parking Management API",
        version="1.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.simulator = sim
    app.state.auth = auth

    @app.get("/api/health")
    async def health():
        snapshot = await sim.get_snapshot()
        return {
            "status": "ok",
            "tick_count": snapshot.tick_count,
            "running": snapshot.config.running,
            "online_sensors": snapshot.summary.online_sensors,
            "total_slots": snapshot.summary.total_slots,
        }

    @app.post("/api/auth/login", response_model=LoginResponse)
    async def login(body: LoginRequest):
        res = auth.login(body.username, body.password)
        if res is None:
            raise HTTPException(status_code=401, detail="Invalid username or password")
        return res

    @app.post("/api/auth/logout")
    async def logout(x_auth_token: Optional[str] = Header(default=None)):
        auth.logout(x_auth_token)
        return {"ok": True}

    @app.get("/api/auth/me", response_model=UserAccount)
    async def current_user(user: UserAccount = Depends(require_user)):
        return user

    @app.get("/api/parking/state", response_model=ParkingSnapshot)
    async def get_parking_state():
        return await sim.get_snapshot()

    @app.post("/api/slots/{slot_id}/action", response_model=ParkingSnapshot)
    async def slot_action(
        slot_id: str,
        body: SlotActionRequest,
        user: UserAccount = Depends(require_user),
    ):
        if body.action in ("fault", "recover") and user.role != "admin":
            raise HTTPException(
                status_code=403,
                detail="Only Admin operators can inject or recover sensor faults",
            )
        try:
            snapshot = await sim.apply_slot_action(slot_id, body)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        await broadcast(snapshot)
        return snapshot

    @app.post("/api/simulation/config", response_model=ParkingSnapshot)
    async def update_simulation_config(
        body: SimulationConfigPatch,
        _admin: UserAccount = Depends(require_admin),
    ):
        snapshot = await sim.update_config(body)
        await broadcast(snapshot)
        return snapshot

    @app.post("/api/simulation/scenario", response_model=ParkingSnapshot)
    async def run_simulation_scenario(
        body: ScenarioRequest,
        user: UserAccount = Depends(require_user),
    ):
        if body.scenario in ("rush_hour", "clear_lot", "reset") and user.role != "admin":
            raise HTTPException(
                status_code=403,
                detail="Only Admin operators can run facility-wide scenarios",
            )
        snapshot = await sim.run_scenario(body)
        await broadcast(snapshot)
        return snapshot

    @app.websocket("/ws/telemetry")
    async def telemetry_ws(websocket: WebSocket):
        await websocket.accept()
        active_sockets.add(websocket)
        try:
            initial = await sim.get_snapshot()
            await websocket.send_json(initial.model_dump(mode="json"))
            while True:
                msg = await websocket.receive_text()
                if msg == "ping":
                    await websocket.send_text("pong")
        except (WebSocketDisconnect, asyncio.CancelledError):
            pass
        finally:
            active_sockets.discard(websocket)

    dist_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if dist_dir.is_dir():
        app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="frontend")

    return app


app = create_app()
