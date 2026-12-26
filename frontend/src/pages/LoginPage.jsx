import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowIcon, BrandMark } from "../components/Icons";
import { loginUser, registerUser } from "../api";

export default function LoginPage({ onAuth }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const isRegister = mode === "register";

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (isRegister && !name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      const user = isRegister
        ? await registerUser({ name: name.trim(), email: trimmedEmail, password })
        : await loginUser({ email: trimmedEmail, password });
      onAuth?.(user);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-ambient" aria-hidden="true">
        <div className="login-orb orb-a" />
        <div className="login-orb orb-b" />
        <svg className="login-arcs" viewBox="0 0 600 600" fill="none">
          <circle cx="300" cy="300" r="210" stroke="currentColor" strokeWidth="1" opacity="0.2" />
          <circle cx="300" cy="300" r="270" stroke="currentColor" strokeWidth="1" opacity="0.12" />
        </svg>
      </div>

      <section className="glass-card login-box fade-rise" aria-label="Sign in">
        <div className="login-header">
          <span className="login-mark">
            <BrandMark />
          </span>
          <h1 className="login-title">Search To Know</h1>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Account mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={`auth-tab${!isRegister ? " is-active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={`auth-tab${isRegister ? " is-active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && (
            <div className="field-group">
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                className="search-input"
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              className="search-input"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="field-group">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="search-input"
              type="password"
              placeholder={isRegister ? "At least 6 characters" : "Password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </div>

          {error && <p className="error-message">{error}</p>}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={loading}
          >
            <span>
              {loading
                ? isRegister
                  ? "Creating..."
                  : "Logging in..."
                : isRegister
                ? "Create account"
                : "Log in"}
            </span>
            {!loading && (
              <span className="btn-arrow">
                <ArrowIcon />
              </span>
            )}
          </button>
        </form>
      </section>
    </main>
  );
}
