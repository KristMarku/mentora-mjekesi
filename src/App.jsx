import { useEffect, useState } from "react";
import Home from "./pages/Home";
import LandingPage from "./pages/LandingPage";
import AdminUsersPanel from "./components/AdminUsersPanel";
import SignInModal from "./components/SignInModal";
import ResultsDashboard from "./pages/ResultsDashboard";
import { loadFieldStructure } from "./data/fieldStructures";
import { supabase } from "./lib/supabaseClient";

function App() {
  const [selectedField, setSelectedField] = useState(null);
  const [initialNodeType, setInitialNodeType] = useState(null);
  const [structureState, setStructureState] = useState({ key: null, data: null, error: "" });
  const [session, setSession] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSignInOpen, setIsSignInOpen] = useState(false);
  const [isResultsDashboardOpen, setIsResultsDashboardOpen] = useState(false);
  const [profileState, setProfileState] = useState(null);
  const [theme, setTheme] = useState(
    () => window.localStorage.getItem("mentora-theme") ?? "dark",
  );

  useEffect(() => {
    let isMounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (isMounted) {
        setSession(data.session);
        setIsAuthReady(true);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setIsAuthReady(true);
      if (event === "SIGNED_IN") setIsSignInOpen(false);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem("mentora-theme", theme);
  }, [theme]);

  const user = session?.user ?? null;
  const structureKey = selectedField ? `${selectedField}:${user?.id ?? "guest"}` : null;

  useEffect(() => {
    if (!selectedField || !structureKey) return undefined;

    let isCurrent = true;
    loadFieldStructure(selectedField, { includeTrial: true })
      .then((data) => isCurrent && setStructureState({ key: structureKey, data, error: "" }))
      .catch((error) => isCurrent && setStructureState({ key: structureKey, data: null, error: error.message || "Fusha nuk u ngarkua." }));

    return () => { isCurrent = false; };
  }, [selectedField, structureKey]);

  useEffect(() => {
    if (!user) return undefined;

    let isCurrent = true;
    Promise.all([
      supabase.from("profiles").select("is_admin, username").eq("id", user.id).maybeSingle(),
      supabase.from("user_field_access").select("field_id, expires_at").eq("user_id", user.id),
    ]).then(([profileResult, accessResult]) => {
      if (!isCurrent) return;
      const username = profileResult.data?.username || user.user_metadata?.username || user.email?.split("@")[0] || "user";
      const accessFields = (accessResult.data ?? [])
        .filter((item) => !item.expires_at || new Date(item.expires_at).getTime() > Date.now())
        .map((item) => item.field_id);
      setProfileState({ userId: user.id, isAdmin: Boolean(profileResult.data?.is_admin), username, accessFields });
    });

    return () => { isCurrent = false; };
  }, [user]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return undefined;

    const heartbeat = () => {
      supabase.rpc("heartbeat_presence").then(({ error }) => {
        if (error) console.warn("Presence heartbeat failed:", error.message);
      });
    };
    heartbeat();
    const interval = window.setInterval(heartbeat, 30_000);
    window.addEventListener("focus", heartbeat);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", heartbeat);
    };
  }, [user?.id]);

  const currentProfile = profileState?.userId === user?.id ? profileState : null;
  const isAdminReady = !user || currentProfile !== null;
  const isAdmin = currentProfile?.isAdmin ?? false;
  const username = currentProfile?.username ?? "";
  const accessFields = currentProfile?.accessFields ?? [];
  const structure = structureState.key === structureKey ? structureState.data : null;
  const structureError = structureState.key === structureKey ? structureState.error : "";
  const hasFullAccess = Boolean(isAdmin || accessFields.includes(selectedField));

  async function signOut() {
    setIsResultsDashboardOpen(false);
    await supabase.auth.signOut();
    setSelectedField(null);
  }

  function openField(fieldId) {
    setInitialNodeType(null);
    setSelectedField(fieldId);
  }

  return (
    <div className="appShell" data-theme={theme}>
      {(selectedField || isResultsDashboardOpen || (user && isAdmin)) && (
      <button
        className="themeToggle"
        type="button"
        aria-label={`Aktivizo modalitetin ${theme === "light" ? "e errët" : "e çelët"}`}
        aria-pressed={theme === "dark"}
        onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
      >
        <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
      </button>
      )}

      {!isAuthReady || (user && !isAdminReady) ? (
        <main className="appStatus">Mentora</main>
      ) : user && isAdmin ? (
        <AdminUsersPanel onClose={signOut} isPage />
      ) : isResultsDashboardOpen ? (
        <ResultsDashboard onBack={() => setIsResultsDashboardOpen(false)} />
      ) : selectedField && structure ? (
        <Home
          key={`${selectedField}:${user?.id ?? "guest"}:${initialNodeType ?? "field"}`}
          structure={structure}
          initialNodeType={initialNodeType}
          user={user}
          username={username}
          hasFullAccess={hasFullAccess}
          onSignIn={() => setIsSignInOpen(true)}
          onSignOut={signOut}
          onOpenResults={() => setIsResultsDashboardOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((current) => current === "light" ? "dark" : "light")}
          onChangeField={() => { setSelectedField(null); setInitialNodeType(null); }}
        />
      ) : selectedField && structureError ? (
        <main className="appStatus"><p>{structureError}</p><button onClick={() => setSelectedField(null)}>Kthehu te fushat</button></main>
      ) : selectedField ? (
        <main className="appStatus">Duke ngarkuar fushën…</main>
      ) : (
        <LandingPage
          onSelectField={openField}
          onSignIn={() => setIsSignInOpen(true)}
          isAuthenticated={Boolean(user)}
          hasActivePackage={accessFields.length > 0}
          username={username}
          onSignOut={signOut}
          onOpenResults={() => setIsResultsDashboardOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((current) => current === "light" ? "dark" : "light")}
        />
      )}

      {isSignInOpen && <SignInModal onClose={() => setIsSignInOpen(false)} />}
    </div>
  );
}

export default App;
