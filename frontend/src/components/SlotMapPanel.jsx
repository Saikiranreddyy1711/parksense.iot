import React, { useMemo } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, Zap } from "lucide-react";

const COLOR_PALETTE = {
  white: { body: "#f8fafc", stroke: "#cbd5e1", cabin: "#334155" },
  red: { body: "#dc2626", stroke: "#991b1b", cabin: "#450a0a" },
  blue: { body: "#2563eb", stroke: "#1d4ed8", cabin: "#1e3a8a" },
  silver: { body: "#94a3b8", stroke: "#64748b", cabin: "#1e293b" },
  amber: { body: "#f59e0b", stroke: "#d97706", cabin: "#78350f" },
  slate: { body: "#475569", stroke: "#334155", cabin: "#0f172a" },
};

function HorizontalCar({ color = "blue", facingRight = true }) {
  const pal = COLOR_PALETTE[color] || COLOR_PALETTE.blue;
  return (
    <svg
      width="56"
      height="32"
      viewBox="0 0 64 36"
      style={{ transform: facingRight ? "none" : "scaleX(-1)" }}
      aria-hidden="true"
    >
      <rect x="4" y="5" width="54" height="26" rx="9" fill={pal.body} stroke={pal.stroke} strokeWidth="1.5" />
      <rect x="16" y="8" width="26" height="20" rx="5" fill={pal.cabin} />
      <path d="M36 9 L44 11 L44 25 L36 27 Z" fill="#e2e8f0" opacity="0.88" />
      <path d="M17 11 L23 10 L23 26 L17 25 Z" fill="#cbd5e1" opacity="0.65" />
      <rect x="54" y="8" width="3" height="5" rx="1" fill="#fef08a" />
      <rect x="54" y="23" width="3" height="5" rx="1" fill="#fef08a" />
    </svg>
  );
}

const BayTile = React.memo(function BayTile({ slot, isSelected, onSelect, side }) {
  const isOccupied = slot.status === "occupied";

  return (
    <button
      type="button"
      onClick={() => onSelect(slot.slot_id)}
      className={`bay-tile ${slot.status} ${isSelected ? "selected" : ""}`}
      title={`${slot.slot_id} · ${slot.status.toUpperCase()} (${slot.sensor.distance_cm}cm)`}
    >
      {side === "left" ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {isOccupied ? (
              <HorizontalCar color={slot.vehicle_color} facingRight={true} />
            ) : slot.slot_type === "ev" ? (
              <Zap size={14} color="var(--blue-primary)" />
            ) : null}
          </div>
          <span className="bay-code">{slot.slot_id}</span>
        </>
      ) : (
        <>
          <span className="bay-code">{slot.slot_id}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {isOccupied ? (
              <HorizontalCar color={slot.vehicle_color} facingRight={false} />
            ) : slot.slot_type === "ev" ? (
              <Zap size={14} color="var(--blue-primary)" />
            ) : null}
          </div>
        </>
      )}
    </button>
  );
});

export default function SlotMapPanel({
  slots,
  selectedFloor,
  onSelectFloor,
  selectedSlotId,
  onSelectSlot,
  onBackHome,
  running,
}) {
  const levelSlots = useMemo(
    () =>
      slots
        .filter((s) => s.floor === selectedFloor)
        .sort((a, b) => a.slot_id.localeCompare(b.slot_id)),
    [slots, selectedFloor]
  );

  const leftCol = levelSlots.slice(0, 6);
  const rightCol = levelSlots.slice(6, 12);

  const availCount = levelSlots.filter((s) => s.status === "available").length;
  const occCount = levelSlots.filter((s) => s.status === "occupied").length;

  const selectedSlot = useMemo(
    () => slots.find((s) => s.slot_id === selectedSlotId) || levelSlots[0],
    [slots, selectedSlotId, levelSlots]
  );

  const statusLabel = selectedSlot
    ? selectedSlot.status.charAt(0).toUpperCase() + selectedSlot.status.slice(1)
    : "Available";

  return (
    <section className="phone-card" aria-label="Slot Map">
      <div>
        <div className="panel-top-nav">
          <button type="button" className="back-btn" onClick={onBackHome} aria-label="Back to Home">
            <ChevronLeft size={20} />
          </button>
          <span className="panel-brand-title">ParkGrid</span>
          <span className="live-dot-badge">{running ? "● LIVE" : "PAUSED"}</span>
        </div>

        <h2 className="section-h2">Slot Map</h2>
        <p className="section-sub">Real-time bay status and availability.</p>

        <div className="level-pills" role="tablist" aria-label="Parking levels">
          {[1, 2, 3].map((lvl) => (
            <button
              key={lvl}
              type="button"
              role="tab"
              aria-selected={selectedFloor === lvl}
              className={`level-pill ${selectedFloor === lvl ? "active" : ""}`}
              onClick={() => onSelectFloor(lvl)}
            >
              Level {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="lot-canvas">
        <div className="bay-column">
          {leftCol.map((slot) => (
            <BayTile
              key={slot.slot_id}
              slot={slot}
              isSelected={selectedSlot?.slot_id === slot.slot_id}
              onSelect={onSelectSlot}
              side="left"
            />
          ))}
        </div>

        <div className="road-aisle" aria-hidden="true">
          <ArrowUp size={15} color="#ffffff" />
          <div className="road-dashes" />
          <ArrowDown size={15} color="#ffffff" />
        </div>

        <div className="bay-column">
          {rightCol.map((slot) => (
            <BayTile
              key={slot.slot_id}
              slot={slot}
              isSelected={selectedSlot?.slot_id === slot.slot_id}
              onSelect={onSelectSlot}
              side="right"
            />
          ))}
        </div>
      </div>

      {selectedSlot && (
        <div>
          <div className="selected-summary">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                className="stat-icon-pill avail"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  fontSize: "1rem",
                  background:
                    selectedSlot.status === "occupied"
                      ? "#fee2e2"
                      : selectedSlot.status === "reserved"
                      ? "#fef3c7"
                      : "#dcfce7",
                  color:
                    selectedSlot.status === "occupied"
                      ? "var(--occ-ink)"
                      : selectedSlot.status === "reserved"
                      ? "var(--res-ink)"
                      : "var(--avail-ink)",
                }}
              >
                P
              </div>
              <div>
                <div className="mono" style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                  {selectedSlot.slot_id}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                  {selectedSlot.status === "available"
                    ? "Empty slot (selected)"
                    : selectedSlot.status === "occupied"
                    ? `${selectedSlot.vehicle_type || "Car"} · ${selectedSlot.vehicle_plate}`
                    : selectedSlot.status === "reserved"
                    ? `Reserved · ${selectedSlot.reserved_for}`
                    : "Sensor offline"}
                </div>
              </div>
            </div>
            <span className={`status-chip ${selectedSlot.status}`}>{statusLabel}</span>
          </div>

          <div className="map-legend">
            <span>
              <span className="legend-swatch" style={{ background: "var(--avail-fill)" }} />
              Available ({availCount})
            </span>
            <span>
              <span className="legend-swatch" style={{ background: "var(--occ-fill)" }} />
              Occupied ({occCount})
            </span>
            <span>
              <span
                className="legend-swatch"
                style={{ background: "#ffffff", border: "2px solid var(--blue-primary)" }}
              />
              Selected
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
