import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import "../styles/Auth.css";

const isAlbanian = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("sq");
const copy = {
  heading: isAlbanian ? "Hyr ose regjistrohu" : "Sign in or register",
  signupDescription: isAlbanian
    ? "Regjistrohu për të praktikuar kapitullin falas në secilën fushë."
    : "Register to practice one free chapter in each field.",
  signinDescription: isAlbanian ? "Hyr në llogarinë tënde për të vazhduar." : "Sign in to continue to your account.",
  signinTitle: isAlbanian ? "Hyr" : "Sign in",
  signupTitle: isAlbanian ? "Regjistrohu" : "Register",
  email: "Email",
  password: isAlbanian ? "Fjalëkalimi" : "Password",
  createAccount: isAlbanian ? "Krijo llogarinë" : "Create account",
  checkingEmail: isAlbanian ? "Kontrollo email-in dhe konfirmo llogarinë për t'u regjistruar." : "Check your email to confirm your account.",
  continue: isAlbanian ? "Duke vazhduar…" : "Please wait…",
  actionError: isAlbanian ? "Veprimi nuk u krye. Provo përsëri." : "Something went wrong. Please try again.",
};

function AuthDialog({ initialMode = "signin" }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    setErrorMessage("");

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;

        if (data.session) {
          setMessage("Llogaria u krijua me sukses.");
        } else {
          setMessage(copy.checkingEmail);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      setErrorMessage(error.message || copy.actionError);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className={`authDialog authInline ${isExpanded ? "isExpanded" : ""}`} aria-labelledby="authTitle">
      <div className="authQuickActions">
        <button className="authQuickButton" type="button" aria-pressed={mode === "signin"} onClick={() => { setMode("signin"); setIsExpanded(true); }}>Sign in</button>
        <button className="authQuickButton" type="button" aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setIsExpanded(true); }}>Register</button>
      </div>
      <div className="authPanelContent">
        <h2 id="authTitle">{mode === "signup" ? copy.signupTitle : copy.signinTitle}</h2>

        <div className="authTabs" role="tablist" aria-label={copy.heading}>
          <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => setMode("signin")}>Sign in</button>
          <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => setMode("signup")}>Register</button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="authEmail">{copy.email}</label>
          <input id="authEmail" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="authPassword">{copy.password}</label>
          <input id="authPassword" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} />
          {message && <p className="authMessage" role="status">{message}</p>}
          {errorMessage && <p className="quizMessage" role="alert">{errorMessage}</p>}
          <button className="authSubmit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? copy.continue : mode === "signup" ? copy.createAccount : "Sign in"}
          </button>
        </form>
      </div>
    </section>
  );
}

export default AuthDialog;
