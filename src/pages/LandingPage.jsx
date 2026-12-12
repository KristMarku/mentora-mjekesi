import "../styles/LandingPage.css";
import UserMenu from "../components/UserMenu";

const fields = [
  { id: "pranimi", title: "Pranimi në Fakultetin e Mjekësisë", tone: "violet", available: true },
  { id: "licenca", title: "Provimi i Licencës", tone: "blue", available: true },
  { id: "specializimi", title: "Provimet e Specializimit", tone: "rose", available: true },
];

export default function LandingPage({ onSelectField, onSignIn, isAuthenticated, hasActivePackage, username, onSignOut, onOpenResults, theme, onToggleTheme }) {
  return (
    <main className="landingPage">
      <header className="landingHeader">
        <a className="landingBrand" href="#home" aria-label="Mentora, faqja kryesore">mentora<span>.</span></a>
        <div className="landingHeaderActions">
          <button
            className="landingThemeToggle"
            type="button"
            aria-label={`Aktivizo modalitetin ${theme === "light" ? "e errët" : "e çelët"}`}
            aria-pressed={theme === "dark"}
            onClick={onToggleTheme}
          >
            <span aria-hidden="true">{theme === "light" ? "\u263E" : "\u2600"}</span>
          </button>
          {isAuthenticated ? (
            <UserMenu username={username} onOpenResults={onOpenResults} onSignOut={onSignOut} />
          ) : (
            <button className="landingSignInButton" type="button" onClick={onSignIn}>Hyr</button>
          )}
        </div>
      </header>
      <section className="landingContent" aria-labelledby="landing-title">
        <h1 id="landing-title">Zgjidh provimin që po përgatit</h1>
        <div className="landingFields">
          {fields.map((field) => (
            <button
              className={`landingField landingField--${field.tone}`}
              key={field.id}
              onClick={() => onSelectField(field.id)}
              disabled={!field.available}
              type="button"
            >
              <span>{field.title}</span>
              {!field.available && <small>Së shpejti</small>}
            </button>
          ))}
        </div>
        {!hasActivePackage && <a className="landingPackageButton" href="https://ig.me/m/mentora.edu.al.2">
          KËRKO PAKETËN E PLOTË
        </a>}
      </section>
    </main>
  );
}
