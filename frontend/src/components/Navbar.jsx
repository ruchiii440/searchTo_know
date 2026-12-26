import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { BrandMark, CloseIcon, MenuIcon } from "./Icons";

export default function Navbar({ user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span>Search To Know</span>
        </Link>

        <div className="navbar-center">
          <nav aria-label="Main navigation" className="navbar-links">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Home
            </NavLink>
            <NavLink
              to="/search"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Search
            </NavLink>
            <NavLink
              to="/flashcards"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Flashcards
            </NavLink>
            <NavLink
              to="/quiz"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Quiz
            </NavLink>
            <NavLink
              to="/spin"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Get a Random Topic
            </NavLink>
            <NavLink
              to="/progress"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              My Progress
            </NavLink>
            <NavLink
              to="/help"
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              Help
            </NavLink>
          </nav>
        </div>

        <div className="navbar-right">
          {user ? (
            <div className="nav-user">
              <span className="nav-user-name">Hi, {user.name}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={onLogout}
              >
                Log out
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-secondary btn-compact">
              Log in
            </Link>
          )}
        </div>

        {/* Mobile bar: three-bar menu button next to Get a Random Topic */}
        <div className="navbar-mobile-actions">
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          <NavLink
            to="/spin"
            onClick={closeMenu}
            className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
          >
            Random Topic
          </NavLink>
        </div>
      </div>

      {menuOpen && (
        <nav aria-label="Mobile navigation" className="mobile-drawer fade-rise">
          <NavLink
            to="/"
            end
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Home
          </NavLink>
          <NavLink
            to="/search"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Search
          </NavLink>
          <NavLink
            to="/flashcards"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Flashcards
          </NavLink>
          <NavLink
            to="/quiz"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Quiz
          </NavLink>
          <NavLink
            to="/spin"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Get a Random Topic
          </NavLink>
          <NavLink
            to="/progress"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            My Progress
          </NavLink>
          <NavLink
            to="/help"
            onClick={closeMenu}
            className={({ isActive }) => `mobile-link${isActive ? " is-active" : ""}`}
          >
            Help
          </NavLink>
          <div className="mobile-auth">
            {user ? (
              <>
                <span className="nav-user-name">Signed in as {user.name}</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    onLogout();
                    closeMenu();
                  }}
                >
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login" className="btn btn-secondary" onClick={closeMenu}>
                Log in
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
