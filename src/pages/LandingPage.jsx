import "../styles/LandingPage.css";
import UserMenu from "../components/UserMenu";

const fields = [
  { id: "pranimi", title: "Pranimi në Fakultetin e Mjekësisë", tone: "violet", available: true },
  { id: "licenca", title: "Provimi i Licencës", tone: "blue", available: true },
  { id: "specializimi", title: "Provimet e Specializimit", tone: "rose", available: true },
  { id: "stomatologji", title: "Stomatologjia", tone: "amber", available: true },
  { id: "farmaci", title: "Farmacia", tone: "violet", available: true },
  { id: "veterineri", title: "Veterinaria", tone: "rose", available: true },
];
const fieldGroups = [
  { id: "general-medicine", title: "Mjekësia e Përgjithshme", fields: fields.slice(0, 3) },
  { id: "other-fields", title: "Fusha të tjera", fields: fields.slice(3) },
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
        {fieldGroups.map((group) => (
          <section className="landingFieldGroup" key={group.id} aria-labelledby={`${group.id}-title`}>
            <h2 id={`${group.id}-title`}>{group.title}</h2>
            <div className="landingFields">
              {group.fields.map((field) => (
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
          </section>
        ))}
        {!hasActivePackage && <a className="landingPackageButton" href="https://ig.me/m/mentora.edu.al.2">
          KËRKO PAKETËN E PLOTË
        </a>}
      </section>
    </main>
  );
}
