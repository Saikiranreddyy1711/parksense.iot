import React, { useState } from "react";
import { Lock, LogIn, ShieldCheck, User, UserCheck } from "lucide-react";

export default function LoginScreen({ onLogin, busy, error }) {
  const [username, setUsername] = useState("user");
  const [password, setPassword] = useState("user123");

  const handleSubmit = (e) => {
    e.preventDefault();
    onLogin(username, password);
  };

  return (
    <main className="parkgrid-stage">
      <div className="login-card">
        <div className="hero-banner" style={{ paddingBottom: 18 }}>
          <div className="hero-top" style={{ marginBottom: 10 }}>
            <div className="brand-lockup">
              <div className="logo-p-white">P</div>
              <span className="brand-word">ParkGrid</span>
            </div>
            <span className="live-mesh-pill-light">IoT ACCESS</span>
          </div>
          <h1 className="hero-h1" style={{ fontSize: "1.55rem" }}>
            Smart Parking Login
          </h1>
          <p className="hero-p" style={{ marginBottom: 0 }}>
            Sign in as a Driver (User) or Facility Operator (Admin) to manage bays in real time.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {error && <div className="auth-error">{error}</div>}

          <div className="form-group">
            <label className="sim-label" htmlFor="login-username">
              Username
            </label>
            <div className="input-icon-wrap">
              <User size={15} color="var(--ink-muted)" />
              <input
                id="login-username"
                type="text"
                className="text-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin or user"
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="sim-label" htmlFor="login-password">
              Password
            </label>
            <div className="input-icon-wrap">
              <Lock size={15} color="var(--ink-muted)" />
              <input
                id="login-password"
                type="password"
                className="text-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
            </div>
          </div>

          <button type="submit" className="cta-primary cta-center" disabled={busy}>
            <LogIn size={16} />
            {busy ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="demo-accounts">
          <div className="demo-heading">Quick Demo Login</div>
          <div className="demo-grid">
            <button
              type="button"
              className="demo-role-btn user"
              disabled={busy}
              onClick={() => onLogin("user", "user123")}
            >
              <UserCheck size={16} />
              <div>
                <div className="demo-role-title">User / Driver</div>
                <div className="demo-role-creds mono">user / user123</div>
              </div>
            </button>

            <button
              type="button"
              className="demo-role-btn admin"
              disabled={busy}
              onClick={() => onLogin("admin", "admin123")}
            >
              <ShieldCheck size={16} />
              <div>
                <div className="demo-role-title">Admin Operator</div>
                <div className="demo-role-creds mono">admin / admin123</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
