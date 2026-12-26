import { Link } from "react-router-dom";
import { BrandMark } from "./Icons";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Link to="/" className="footer-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span>Search To Know</span>
        </Link>
        <nav aria-label="Footer navigation" className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/search">Search</Link>
          <Link to="/spin">Random Topic</Link>
          <Link to="/flashcards">Flashcards</Link>
          <Link to="/quiz">Quiz</Link>
          <Link to="/progress">My Progress</Link>
          <Link to="/help">Help</Link>
          <Link to="/login">Log in</Link>
        </nav>
      </div>
    </footer>
  );
}
