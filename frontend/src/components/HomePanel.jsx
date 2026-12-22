import React from "react";
import {
  BarChart2,
  Bell,
  Car,
  ChevronRight,
  Compass,
  Flame,
  Home,
  LogOut,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";

function HeroGateIllustration() {
  return (
    <svg viewBox="0 0 360 156" width="100%" height="148" aria-hidden="true">
      <defs>
        <linearGradient id="skyFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <rect width="360" height="156" fill="url(#skyFade)" />
      <circle cx="52" cy="88" r="28" fill="#4ade80" opacity="0.85" />
      <circle cx="82" cy="96" r="22" fill="#22c55e" opacity="0.9" />
      <circle cx="26" cy="100" r="20" fill="#16a34a" opacity="0.85" />
      <rect x="0" y="114" width="360" height="42" fill="#cbd5e1" />
      <rect x="0" y="118" width="360" height="38" fill="#64748b" />
      <line x1="0" y1="138" x2="360" y2="138" stroke="#e2e8f0" strokeWidth="2.5" strokeDasharray="16 14" />

      <rect x="242" y="34" width="118" height="84" rx="10" fill="#f8fafc" />
      <rect x="242" y="34" width="118" height="16" rx="6" fill="#e2e8f0" />
      <rect x="262" y="58" width="50" height="34" rx="6" fill="#1e3a8a" />
      <text x="287" y="81" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800" fontFamily="sans-serif">
        P
      </text>

      <rect x="234" y="86" width="18" height="32" rx="4" fill="#facc15" />
      <g transform="rotate(-12 240 94)">
        <rect x="172" y="90" width="68" height="7" rx="3.5" fill="#ffffff" />
        <rect x="180" y="90" width="12" height="7" fill="#ef4444" />
        <rect x="204" y="90" width="12" height="7" fill="#ef4444" />
        <rect x="224" y="90" width="10" height="7" fill="#ef4444" />
      </g>

      <ellipse cx="145" cy="134" rx="68" ry="10" fill="rgba(15, 23, 42, 0.35)" />
      <path d="M88 112 Q96 80 128 76 L166 76 Q194 78 206 100 L212 118 Q212 128 202 128 L92 128 Q82 126 88 112 Z" fill="#1d4ed8" />
      <path d="M108 82 Q128 76 162 78 L180 96 L102 96 Z" fill="#dbeafe" />
      <rect x="148" y="106" width="24" height="12" rx="4" fill="#eff6ff" opacity="0.9" />
      <ellipse cx="102" cy="112" rx="7" ry="4" fill="#fef08a" />
      <ellipse cx="186" cy="112" rx="7" ry="4" fill="#fef08a" />
      <circle cx="110" cy="128" r="11" fill="#0f172a" />
      <circle cx="110" cy="128" r="5.5" fill="#94a3b8" />
      <circle cx="190" cy="128" r="11" fill="#0f172a" />
      <circle cx="190" cy="128" r="5.5" fill="#94a3b8" />
    </svg>
  );
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return "";
  }
}

export default function HomePanel({
  activeTab,
  onSelectTab,
  slots,
  summary,
  levelSummary,
  selectedFloor,
  selectedSlotId,
  events,
  config,
  connected,
  user,
  onViewSlots,
  onSelectSlot,
  onSelectFloor,
  onUpdateConfig,
  onRunScenario,
  onSwitchRole,
  onLogout,
  busy,
}) {
  const isAdmin = user?.role === "admin";

  const handleFindNearest = () => {
    const firstAvailable = slots.find((s) => s.status === "available");
    if (firstAvailable) {
      onSelectSlot(firstAvailable.slot_id);
    }
  };

  return (
    <section className="phone-card" aria-label="ParkGrid Home">
      {activeTab === "map" ? (
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div className="panel-top-nav" style={{ marginBottom: 6 }}>
            <span className="panel-brand-title">Facility Map</span>
            <span className="live-dot-badge">{summary.available_slots} FREE</span>
          </div>
          <p className="section-sub">All 3 levels at a glance. Click any bay to inspect.</p>

          <button
            type="button"
            className="cta-primary cta-center"
            style={{ marginBottom: 12, padding: "10px 14px", fontSize: "0.86rem" }}
            onClick={handleFindNearest}
          >
            <Compass size={16} /> Find Nearest Available Slot
          </button>

          <div className="subview-scroll">
            {[1, 2, 3].map((floor) => {
              const z = summary.zones.find((item) => item.floor === floor);
              const floorSlots = slots
                .filter((s) => s.floor === floor)
                .sort((a, b) => a.slot_id.localeCompare(b.slot_id));

              return (
                <div
                  key={floor}
                  className={`mini-level-card ${selectedFloor === floor ? "active" : ""}`}
                >
                  <div
                    className="mini-level-head"
                    onClick={() => onSelectFloor(floor)}
                  >
                    <strong>Level {floor}</strong>
                    <span className="mono" style={{ fontSize: "0.72rem", color: "var(--avail-ink)" }}>
                      {z ? `${z.available}/${z.total} free` : ""}
                    </span>
                  </div>

                  <div className="mini-bay-grid">
                    {floorSlots.map((slot) => (
                      <button
                        key={slot.slot_id}
                        type="button"
                        onClick={() => onSelectSlot(slot.slot_id)}
                        className={`mini-bay-chip ${slot.status} ${
                          selectedSlotId === slot.slot_id ? "selected" : ""
                        }`}
                        title={`${slot.slot_id} · ${slot.status}`}
                      >
                        {slot.slot_id}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === "activity" ? (
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div className="panel-top-nav" style={{ marginBottom: 6 }}>
            <span className="panel-brand-title">IoT Activity Stream</span>
            <span className="live-dot-badge">
              {connected ? "● LIVE" : "OFFLINE"}
            </span>
          </div>
          <p className="section-sub">Real-time ultrasonic &amp; MQTT bay events.</p>

          <div className="subview-scroll">
            {events.map((evt) => (
              <div
                key={evt.event_id}
                className="activity-item"
                onClick={() => evt.slot_id !== "SYSTEM" && onSelectSlot(evt.slot_id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong className="mono" style={{ fontSize: "0.78rem", color: "var(--blue-primary)" }}>
                    {evt.slot_id === "SYSTEM" ? "GATEWAY" : evt.slot_id}
                  </strong>
                  <span className="mono" style={{ fontSize: "0.68rem", color: "var(--ink-muted)" }}>
                    {formatTime(evt.timestamp)}
                  </span>
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--ink-secondary)", marginTop: 3 }}>
                  {evt.message}
                </div>
                <div className="mono" style={{ fontSize: "0.64rem", color: "var(--ink-muted)", marginTop: 3 }}>
                  {evt.topic}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === "profile" ? (
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div className="panel-top-nav" style={{ marginBottom: 6 }}>
            <span className="panel-brand-title">Account &amp; Profile</span>
            <span className={`role-pill ${isAdmin ? "admin" : "user"}`}>
              {isAdmin ? "ADMIN" : "USER"}
            </span>
          </div>
          <p className="section-sub">Manage your login session and facility controls.</p>

          <div className="subview-scroll">
            <div className="profile-card">
              <div className={`profile-avatar ${isAdmin ? "admin" : "user"}`}>
                {isAdmin ? <ShieldCheck size={20} /> : <User size={20} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>{user?.display_name}</div>
                <div style={{ fontSize: "0.74rem", color: "var(--ink-muted)" }}>{user?.email}</div>
                <div style={{ fontSize: "0.7rem", marginTop: 3, color: "var(--ink-secondary)" }}>
                  {isAdmin
                    ? "Full IoT mesh, fault & simulation privileges"
                    : "Driver access: view bays, reserve & simulate stay"}
                </div>
              </div>
            </div>

            <div className="secondary-actions" style={{ marginTop: 0, marginBottom: 6 }}>
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() => onSwitchRole(isAdmin ? "user" : "admin")}
              >
                Switch to {isAdmin ? "User" : "Admin"}
              </button>
              <button type="button" className="btn-outline" onClick={onLogout}>
                <LogOut size={13} /> Sign Out
              </button>
            </div>

            {isAdmin ? (
              <div className="sim-box">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>Admin Mesh Controls</span>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: "5px 9px" }}
                    onClick={() => onUpdateConfig({ running: !config.running })}
                  >
                    {config.running ? (
                      <>
                        <Pause size={12} /> Pause
                      </>
                    ) : (
                      <>
                        <Play size={12} /> Resume
                      </>
                    )}
                  </button>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <label className="sim-label" htmlFor="profile-select">
                    Traffic Profile
                  </label>
                  <select
                    id="profile-select"
                    className="sim-select"
                    value={config.profile}
                    onChange={(e) => onUpdateConfig({ profile: e.target.value })}
                  >
                    <option value="balanced">Balanced Flow</option>
                    <option value="morning_rush">Morning Rush</option>
                    <option value="evening_exit">Evening Exit</option>
                    <option value="night_quiet">Night Quiet</option>
                  </select>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", fontWeight: 600 }}>
                    <span>Tick Speed</span>
                    <span className="mono">{(config.tick_interval_ms / 1000).toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={5000}
                    step={250}
                    value={config.tick_interval_ms}
                    onChange={(e) => onUpdateConfig({ tick_interval_ms: Number(e.target.value) })}
                  />
                </div>

                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", fontWeight: 600 }}>
                    <span>Arrival Rate</span>
                    <span className="mono">{Math.round(config.arrival_rate * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={config.arrival_rate}
                    onChange={(e) => onUpdateConfig({ arrival_rate: Number(e.target.value) })}
                  />
                </div>

                <div className="secondary-actions" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn-outline"
                    disabled={busy}
                    onClick={() => onRunScenario("rush_hour")}
                  >
                    <Flame size={13} color="var(--occ-ink)" /> Rush Burst
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    disabled={busy}
                    onClick={() => onRunScenario("clear_lot")}
                  >
                    <Trash2 size={13} /> Clear Lot
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ gridColumn: "1 / -1" }}
                    disabled={busy}
                    onClick={() => onRunScenario("reset")}
                  >
                    <RotateCcw size={13} /> Reset Demo Facility
                  </button>
                </div>
              </div>
            ) : (
              <div className="sim-box">
                <div style={{ fontWeight: 700, fontSize: "0.82rem", marginBottom: 6 }}>
                  Driver Overview
                </div>
                <div style={{ fontSize: "0.76rem", color: "var(--ink-secondary)", lineHeight: 1.45 }}>
                  <div>&bull; Available facility bays: <strong>{summary.available_slots}/{summary.total_slots}</strong></div>
                  <div>&bull; EV bays ready: <strong>{summary.ev_available}/{summary.ev_total}</strong></div>
                  <div>&bull; Sensor mesh health: <strong>{summary.mesh_health_pct}%</strong></div>
                  <div style={{ marginTop: 8, color: "var(--ink-muted)", fontSize: "0.72rem" }}>
                    Need hardware fault injection or traffic rate controls? Click <strong>Switch to Admin</strong> above.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div>
          <div className="hero-banner">
            <div>
              <div className="hero-top">
                <div className="brand-lockup">
                  <div className="logo-p-white">P</div>
                  <span className="brand-word">ParkGrid</span>
                </div>
                <button
                  type="button"
                  className="bell-btn"
                  onClick={() => onSelectTab("activity")}
                  aria-label="Open activity notifications"
                >
                  <Bell size={16} />
                  {events.length > 0 && <span className="bell-dot" />}
                </button>
              </div>
              <h1 className="hero-h1">Smart Parking</h1>
              <p className="hero-p">
                Find, view, and manage parking slots in real time.
              </p>
            </div>
            <div className="hero-scene">
              <HeroGateIllustration />
            </div>
          </div>

          <div className="home-kpi-pair">
            <div className="home-stat-card avail">
              <div className="stat-icon-pill avail">P</div>
              <div>
                <div className="stat-label">Available</div>
                <div className="stat-val">{levelSummary ? levelSummary.available : summary.available_slots}</div>
                <div style={{ fontSize: "0.68rem", color: "var(--ink-muted)" }}>
                  Total: {summary.available_slots}/{summary.total_slots}
                </div>
              </div>
            </div>

            <div className="home-stat-card occ">
              <div className="stat-icon-pill occ">
                <Car size={19} />
              </div>
              <div>
                <div className="stat-label">Occupied</div>
                <div className="stat-val">{levelSummary ? levelSummary.occupied : summary.occupied_slots}</div>
                <div style={{ fontSize: "0.68rem", color: "var(--ink-muted)" }}>
                  {summary.occupancy_pct}% full
                </div>
              </div>
            </div>
          </div>

          <button type="button" className="cta-primary" onClick={onViewSlots}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
              <MapPin size={18} />
              View Slots
            </span>
            <ChevronRight size={19} />
          </button>
        </div>
      )}

      <nav className="bottom-nav" aria-label="Panel navigation">
        <button
          type="button"
          className={`nav-tab ${activeTab === "home" ? "active" : ""}`}
          onClick={() => onSelectTab("home")}
        >
          <Home size={18} />
          Home
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "map" ? "active" : ""}`}
          onClick={() => onSelectTab("map")}
        >
          <MapPin size={18} />
          Map
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "activity" ? "active" : ""}`}
          onClick={() => onSelectTab("activity")}
        >
          <BarChart2 size={18} />
          Activity
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "profile" ? "active" : ""}`}
          onClick={() => onSelectTab("profile")}
        >
          <User size={18} />
          Profile
        </button>
      </nav>
    </section>
  );
}
