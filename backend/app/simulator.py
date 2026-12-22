from __future__ import annotations

import asyncio
import random
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Callable, Deque, Dict, List, Optional, Tuple

from .models import (
    FacilitySummary,
    OccupancyPoint,
    ParkingEvent,
    ParkingSlot,
    ParkingSnapshot,
    ScenarioRequest,
    SensorTelemetry,
    SensorType,
    SimulationConfig,
    SimulationConfigPatch,
    SlotActionRequest,
    SlotStatus,
    SlotType,
    TrafficProfile,
    ZoneSummary,
)


PROFILE_MULTIPLIERS: Dict[TrafficProfile, Tuple[float, float]] = {
    TrafficProfile.BALANCED: (1.0, 1.0),
    TrafficProfile.MORNING_RUSH: (1.9, 0.45),
    TrafficProfile.EVENING_EXIT: (0.45, 1.9),
    TrafficProfile.NIGHT_QUIET: (0.25, 0.25),
}

# (floor, zone_prefix, deck_code, deck_label, bay_count) -> 36 bays across Level 1, 2, 3
DECK_LAYOUT: List[Tuple[int, str, str, str, int]] = [
    (1, "A", "L1", "Level 1", 12),
    (2, "B", "L2", "Level 2", 12),
    (3, "C", "L3", "Level 3", 12),
]

PLATE_REGIONS = ["KA", "MH", "DL", "TN", "GJ", "TS"]
VEHICLE_TYPES = ["Car", "SUV", "EV", "Compact"]
CAR_COLORS = ["white", "red", "blue", "silver", "amber", "slate"]
RESERVED_LABELS = ["VIP Pass", "Fleet EV", "Staff Bay", "Guest Permit"]


