import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogOut, RefreshCw, ShieldCheck, User } from "lucide-react";
import HomePanel from "./components/HomePanel.jsx";
import LoginScreen from "./components/LoginScreen.jsx";
import SlotDetailsPanel from "./components/SlotDetailsPanel.jsx";
import SlotMapPanel from "./components/SlotMapPanel.jsx";

const AUTH_STORAGE_KEY = "parkgrid_auth_session";

function readStoredSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authSession, setAuthSession] = useState(readStoredSession);
  const [authError, setAuthError] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [snapshot, setSnapshot] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [homeTab, setHomeTab] = useState("home");
  const [selectedFloor, setSelectedFloor] = useState(1);
  const [selectedSlotId, setSelectedSlotId] = useState("A03");
  const [mobileView, setMobileView] = useState("home");

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const slotMapRef = useRef(null);

  const handleLogin = useCallback(async (username, password) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.detail || "Invalid credentials");
      } else {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
        setAuthSession(data);
        setHomeTab("home");
        setError(null);
      }
    } catch (err) {
      setAuthError(err.message || "Login request failed");
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    const token = authSession?.token;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuthSession(null);
    setAuthError(null);
    setError(null);
    if (token) {
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { "X-Auth-Token": token },
      }).catch(() => {});
    }
  }, [authSession]);

  const handleSwitchRole = useCallback(
    async (targetRole) => {
      const creds =
        targetRole === "admin"
          ? ["admin", "admin123"]
          : ["user", "user123"];
      await handleLogin(creds[0], creds[1]);
    },
    [handleLogin]
  );

  // Verify stored token on mount
  useEffect(() => {
    if (!authSession?.token) return;
    fetch("/api/auth/me", {
      headers: { "X-Auth-Token": authSession.token },
    })
      .then((res) => {
        if (!res.ok) {
          localStorage.removeItem(AUTH_STORAGE_KEY);
          setAuthSession(null);
        }
      })
      .catch(() => {});
  }, [authSession?.token]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/parking/state");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err.message || "Unable to reach ParkGrid telemetry API");
    }
  }, []);

  useEffect(() => {
    if (!authSession) return;
    fetchSnapshot();

    let unmounted = false;
    const connectWs = () => {
      if (unmounted) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws/telemetry`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) {
          setConnected(true);
          setError(null);
        }
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setSnapshot(data);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          setConnected(false);
          reconnectTimerRef.current = setTimeout(connectWs, 2000);
        }
      };

      ws.onerror = () => ws.close();
    };

    connectWs();

    const heartbeat = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send("ping");
      }
    }, 15000);

    return () => {
      unmounted = true;
      clearInterval(heartbeat);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [authSession, fetchSnapshot]);

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "X-Auth-Token": authSession?.token || "",
    }),
    [authSession?.token]
  );

  const handleSlotAction = useCallback(
    async (slotId, action, extra = {}) => {
      setBusy(true);
      try {
        const res = await fetch(`/api/slots/${slotId}/action`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ action, ...extra }),
        });
        const data = await res.json();
        if (res.status === 401) {
          handleLogout();
          return;
        }
        if (!res.ok) {
          setError(data.detail || "Action failed");
        } else {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
    },
    [authHeaders, handleLogout]
  );

  const handleUpdateConfig = useCallback(
    async (patch) => {
      try {
        const res = await fetch("/api/simulation/config", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        if (res.status === 401) {
          handleLogout();
          return;
        }
        if (!res.ok) {
          setError(data.detail || "Config update failed");
        } else {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        setError(err.message);
      }
    },
    [authHeaders, handleLogout]
  );

  const handleRunScenario = useCallback(
    async (scenario) => {
      setBusy(true);
      try {
        const res = await fetch("/api/simulation/scenario", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ scenario }),
        });
        const data = await res.json();
        if (res.status === 401) {
          handleLogout();
          return;
        }
        if (!res.ok) {
          setError(data.detail || "Scenario failed");
        } else {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
    },
    [authHeaders, handleLogout]
  );

  const handleSelectFloor = useCallback(
    (floor) => {
      setSelectedFloor(floor);
      if (snapshot) {
        const firstOnFloor = snapshot.slots.find((s) => s.floor === floor);
        if (firstOnFloor) setSelectedSlotId(firstOnFloor.slot_id);
      }
    },
    [snapshot]
  );

  const handleSelectSlot = useCallback(
    (slotId) => {
      setSelectedSlotId(slotId);
      setMobileView("details");
      if (snapshot) {
        const found = snapshot.slots.find((s) => s.slot_id === slotId);
        if (found) setSelectedFloor(found.floor);
      }
    },
    [snapshot]
  );

  const handleViewSlots = useCallback(() => {
    setHomeTab("map");
    setMobileView("map");
    if (slotMapRef.current) {
      slotMapRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, []);

  const levelSummary = useMemo(() => {
    if (!snapshot) return null;
    return snapshot.summary.zones.find((z) => z.floor === selectedFloor) || null;
  }, [snapshot, selectedFloor]);

  const selectedSlot = useMemo(() => {
    if (!snapshot) return null;
    return snapshot.slots.find((s) => s.slot_id === selectedSlotId) || snapshot.slots[0] || null;
  }, [snapshot, selectedSlotId]);

  if (!authSession) {
    return <LoginScreen onLogin={handleLogin} busy={authBusy} error={authError} />;
  }

  if (!snapshot) {
    return (
      <div className="parkgrid-stage">
        <div
          className="phone-card"
          style={{
            maxWidth: 420,
            margin: "0 auto",
            minHeight: 280,
            justifyContent: "center",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <h2 style={{ marginTop: 0 }}>Connecting to ParkGrid...</h2>
          <p style={{ color: "var(--ink-secondary)", fontSize: "0.86rem" }}>
            {error ? `Error: ${error}` : "Loading live sensor telemetry"}
          </p>
          <button
            type="button"
            className="cta-primary cta-center"
            style={{ maxWidth: 200 }}
            onClick={fetchSnapshot}
          >
            <RefreshCw size={15} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = authSession.user.role === "admin";

  return (
    <main className="parkgrid-stage">
      <div className="session-bar">
        <div className="session-user">
          <span className={`role-pill ${isAdmin ? "admin" : "user"}`}>
            {isAdmin ? <ShieldCheck size={12} /> : <User size={12} />}
            {isAdmin ? "ADMIN" : "USER"}
          </span>
          <span style={{ fontWeight: 600 }}>{authSession.user.display_name}</span>
          <span className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-muted)" }}>
            @{authSession.user.username}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: "5px 10px" }}
            disabled={authBusy}
            onClick={() => handleSwitchRole(isAdmin ? "user" : "admin")}
          >
            Switch to {isAdmin ? "User" : "Admin"}
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: "5px 10px" }}
            onClick={handleLogout}
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" style={{ textAlign: "center" }}>
          {error}
        </div>
      )}

      <div className="cards-trio">
        <div className={mobileView !== "home" ? "mobile-hidden" : ""}>
          <HomePanel
            activeTab={homeTab}
            onSelectTab={setHomeTab}
            slots={snapshot.slots}
            summary={snapshot.summary}
            levelSummary={levelSummary}
            selectedFloor={selectedFloor}
            selectedSlotId={selectedSlot?.slot_id}
            events={snapshot.events}
            config={snapshot.config}
            connected={connected}
            user={authSession.user}
            onViewSlots={handleViewSlots}
            onSelectSlot={handleSelectSlot}
            onSelectFloor={handleSelectFloor}
            onUpdateConfig={handleUpdateConfig}
            onRunScenario={handleRunScenario}
            onSwitchRole={handleSwitchRole}
            onLogout={handleLogout}
            busy={busy}
          />
        </div>

        <div ref={slotMapRef} className={mobileView !== "map" ? "mobile-hidden" : ""}>
          <SlotMapPanel
            slots={snapshot.slots}
            selectedFloor={selectedFloor}
            onSelectFloor={handleSelectFloor}
            selectedSlotId={selectedSlot?.slot_id}
            onSelectSlot={handleSelectSlot}
            onBackHome={() => {
              setHomeTab("home");
              setMobileView("home");
            }}
            running={snapshot.config.running}
          />
        </div>

        <div className={mobileView !== "details" ? "mobile-hidden" : ""}>
          <SlotDetailsPanel
            slot={selectedSlot}
            user={authSession.user}
            onBackToMap={() => setMobileView("map")}
            onSlotAction={handleSlotAction}
            busy={busy}
          />
        </div>
      </div>
    </main>
  );
}
