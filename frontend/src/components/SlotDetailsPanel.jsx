import React, { useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  Car,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Layers,
  Play,
  RotateCcw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";

function BayPerspectivePreview({ slot }) {
  const isAvail = slot.status === "available";
  const isOcc = slot.status === "occupied";
  const isRes = slot.status === "reserved";
  const isFault = slot.status === "faulty";

  const floorFill = isAvail
    ? "#16a34a"
    : isOcc
    ? "#dc2626"
    : isRes
    ? "#d97706"
    : "#64748b";

  return (
    <svg viewBox="0 0 340 164" width="100%" height="156" role="img" aria-label={`Bay ${slot.slot_id} preview`}>
      <rect width="340" height="164" fill="#cbd5e1" />
      <polygon points="0,0 340,0 285,56 55,56" fill="#94a3b8" />
      <rect x="55" y="56" width="230" height="58" fill="#64748b" />
      <rect x="122" y="14" width="96" height="8" rx="4" fill="#f8fafc" />
      <rect x="126" y="16" width="88" height="4" rx="2" fill="#e0f2fe" />

      <polygon points="0,164 55,114 285,114 340,164" fill="#9ca3af" />
      <polygon
        points="68,162 110,118 230,118 272,162"
        fill={floorFill}
        stroke="#ffffff"
        strokeWidth="3.5"
      />

      <rect x="120" y="114" width="38" height="6" rx="2" fill="#facc15" />
      <rect x="182" y="114" width="38" height="6" rx="2" fill="#facc15" />

      <text
        x="170"
        y="150"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="16"
        fontWeight="800"
        fontFamily="monospace"
        opacity="0.95"
      >
        {slot.slot_id}
      </text>

      <rect x="14" y="16" width="44" height="148" fill="#e2e8f0" />
      <rect x="14" y="122" width="44" height="24" fill="#facc15" />
      <path d="M14 146 L26 122 L34 122 L22 146 Z M34 146 L46 122 L54 122 L42 146 Z" fill="#1e293b" />
      <rect x="20" y="34" width="32" height="36" rx="5" fill="#2563eb" />
      <text x="36" y="50" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800" fontFamily="sans-serif">
        P
      </text>
      <text x="36" y="64" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="700" fontFamily="monospace">
        {slot.slot_id}
      </text>

      {slot.sensor.online && (
        <g stroke="#fde047" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.9">
          <line x1="224" y1="68" x2="218" y2="78" />
          <line x1="234" y1="70" x2="232" y2="82" />
          <line x1="244" y1="74" x2="246" y2="84" />
        </g>
      )}

      {isOcc && (
        <g>
          <ellipse cx="170" cy="144" rx="50" ry="9" fill="rgba(15,23,42,0.4)" />
          <path
            d="M126 132 Q132 104 152 100 L188 100 Q208 104 214 132 L212 142 Q212 146 206 146 L134 146 Q128 146 126 132 Z"
            fill="#2563eb"
          />
          <path d="M138 118 L148 104 L192 104 L202 118 Z" fill="#dbeafe" />
          <rect x="132" y="130" width="12" height="5" rx="2" fill="#fef08a" />
          <rect x="196" y="130" width="12" height="5" rx="2" fill="#fef08a" />
        </g>
      )}

      {isFault && (
        <>
          <rect x="92" y="76" width="156" height="24" rx="6" fill="rgba(185, 28, 28, 0.9)" />
          <text x="170" y="92" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            SENSOR OFFLINE
          </text>
        </>
      )}
    </svg>
  );
}

export default function SlotDetailsPanel({
  slot,
  user,
  onBackToMap,
  onSlotAction,
  busy,
}) {
  const [vehicleType, setVehicleType] = useState("Car");
  const [stayDuration, setStayDuration] = useState(30);

  if (!slot) return null;

  const isAdmin = user?.role === "admin";
  const statusText = slot.status.charAt(0).toUpperCase() + slot.status.slice(1);
  const statusBg =
    slot.status === "available"
      ? "#dcfce7"
      : slot.status === "occupied"
      ? "#fee2e2"
      : slot.status === "reserved"
      ? "#fef3c7"
      : "#fee2e2";
  const statusFg =
    slot.status === "available"
      ? "var(--avail-ink)"
      : slot.status === "occupied"
      ? "var(--occ-ink)"
      : slot.status === "reserved"
      ? "var(--res-ink)"
      : "#b91c1c";

  const handlePrimarySim = () => {
    if (slot.status === "available" || slot.status === "reserved") {
      onSlotAction(slot.slot_id, "occupy", {
        vehicle_type: vehicleType,
        stay_duration_min: stayDuration,
      });
    } else if (slot.status === "occupied") {
      onSlotAction(slot.slot_id, "vacate");
    } else if (isAdmin) {
      onSlotAction(slot.slot_id, "recover");
    }
  };

  return (
    <section className="phone-card" aria-label="Slot Details">
      <div>
        <div className="panel-top-nav">
          <button type="button" className="back-btn" onClick={onBackToMap} aria-label="Back to Slot Map">
            <ChevronLeft size={20} />
          </button>
          <span className="panel-brand-title">ParkGrid</span>
          <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-muted)" }}>
            {slot.slot_id}
          </span>
        </div>

        <h2 className="section-h2">Slot Details</h2>
        <p className="section-sub">View status, sensor, and run a simulation.</p>

        <div className="bay-preview-box">
          <BayPerspectivePreview slot={slot} />
        </div>

        <div className="detail-pills-row">
          <span className="detail-pill" style={{ background: statusBg, color: statusFg }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "currentColor",
              }}
            />
            {statusText}
          </span>

          <span className="detail-pill" style={{ background: "#eef2ff", color: "#3730a3" }}>
            <Layers size={13} /> {slot.deck_label}
          </span>

          <span
            className="detail-pill"
            style={{
              background: slot.sensor.online ? "#dcfce7" : "#fee2e2",
              color: slot.sensor.online ? "var(--avail-ink)" : "#b91c1c",
            }}
          >
            {slot.sensor.online ? <Wifi size={13} /> : <WifiOff size={13} />}
            {slot.sensor.online ? "Sensor Online" : "Sensor Offline"}
          </span>
        </div>

        <div className="telemetry-mini-bar">
          <span>
            {slot.sensor.online ? `${slot.sensor.distance_cm}cm` : "ERR"} / {slot.sensor.threshold_cm}cm
          </span>
          <span>{slot.sensor.rssi_dbm} dBm</span>
          <span>{slot.sensor.battery_pct}% batt</span>
        </div>
      </div>

      <div className="sim-box">
        <div style={{ fontWeight: 800, fontSize: "1.02rem" }}>Simulation</div>
        <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)", marginTop: 2 }}>
          Test an arrival to see how the slot updates.
        </div>

        <div className="sim-grid">
          <div>
            <label className="sim-label" htmlFor="sim-vehicle">
              Vehicle type
            </label>
            <select
              id="sim-vehicle"
              className="sim-select"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
            >
              <option value="Car">Car</option>
              <option value="SUV">SUV</option>
              <option value="EV">EV</option>
              <option value="Compact">Compact</option>
            </select>
          </div>

          <div>
            <label className="sim-label" htmlFor="sim-duration">
              Stay duration
            </label>
            <select
              id="sim-duration"
              className="sim-select"
              value={stayDuration}
              onChange={(e) => setStayDuration(Number(e.target.value))}
            >
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>1 hour</option>
              <option value={120}>2 hours</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          className="cta-primary cta-center"
          disabled={busy || (slot.status === "faulty" && !isAdmin)}
          onClick={handlePrimarySim}
        >
          {slot.status === "available" && (
            <>
              <Play size={16} /> Simulate Arrival
            </>
          )}
          {slot.status === "occupied" && (
            <>
              <CheckCircle2 size={16} /> Simulate Departure
            </>
          )}
          {slot.status === "reserved" && (
            <>
              <Car size={16} /> Check-in Vehicle
            </>
          )}
          {slot.status === "faulty" && (
            <>
              <RotateCcw size={16} /> {isAdmin ? "Recover Sensor" : "Admin Required"}
            </>
          )}
        </button>

        <div className="secondary-actions">
          {slot.status === "available" ? (
            <button
              type="button"
              className="btn-outline"
              disabled={busy}
              onClick={() =>
                onSlotAction(slot.slot_id, "reserve", {
                  reserved_for: user?.display_name || "Driver",
                })
              }
            >
              <Bookmark size={13} /> Reserve Bay
            </button>
          ) : slot.status === "reserved" ? (
            <button
              type="button"
              className="btn-outline"
              disabled={busy}
              onClick={() => onSlotAction(slot.slot_id, "release")}
            >
              <Clock size={13} /> Release Hold
            </button>
          ) : (
            <button
              type="button"
              className="btn-outline"
              disabled={busy}
              onClick={() => onSlotAction(slot.slot_id, "vacate")}
            >
              <CheckCircle2 size={13} /> Clear Slot
            </button>
          )}

          {isAdmin ? (
            slot.status !== "faulty" ? (
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() => onSlotAction(slot.slot_id, "fault")}
              >
                <AlertTriangle size={13} color="#dc2626" /> Inject Fault
              </button>
            ) : (
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() => onSlotAction(slot.slot_id, "recover")}
              >
                <RotateCcw size={13} /> Recalibrate
              </button>
            )
          ) : (
            <span className="btn-outline" style={{ opacity: 0.65, cursor: "default" }}>
              <ShieldAlert size={13} /> Admin Fault Only
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
