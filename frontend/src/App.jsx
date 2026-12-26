import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import "./App.css";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import SpinPage from "./pages/SpinPage";
import FlashcardsPage from "./pages/FlashcardsPage";
import QuizPage from "./pages/QuizPage";
import ProgressPage from "./pages/ProgressPage";
import HelpPage from "./pages/HelpPage";
import LoginPage from "./pages/LoginPage";

function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("stk_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  function handleAuth(loggedInUser) {
    setUser(loggedInUser);
    localStorage.setItem("stk_user", JSON.stringify(loggedInUser));
  }

  function handleLogout() {
    setUser(null);
    localStorage.removeItem("stk_user");
  }

  // Show only the login page until the user signs in
  if (!user) {
    return <LoginPage onAuth={handleAuth} />;
  }

  return (
    <div className="app-shell">
      <Navbar user={user} onLogout={handleLogout} />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<HomePage user={user} />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/spin" element={<SpinPage />} />
          <Route path="/flashcards" element={<FlashcardsPage />} />
          <Route path="/quiz" element={<QuizPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<HomePage user={user} />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default App;