class ParkingIoTSimulator:
    """Simulates a 3-level smart parking facility with ultrasonic/magnetic bay sensors."""

    def __init__(self, seed: Optional[int] = None) -> None:
        self._rng = random.Random(seed)
        self._lock = asyncio.Lock()
        self._slots: Dict[str, ParkingSlot] = {}
        self._events: Deque[ParkingEvent] = deque(maxlen=120)
        self._history: Deque[OccupancyPoint] = deque(maxlen=40)
        self._config = SimulationConfig()
        self._tick_count = 0
        self._subscribers: List[Callable[[ParkingSnapshot], asyncio.Future | None]] = []
        self._task: Optional[asyncio.Task[None]] = None
        self._stop_event = asyncio.Event()
        self._init_facility()

    def _now(self) -> datetime:
        return datetime.now(timezone.utc)

    def _random_plate(self) -> str:
        region = self._rng.choice(PLATE_REGIONS)
        district = self._rng.randint(1, 59)
        letters = "".join(self._rng.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=2))
        number = self._rng.randint(1000, 9999)
        return f"{region}-{district:02d}-{letters}-{number}"

    def _slot_type_for(self, floor: int, index: int) -> SlotType:
        if floor == 2 and index in (1, 2, 7, 8):
            return SlotType.EV
        if floor == 1 and index in (6, 12):
            return SlotType.ACCESSIBLE
        if index in (4, 10):
            return SlotType.COMPACT
        return SlotType.STANDARD

    def _sensor_type_for(self, slot_type: SlotType, index: int) -> SensorType:
        if slot_type == SlotType.EV:
            return SensorType.MAGNETOMETER
        if index % 3 == 0:
            return SensorType.INFRARED
        return SensorType.ULTRASONIC

    def _measure_telemetry(
        self,
        status: SlotStatus,
        prev_battery: float,
        sensor_type: SensorType,
        sensor_id: str,
        topic: str,
        now: datetime,
    ) -> SensorTelemetry:
        if status == SlotStatus.FAULTY:
            return SensorTelemetry(
                sensor_id=sensor_id,
                sensor_type=sensor_type,
                topic=topic,
                distance_cm=0.0,
                threshold_cm=110.0,
                magnetic_ut=0.0,
                battery_pct=round(max(1.0, prev_battery), 1),
                rssi_dbm=-105,
                latency_ms=420,
                firmware="v2.4.1",
                online=False,
                last_heartbeat=now - timedelta(minutes=self._rng.randint(4, 18)),
            )

        if status == SlotStatus.OCCUPIED:
            distance_cm = round(self._rng.uniform(35.0, 68.0), 1)
            magnetic_ut = round(self._rng.uniform(48.0, 92.0), 1)
        elif status == SlotStatus.RESERVED:
            distance_cm = round(self._rng.uniform(210.0, 238.0), 1)
            magnetic_ut = round(self._rng.uniform(2.5, 8.5), 1)
        else:
            distance_cm = round(self._rng.uniform(212.0, 245.0), 1)
            magnetic_ut = round(self._rng.uniform(1.0, 6.0), 1)

        battery = round(max(12.0, prev_battery - self._rng.uniform(0.0, 0.02)), 1)
        rssi = int(max(-92, min(-42, self._rng.randint(-74, -46))))
        latency = int(self._rng.randint(28, 48))
        return SensorTelemetry(
            sensor_id=sensor_id,
            sensor_type=sensor_type,
            topic=topic,
            distance_cm=distance_cm,
            threshold_cm=110.0,
            magnetic_ut=magnetic_ut,
            battery_pct=battery,
            rssi_dbm=rssi,
            latency_ms=latency,
            firmware="v2.4.1",
            online=True,
            last_heartbeat=now,
        )

    def _init_facility(self) -> None:
        self._slots.clear()
        self._events.clear()
        self._history.clear()
        self._tick_count = 0
        now = self._now()

        # Match Level 1 visual layout: A01, A02, A05, A07, A10, A12 occupied; A03, A04, A06, A08, A09, A11 available
        l1_occupied = {"A01": "white", "A02": "red", "A05": "blue", "A07": "silver", "A10": "amber", "A12": "slate"}

        for floor, zone, deck_code, deck_label, count in DECK_LAYOUT:
            for idx in range(1, count + 1):
                slot_id = f"{zone}{idx:02d}"
                slot_type = self._slot_type_for(floor, idx)
                sensor_type = self._sensor_type_for(slot_type, idx)
                sensor_id = f"SNS-{slot_id}"
                topic = f"parkgrid/level-{floor}/{slot_id}/telemetry"

                if floor == 1:
                    if slot_id in l1_occupied:
                        status = SlotStatus.OCCUPIED
                        v_color = l1_occupied[slot_id]
                    else:
                        status = SlotStatus.AVAILABLE
                        v_color = None
                else:
                    roll = self._rng.random()
                    if roll < 0.50:
                        status = SlotStatus.OCCUPIED
                        v_color = self._rng.choice(CAR_COLORS)
                    elif roll < 0.58:
                        status = SlotStatus.RESERVED
                        v_color = None
                    else:
                        status = SlotStatus.AVAILABLE
                        v_color = None

                occupied_since = (
                    now - timedelta(minutes=self._rng.randint(10, 140))
                    if status == SlotStatus.OCCUPIED
                    else None
                )
                plate = self._random_plate() if status == SlotStatus.OCCUPIED else None
                v_type = (
                    ("EV" if slot_type == SlotType.EV else self._rng.choice(VEHICLE_TYPES))
                    if status == SlotStatus.OCCUPIED
                    else None
                )
                duration_min = (
                    self._rng.choice([30, 60, 90, 120])
                    if status == SlotStatus.OCCUPIED
                    else None
                )
                reserved_for = (
                    self._rng.choice(RESERVED_LABELS)
                    if status == SlotStatus.RESERVED
                    else None
                )

                battery_start = round(self._rng.uniform(82.0, 99.5), 1)
                sensor = self._measure_telemetry(
                    status=status,
                    prev_battery=battery_start,
                    sensor_type=sensor_type,
                    sensor_id=sensor_id,
                    topic=topic,
                    now=now,
                )

                self._slots[slot_id] = ParkingSlot(
                    slot_id=slot_id,
                    floor=floor,
                    zone=zone,
                    deck_code=deck_code,
                    deck_label=deck_label,
                    row_index=0 if idx <= 6 else 1,
                    bay_index=(idx - 1) % 6,
                    slot_type=slot_type,
                    status=status,
                    occupied_since=occupied_since,
                    vehicle_plate=plate,
                    vehicle_type=v_type,
                    vehicle_color=v_color,
                    planned_duration_min=duration_min,
                    reserved_for=reserved_for,
                    sensor=sensor,
                )

        self._record_history_point(now)
        seed_events = [
            ("A05", 1, "A", "arrival", "Ultrasonic lock · Car parked (Blue)", 48.2, 18),
            ("A04", 1, "A", "departure", "Vehicle exited · bay A04 now available", 229.0, 45),
            ("B02", 2, "B", "arrival", "EV bay B02 active · sensor locked", 54.0, 92),
            ("C04", 3, "C", "reserved", "Reserved hold verified on C04", 220.5, 130),
        ]
        for sid, fl, zn, etype, msg, dist, age_s in reversed(seed_events):
            self._push_event(
                slot_id=sid,
                floor=fl,
                zone=zn,
                event_type=etype,
                topic=f"parkgrid/level-{fl}/{sid}/telemetry",
                message=msg,
                distance_cm=dist,
                now=now - timedelta(seconds=age_s),
            )

    def _push_event(
        self,
        slot_id: str,
        floor: int,
        zone: str,
        event_type: str,
        topic: str,
        message: str,
        distance_cm: Optional[float] = None,
        now: Optional[datetime] = None,
    ) -> None:
        ts = now or self._now()
        self._events.appendleft(
            ParkingEvent(
                event_id=uuid.uuid4().hex[:10],
                timestamp=ts,
                slot_id=slot_id,
                floor=floor,
                zone=zone,
                event_type=event_type,  # type: ignore[arg-type]
                topic=topic,
                message=message,
                distance_cm=distance_cm,
            )
        )

    def _compute_summary(self) -> FacilitySummary:
        slots = list(self._slots.values())
        total = len(slots)
        available = sum(1 for s in slots if s.status == SlotStatus.AVAILABLE)
        occupied = sum(1 for s in slots if s.status == SlotStatus.OCCUPIED)
        reserved = sum(1 for s in slots if s.status == SlotStatus.RESERVED)
        faulty = sum(1 for s in slots if s.status == SlotStatus.FAULTY)
        operational = max(1, total - faulty)
        occupancy_pct = round((occupied / operational) * 100.0, 1)

        ev_slots = [s for s in slots if s.slot_type == SlotType.EV]
        ev_avail = sum(1 for s in ev_slots if s.status == SlotStatus.AVAILABLE)
        online_sensors = sum(1 for s in slots if s.sensor.online)
        mesh_health_pct = round((online_sensors / max(1, total)) * 100.0, 1)
        online_latencies = [s.sensor.latency_ms for s in slots if s.sensor.online]
        avg_latency = (
            round(sum(online_latencies) / len(online_latencies)) if online_latencies else 0
        )
        avg_battery = round(sum(s.sensor.battery_pct for s in slots) / max(1, total), 1)

        zones: List[ZoneSummary] = []
        for floor, zone, deck_code, deck_label, _ in DECK_LAYOUT:
            z_slots = [s for s in slots if s.deck_code == deck_code]
            z_total = len(z_slots)
            z_avail = sum(1 for s in z_slots if s.status == SlotStatus.AVAILABLE)
            z_occ = sum(1 for s in z_slots if s.status == SlotStatus.OCCUPIED)
            z_res = sum(1 for s in z_slots if s.status == SlotStatus.RESERVED)
            z_flt = sum(1 for s in z_slots if s.status == SlotStatus.FAULTY)
            z_op = max(1, z_total - z_flt)
            zones.append(
                ZoneSummary(
                    floor=floor,
                    zone=zone,
                    deck_code=deck_code,
                    deck_label=deck_label,
                    total=z_total,
                    available=z_avail,
                    occupied=z_occ,
                    reserved=z_res,
                    faulty=z_flt,
                    occupancy_pct=round((z_occ / z_op) * 100.0, 1),
                )
            )

        return FacilitySummary(
            total_slots=total,
            available_slots=available,
            occupied_slots=occupied,
            reserved_slots=reserved,
            faulty_slots=faulty,
            occupancy_pct=occupancy_pct,
            ev_available=ev_avail,
            ev_total=len(ev_slots),
            online_sensors=online_sensors,
            mesh_health_pct=mesh_health_pct,
            avg_latency_ms=avg_latency,
            avg_battery_pct=avg_battery,
            zones=zones,
        )

    def _record_history_point(self, now: datetime) -> None:
        summary = self._compute_summary()
        self._history.append(
            OccupancyPoint(
                timestamp=now,
                occupied=summary.occupied_slots,
                available=summary.available_slots,
                reserved=summary.reserved_slots,
                faulty=summary.faulty_slots,
                occupancy_pct=summary.occupancy_pct,
            )
        )

    def _snapshot_unlocked(self) -> ParkingSnapshot:
        return ParkingSnapshot(
            generated_at=self._now(),
            tick_count=self._tick_count,
            summary=self._compute_summary(),
            config=self._config.model_copy(),
            slots=list(self._slots.values()),
            events=list(self._events)[:50],
            history=list(self._history),
        )

    async def get_snapshot(self) -> ParkingSnapshot:
        async with self._lock:
            return self._snapshot_unlocked()

    def _apply_slot_transition(
        self,
        slot: ParkingSlot,
        new_status: SlotStatus,
        now: datetime,
        vehicle_plate: Optional[str] = None,
        vehicle_type: Optional[str] = None,
        stay_duration_min: Optional[int] = None,
        reserved_for: Optional[str] = None,
    ) -> None:
        old_status = slot.status
        slot.status = new_status
        if new_status == SlotStatus.OCCUPIED:
            slot.occupied_since = now
            slot.vehicle_plate = vehicle_plate or self._random_plate()
            slot.vehicle_type = vehicle_type or ("EV" if slot.slot_type == SlotType.EV else "Car")
            slot.vehicle_color = self._rng.choice(CAR_COLORS)
            slot.planned_duration_min = stay_duration_min or 30
            slot.reserved_for = None
        elif new_status == SlotStatus.RESERVED:
            slot.occupied_since = None
            slot.vehicle_plate = None
            slot.vehicle_type = None
            slot.vehicle_color = None
            slot.planned_duration_min = None
            slot.reserved_for = reserved_for or self._rng.choice(RESERVED_LABELS)
        else:
            slot.occupied_since = None
            slot.vehicle_plate = None
            slot.vehicle_type = None
            slot.vehicle_color = None
            slot.planned_duration_min = None
            slot.reserved_for = None

        slot.sensor = self._measure_telemetry(
            status=new_status,
            prev_battery=100.0 if old_status == SlotStatus.FAULTY else slot.sensor.battery_pct,
            sensor_type=slot.sensor.sensor_type,
            sensor_id=slot.sensor.sensor_id,
            topic=slot.sensor.topic,
            now=now,
        )

    async def apply_slot_action(self, slot_id: str, req: SlotActionRequest) -> ParkingSnapshot:
        async with self._lock:
            slot = self._slots.get(slot_id.upper())
            if slot is None:
                raise KeyError(f"Unknown slot '{slot_id}'")

            now = self._now()
            action = req.action

            if action == "occupy":
                if slot.status == SlotStatus.FAULTY:
                    raise ValueError(f"Slot {slot.slot_id} sensor is offline; recover first")
                self._apply_slot_transition(
                    slot,
                    SlotStatus.OCCUPIED,
                    now,
                    vehicle_plate=req.vehicle_plate,
                    vehicle_type=req.vehicle_type,
                    stay_duration_min=req.stay_duration_min,
                )
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "arrival",
                    slot.sensor.topic,
                    f"{slot.vehicle_type} arrived at {slot.slot_id} ({slot.planned_duration_min}m stay)",
                    distance_cm=slot.sensor.distance_cm,
                    now=now,
                )
            elif action == "vacate":
                self._apply_slot_transition(slot, SlotStatus.AVAILABLE, now)
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "departure",
                    slot.sensor.topic,
                    f"Vehicle departed · {slot.slot_id} now available",
                    distance_cm=slot.sensor.distance_cm,
                    now=now,
                )
            elif action == "reserve":
                if slot.status == SlotStatus.OCCUPIED:
                    raise ValueError(f"Slot {slot.slot_id} is currently occupied")
                if slot.status == SlotStatus.FAULTY:
                    raise ValueError(f"Slot {slot.slot_id} sensor is offline")
                self._apply_slot_transition(
                    slot, SlotStatus.RESERVED, now, reserved_for=req.reserved_for
                )
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "reserved",
                    slot.sensor.topic,
                    f"Slot {slot.slot_id} reserved ({slot.reserved_for})",
                    distance_cm=slot.sensor.distance_cm,
                    now=now,
                )
            elif action == "release":
                if slot.status != SlotStatus.RESERVED:
                    raise ValueError(f"Slot {slot.slot_id} is not reserved")
                self._apply_slot_transition(slot, SlotStatus.AVAILABLE, now)
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "released",
                    slot.sensor.topic,
                    f"Reservation released on {slot.slot_id}",
                    distance_cm=slot.sensor.distance_cm,
                    now=now,
                )
            elif action == "fault":
                self._apply_slot_transition(slot, SlotStatus.FAULTY, now)
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "fault",
                    slot.sensor.topic,
                    f"Sensor {slot.sensor.sensor_id} offline (heartbeat lost)",
                    distance_cm=0.0,
                    now=now,
                )
            elif action == "recover":
                self._apply_slot_transition(slot, SlotStatus.AVAILABLE, now)
                self._push_event(
                    slot.slot_id,
                    slot.floor,
                    slot.zone,
                    "recovered",
                    slot.sensor.topic,
                    f"Sensor {slot.sensor.sensor_id} recalibrated & online",
                    distance_cm=slot.sensor.distance_cm,
                    now=now,
                )

            self._record_history_point(now)
            return self._snapshot_unlocked()

    async def update_config(self, patch: SimulationConfigPatch) -> ParkingSnapshot:
        async with self._lock:
            data = self._config.model_dump()
            for field, val in patch.model_dump(exclude_none=True).items():
                data[field] = val
            self._config = SimulationConfig(**data)
            self._push_event(
                "SYSTEM",
                1,
                "ALL",
                "config",
                "parkgrid/gateway/config",
                f"Live stream {'resumed' if self._config.running else 'paused'} ({self._config.profile.value})",
            )
            return self._snapshot_unlocked()

    async def run_scenario(self, req: ScenarioRequest) -> ParkingSnapshot:
        if req.scenario == "step":
            return await self.step()

        async with self._lock:
            now = self._now()
            if req.scenario == "reset":
                self._init_facility()
            elif req.scenario == "clear_lot":
                for slot in self._slots.values():
                    if slot.status in (SlotStatus.OCCUPIED, SlotStatus.RESERVED):
                        self._apply_slot_transition(slot, SlotStatus.AVAILABLE, now)
                self._push_event(
                    "SYSTEM",
                    1,
                    "ALL",
                    "departure",
                    "parkgrid/gateway/scenario",
                    "All occupied and reserved bays cleared",
                    now=now,
                )
                self._record_history_point(now)
            elif req.scenario == "rush_hour":
                available = [s for s in self._slots.values() if s.status == SlotStatus.AVAILABLE]
                self._rng.shuffle(available)
                burst = min(len(available), max(4, len(available) // 2))
                for slot in available[:burst]:
                    self._apply_slot_transition(slot, SlotStatus.OCCUPIED, now)
                self._push_event(
                    "SYSTEM",
                    1,
                    "ALL",
                    "arrival",
                    "parkgrid/gateway/scenario",
                    f"Rush hour burst · {burst} vehicles parked",
                    now=now,
                )
                self._record_history_point(now)
            return self._snapshot_unlocked()

    async def step(self) -> ParkingSnapshot:
        """Advance the IoT simulation by one telemetry tick."""
        async with self._lock:
            now = self._now()
            self._tick_count += 1
            arr_mult, dep_mult = PROFILE_MULTIPLIERS[self._config.profile]
            eff_arrival = min(0.85, self._config.arrival_rate * arr_mult)
            eff_departure = min(0.85, self._config.departure_rate * dep_mult)

            for slot in self._slots.values():
                slot.sensor = self._measure_telemetry(
                    status=slot.status,
                    prev_battery=slot.sensor.battery_pct,
                    sensor_type=slot.sensor.sensor_type,
                    sensor_id=slot.sensor.sensor_id,
                    topic=slot.sensor.topic,
                    now=now,
                )

            available_slots = [s for s in self._slots.values() if s.status == SlotStatus.AVAILABLE]
            occupied_slots = [s for s in self._slots.values() if s.status == SlotStatus.OCCUPIED]
            faulty_slots = [s for s in self._slots.values() if s.status == SlotStatus.FAULTY]

            if available_slots and self._rng.random() < eff_arrival:
                chosen = self._rng.choice(available_slots)
                self._apply_slot_transition(chosen, SlotStatus.OCCUPIED, now)
                self._push_event(
                    chosen.slot_id,
                    chosen.floor,
                    chosen.zone,
                    "arrival",
                    chosen.sensor.topic,
                    f"{chosen.vehicle_type} arrived · {chosen.slot_id} locked ({int(round(chosen.sensor.distance_cm))}cm)",
                    distance_cm=chosen.sensor.distance_cm,
                    now=now,
                )

            if occupied_slots and self._rng.random() < eff_departure:
                chosen = self._rng.choice(occupied_slots)
                self._apply_slot_transition(chosen, SlotStatus.AVAILABLE, now)
                self._push_event(
                    chosen.slot_id,
                    chosen.floor,
                    chosen.zone,
                    "departure",
                    chosen.sensor.topic,
                    f"Vehicle exited · {chosen.slot_id} now available",
                    distance_cm=chosen.sensor.distance_cm,
                    now=now,
                )

            if len(faulty_slots) < 2 and available_slots and self._rng.random() < self._config.fault_probability:
                chosen = self._rng.choice(available_slots)
                self._apply_slot_transition(chosen, SlotStatus.FAULTY, now)
                self._push_event(
                    chosen.slot_id,
                    chosen.floor,
                    chosen.zone,
                    "fault",
                    chosen.sensor.topic,
                    f"Sensor {chosen.sensor.sensor_id} timeout",
                    distance_cm=0.0,
                    now=now,
                )
            elif faulty_slots and self._rng.random() < 0.15:
                chosen = self._rng.choice(faulty_slots)
                self._apply_slot_transition(chosen, SlotStatus.AVAILABLE, now)
                self._push_event(
                    chosen.slot_id,
                    chosen.floor,
                    chosen.zone,
                    "recovered",
                    chosen.sensor.topic,
                    f"Sensor {chosen.sensor.sensor_id} back online",
                    distance_cm=chosen.sensor.distance_cm,
                    now=now,
                )

            self._record_history_point(now)
            return self._snapshot_unlocked()

    def subscribe(self, callback: Callable[[ParkingSnapshot], asyncio.Future | None]) -> None:
        self._subscribers.append(callback)

    def unsubscribe(self, callback: Callable[[ParkingSnapshot], asyncio.Future | None]) -> None:
        if callback in self._subscribers:
            self._subscribers.remove(callback)

    async def notify(self, snapshot: ParkingSnapshot) -> None:
        for cb in list(self._subscribers):
            try:
                res = cb(snapshot)
                if asyncio.iscoroutine(res):
                    await res
            except Exception:
                pass

    async def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            interval_s = self._config.tick_interval_ms / 1000.0
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=interval_s)
                break
            except asyncio.TimeoutError:
                pass

            if self._config.running:
                snapshot = await self.step()
                await self.notify(snapshot)

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._stop_event.clear()
            self._task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
