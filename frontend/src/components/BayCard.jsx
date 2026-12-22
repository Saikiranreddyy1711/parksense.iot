import React from "react";
import { AlertTriangle, Bookmark, Radio, Zap } from "lucide-react";

function TopDownCar({ isEv }) {
  const body = isEv ? "#3b82f6" : "#64748b";
  const roof = isEv ? "#1d4ed8" : "#334155";
  const glass = isEv ? "#dbeafe" : "#e2e8f0";
  const glow = isEv ? "rgba(37, 99, 235, 0.16)" : "rgba(100, 116, 139, 0.12)";

  return (
    <svg width="42" height="78" viewBox="0 0 46 86" aria-hidden="true">
      <ellipse cx="23" cy="43" rx="19" ry="37" fill={glow} />
      {/* Side mirrors */}
      <rect x="4" y="25" width="4" height="7" rx="1.5" fill={roof} />
      <rect x="38" y="25" width="4" height="7" rx="1.5" fill={roof} />
      {/* Car body */}
      <rect x="7" y="6" width="32" height="74" rx="11" fill={body} />
      {/* Headlights */}
      <rect x="11" y="7" width="6" height="3" rx="1.5" fill="#fef08a" />
      <rect x="29" y="7" width="6" height="3" rx="1.5" fill="#fef08a" />
      {/* Windshield & cabin */}
      <rect x="11" y="20" width="24" height="44" rx="7" fill={roof} />
      <path d="M13 24 Q23 18 33 24 L31 35 L15 35 Z" fill={glass} opacity="0.9" />
      <path d="M15 53 L31 53 L32 61 Q23 64 14 61 Z" fill={glass} opacity="0.7" />
      {/* Taillights */}
      <rect x="12" y="76" width="6" height="2.5" rx="1" fill="#fca5a5" />
      <rect x="28" y="76" width="6" height="2.5" rx="1" fill="#fca5a5" />
    </svg>
  );
}

export function formatStay(iso) {
  if (!iso) return "—";
  const mins = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const BayCard = React.memo(function BayCard({ slot, isSelected, onSelect }) {
  const isEvActive = slot.status === "occupied" && slot.slot_type === "ev";

  const stateClass = isEvActive
    ? "state-ev-active"
    : `state-${slot.status}`;

  const pillClass = isEvActive
    ? "pill-ev-active"
    : `pill-${slot.status}`;

  const pillText = isEvActive
    ? "EV ACTIVE"
    : slot.status === "faulty"
    ? "ALERT"
    : slot.status.toUpperCase();

  return (
    <button
      type="button"
      onClick={() => onSelect(slot.slot_id)}
      className={`bay-card ${stateClass} ${isSelected ? "selected" : ""}`}
      title={`${slot.slot_id} · ${pillText} · ${slot.sensor.distance_cm} cm`}
    >
      <div className="bay-card-top">
        <span className="bay-code">{slot.slot_id}</span>
        <span className={`bay-pill ${pillClass}`}>{pillText}</span>
      </div>

      <div className="bay-visual">
        {slot.status === "occupied" && <TopDownCar isEv={isEvActive} />}
        {slot.status === "available" && (
          <div className="radar-halo">
            <Radio size={20} />
          </div>
        )}
        {slot.status === "reserved" && (
          <div
            className="radar-halo"
            style={{
              background: "radial-gradient(circle, rgba(245, 158, 11, 0.2), rgba(245, 158, 11, 0.04))",
              borderColor: "var(--res-border)",
              color: "var(--res)",
            }}
          >
            <Bookmark size={20} />
          </div>
        )}
        {slot.status === "faulty" && (
          <div
            className="radar-halo"
            style={{
              background: "rgba(239, 68, 68, 0.12)",
              borderColor: "#fca5a5",
              color: "#dc2626",
            }}
          >
            <AlertTriangle size={20} />
          </div>
        )}
      </div>

      <div className="bay-meta">
        <div className="bay-sensor-line">
          <span>
            {slot.status === "occupied"
              ? `${Math.round(slot.sensor.distance_cm)}cm LOCK`
              : slot.status === "reserved"
              ? "RESERVE HOLD"
              : slot.status === "faulty"
              ? "NO HEARTBEAT"
              : "BEAM CLEAR"}
          </span>
          {slot.slot_type === "ev" && <Zap size={11} color="var(--brand-blue)" />}
        </div>

        <div className="bay-vehicle-line">
          <span className="bay-vehicle-name">
            {slot.status === "occupied"
              ? slot.vehicle_model || slot.vehicle_plate
              : slot.status === "reserved"
              ? slot.reserved_for
              : slot.status === "faulty"
              ? slot.sensor.sensor_id
              : "Ready for entry"}
          </span>
          <span className="bay-duration">
            {slot.status === "occupied" ? formatStay(slot.occupied_since) : "—"}
          </span>
        </div>
      </div>
    </button>
  );
});

export default BayCard;
