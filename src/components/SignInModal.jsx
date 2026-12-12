import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import "../styles/Auth.css";

export default function SignInModal({ onClose }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase.functions.invoke("username-signin", {
        body: { username, password },
      });
      if (error) throw error;
      const { error: sessionError } = await supabase.auth.setSession(data);
      if (sessionError) throw sessionError;
      onClose();
    } catch {
      setErrorMessage("Username ose fjalëkalimi nuk është i saktë.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="signInOverlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="signInModal" role="dialog" aria-modal="true" aria-labelledby="signInTitle">
        <button className="signInClose" type="button" aria-label="Mbyll" onClick={onClose}>×</button>
        <h2 id="signInTitle">Sign in</h2>
        <form onSubmit={handleSubmit}>
          <label htmlFor="signInUsername">Username</label>
          <input id="signInUsername" type="text" autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} />
          <label htmlFor="signInPassword">Fjalëkalimi</label>
          <input id="signInPassword" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          {errorMessage && <p className="signInError" role="alert">{errorMessage}</p>}
          <button className="authSubmit" type="submit" disabled={isSubmitting}>{isSubmitting ? "Duke hyrë…" : "Sign in"}</button>
        </form>
      </section>
    </div>
  );
}
