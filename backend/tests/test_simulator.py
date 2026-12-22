from __future__ import annotations

import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import create_app
from app.models import SlotStatus
from app.simulator import ParkingIoTSimulator


class SmartParkingTests(unittest.TestCase):
    def setUp(self) -> None:
        self.sim = ParkingIoTSimulator(seed=42)
        self.app = create_app(simulator=self.sim)

    def _login(self, client: TestClient, username: str, password: str) -> dict[str, str]:
        res = client.post(
            "/api/auth/login",
            json={"username": username, "password": password},
        )
        self.assertEqual(res.status_code, 200)
        return {"X-Auth-Token": res.json()["token"]}

    def test_initial_state_and_auth_roles(self) -> None:
        with TestClient(self.app) as client:
            res = client.get("/api/parking/state")
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(len(data["slots"]), 36)
            self.assertEqual(data["summary"]["total_slots"], 36)

            # Unauthenticated mutations are rejected
            res = client.post("/api/slots/A03/action", json={"action": "occupy"})
            self.assertEqual(res.status_code, 401)

            # Invalid login returns 401
            res = client.post(
                "/api/auth/login", json={"username": "admin", "password": "wrong"}
            )
            self.assertEqual(res.status_code, 401)

            # User can reserve/occupy/vacate, but cannot inject faults or clear lot
            user_headers = self._login(client, "user", "user123")
            me = client.get("/api/auth/me", headers=user_headers)
            self.assertEqual(me.status_code, 200)
            self.assertEqual(me.json()["role"], "user")

            res = client.post(
                "/api/slots/A03/action", json={"action": "fault"}, headers=user_headers
            )
            self.assertEqual(res.status_code, 403)

            res = client.post(
                "/api/simulation/scenario",
                json={"scenario": "clear_lot"},
                headers=user_headers,
            )
            self.assertEqual(res.status_code, 403)

    def test_slot_lifecycle_transitions_and_errors(self) -> None:
        with TestClient(self.app) as client:
            admin_headers = self._login(client, "admin", "admin123")

            res = client.post(
                "/api/simulation/scenario",
                json={"scenario": "clear_lot"},
                headers=admin_headers,
            )
            self.assertEqual(res.status_code, 200)

            res = client.post(
                "/api/slots/A03/action",
                json={"action": "reserve", "reserved_for": "VIP Guest"},
                headers=admin_headers,
            )
            self.assertEqual(res.status_code, 200)
            slot = next(s for s in res.json()["slots"] if s["slot_id"] == "A03")
            self.assertEqual(slot["status"], SlotStatus.RESERVED.value)
            self.assertEqual(slot["reserved_for"], "VIP Guest")

            res = client.post(
                "/api/slots/A03/action",
                json={
                    "action": "occupy",
                    "vehicle_plate": "KA-01-AB-1234",
                    "vehicle_type": "SUV",
                    "stay_duration_min": 60,
                },
                headers=admin_headers,
            )
            self.assertEqual(res.status_code, 200)
            slot = next(s for s in res.json()["slots"] if s["slot_id"] == "A03")
            self.assertEqual(slot["status"], SlotStatus.OCCUPIED.value)
            self.assertEqual(slot["vehicle_type"], "SUV")
            self.assertLess(slot["sensor"]["distance_cm"], slot["sensor"]["threshold_cm"])

            res = client.post(
                "/api/slots/A03/action", json={"action": "reserve"}, headers=admin_headers
            )
            self.assertEqual(res.status_code, 400)

            res = client.post(
                "/api/slots/A03/action", json={"action": "vacate"}, headers=admin_headers
            )
            self.assertEqual(res.status_code, 200)
            slot = next(s for s in res.json()["slots"] if s["slot_id"] == "A03")
            self.assertEqual(slot["status"], SlotStatus.AVAILABLE.value)

            res = client.post(
                "/api/slots/A03/action", json={"action": "fault"}, headers=admin_headers
            )
            self.assertEqual(res.status_code, 200)
            slot = next(s for s in res.json()["slots"] if s["slot_id"] == "A03")
            self.assertFalse(slot["sensor"]["online"])

            res = client.post(
                "/api/slots/A03/action", json={"action": "recover"}, headers=admin_headers
            )
            self.assertEqual(res.status_code, 200)
            slot = next(s for s in res.json()["slots"] if s["slot_id"] == "A03")
            self.assertTrue(slot["sensor"]["online"])

            res = client.post(
                "/api/slots/Z99/action", json={"action": "occupy"}, headers=admin_headers
            )
            self.assertEqual(res.status_code, 404)

    def test_simulation_step_config_and_websocket(self) -> None:
        with TestClient(self.app) as client:
            admin_headers = self._login(client, "admin", "admin123")

            res = client.post(
                "/api/simulation/config",
                json={"running": False, "profile": "morning_rush", "tick_interval_ms": 800},
                headers=admin_headers,
            )
            self.assertEqual(res.status_code, 200)
            cfg = res.json()["config"]
            self.assertFalse(cfg["running"])
            self.assertEqual(cfg["profile"], "morning_rush")
            self.assertEqual(cfg["tick_interval_ms"], 800)

            res = client.post(
                "/api/simulation/scenario",
                json={"scenario": "step"},
                headers=admin_headers,
            )
            self.assertEqual(res.status_code, 200)
            self.assertGreaterEqual(res.json()["tick_count"], 1)

            with client.websocket_connect("/ws/telemetry") as ws:
                initial = ws.receive_json()
                self.assertEqual(len(initial["slots"]), 36)
                ws.send_text("ping")
                self.assertEqual(ws.receive_text(), "pong")


if __name__ == "__main__":
    unittest.main()
