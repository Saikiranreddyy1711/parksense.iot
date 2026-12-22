from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class SlotStatus(str, Enum):
    AVAILABLE = "available"
    OCCUPIED = "occupied"
    RESERVED = "reserved"
    FAULTY = "faulty"


class SlotType(str, Enum):
    STANDARD = "standard"
    EV = "ev"
    ACCESSIBLE = "accessible"
    COMPACT = "compact"


class SensorType(str, Enum):
    ULTRASONIC = "ultrasonic"
    MAGNETOMETER = "magnetometer"
    INFRARED = "infrared"


class TrafficProfile(str, Enum):
    BALANCED = "balanced"
    MORNING_RUSH = "morning_rush"
    EVENING_EXIT = "evening_exit"
    NIGHT_QUIET = "night_quiet"


class SensorTelemetry(BaseModel):
    sensor_id: str
    sensor_type: SensorType
    topic: str
    distance_cm: float = Field(..., description="Ultrasonic/ToF distance reading in cm")
    threshold_cm: float = Field(default=110.0, description="Detection threshold in cm")
    magnetic_ut: float = Field(..., description="Magnetic field delta in microtesla")
    battery_pct: float = Field(..., ge=0.0, le=100.0)
    rssi_dbm: int = Field(..., ge=-110, le=-30)
    latency_ms: int = Field(default=38, ge=5, le=500)
    firmware: str = "v2.4.1"
    online: bool = True
    last_heartbeat: datetime


class ParkingSlot(BaseModel):
    slot_id: str
    floor: int
    zone: str
    deck_code: str
    deck_label: str
    row_index: int
    bay_index: int
    slot_type: SlotType
    status: SlotStatus
    occupied_since: Optional[datetime] = None
    vehicle_plate: Optional[str] = None
    vehicle_type: Optional[str] = None
    vehicle_color: Optional[str] = None
    planned_duration_min: Optional[int] = None
    reserved_for: Optional[str] = None
    sensor: SensorTelemetry


class ParkingEvent(BaseModel):
    event_id: str
    timestamp: datetime
    slot_id: str
    floor: int
    zone: str
    event_type: Literal[
        "arrival",
        "departure",
        "reserved",
        "released",
        "fault",
        "recovered",
        "config",
    ]
    topic: str
    message: str
    distance_cm: Optional[float] = None


class OccupancyPoint(BaseModel):
    timestamp: datetime
    occupied: int
    available: int
    reserved: int
    faulty: int
    occupancy_pct: float


class ZoneSummary(BaseModel):
    floor: int
    zone: str
    deck_code: str
    deck_label: str
    total: int
    available: int
    occupied: int
    reserved: int
    faulty: int
    occupancy_pct: float


class FacilitySummary(BaseModel):
    total_slots: int
    available_slots: int
    occupied_slots: int
    reserved_slots: int
    faulty_slots: int
    occupancy_pct: float
    ev_available: int
    ev_total: int
    online_sensors: int
    mesh_health_pct: float
    avg_latency_ms: int
    avg_battery_pct: float
    zones: List[ZoneSummary]


class SimulationConfig(BaseModel):
    running: bool = True
    tick_interval_ms: int = Field(default=2500, ge=400, le=10000)
    arrival_rate: float = Field(default=0.20, ge=0.0, le=1.0)
    departure_rate: float = Field(default=0.18, ge=0.0, le=1.0)
    fault_probability: float = Field(default=0.006, ge=0.0, le=0.2)
    profile: TrafficProfile = TrafficProfile.BALANCED


class SimulationConfigPatch(BaseModel):
    running: Optional[bool] = None
    tick_interval_ms: Optional[int] = Field(default=None, ge=400, le=10000)
    arrival_rate: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    departure_rate: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    fault_probability: Optional[float] = Field(default=None, ge=0.0, le=0.2)
    profile: Optional[TrafficProfile] = None


class SlotActionRequest(BaseModel):
    action: Literal["occupy", "vacate", "reserve", "release", "fault", "recover"]
    vehicle_plate: Optional[str] = None
    vehicle_type: Optional[str] = None
    stay_duration_min: Optional[int] = None
    reserved_for: Optional[str] = None


class ScenarioRequest(BaseModel):
    scenario: Literal["rush_hour", "clear_lot", "reset", "step"]


class ParkingSnapshot(BaseModel):
    generated_at: datetime
    tick_count: int
    summary: FacilitySummary
    config: SimulationConfig
    slots: List[ParkingSlot]
    events: List[ParkingEvent]
    history: List[OccupancyPoint]
