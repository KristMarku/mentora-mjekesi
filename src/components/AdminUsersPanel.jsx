import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import "../styles/Admin.css";

function errorText(error) {
  return error?.message || "Veprimi nuk u krye. Provo përsëri.";
}

function localDate(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function todayDate() {
  return localDate(new Date());
}

function generateAccessCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const characters = [];
  while (characters.length < 8) {
    const randomValues = new Uint8Array(16);
    crypto.getRandomValues(randomValues);
    for (const value of randomValues) {
      const limit = Math.floor(256 / alphabet.length) * alphabet.length;
      if (value < limit) characters.push(alphabet[value % alphabet.length]);
      if (characters.length === 8) break;
    }
  }
  return characters.join("");
}

export default function AdminUsersPanel({ onClose, isPage = false }) {
  const [activeTab, setActiveTab] = useState("control");
  const [userSearch, setUserSearch] = useState("");
  const [listFilter, setListFilter] = useState("all");
  const [users, setUsers] = useState([]);
  const [fields, setFields] = useState([]);
  const [grants, setGrants] = useState([]);
  const [presence, setPresence] = useState([]);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newFieldId, setNewFieldId] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const [credentials, setCredentials] = useState(null);
  const [resetCredentials, setResetCredentials] = useState(null);
  const [deletedUsername, setDeletedUsername] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  async function loadUsers() {
    const [usersResult, fieldsResult, grantsResult] = await Promise.all([
      supabase.from("profiles").select("id, email, username, is_admin, created_at").order("created_at", { ascending: false }),
      supabase.from("fields").select("id, title").order("sort_order"),
      supabase.from("user_field_access").select("user_id, field_id, expires_at"),
    ]);
    const failed = [usersResult, fieldsResult, grantsResult].find((result) => result.error);
    if (failed) setErrorMessage(errorText(failed.error));
    setUsers(usersResult.data ?? []);
    setFields(fieldsResult.data ?? []);
    setGrants(grantsResult.data ?? []);
    setIsLoading(false);
  }

  async function loadPresence() {
    const { data, error } = await supabase.from("user_presence").select("user_id, last_seen");
    if (error) {
      const missingPresenceTable = error.code === "42P01"
        || error.code === "PGRST205"
        || error.message?.includes("Could not find the table 'public.user_presence'");
      if (missingPresenceTable) {
        setPresence([]);
        return;
      }
      setErrorMessage(errorText(error));
      return;
    }
    setPresence(data ?? []);
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void loadUsers(); }, 0);
    return () => window.clearTimeout(initialLoad);
  }, []);

  useEffect(() => {
    if (activeTab !== "online") return undefined;
    const initialLoad = window.setTimeout(() => { void loadPresence(); }, 0);
    const interval = window.setInterval(loadPresence, 20_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [activeTab]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  async function callAdmin(action, payload = {}) {
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action, ...payload },
    });
    if (error) {
      let detail = error.message;
      try { detail = (await error.context.json()).error || detail; } catch { /* Keep the SDK message. */ }
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function createUser(event) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    setCredentials(null);
    try {
      const result = await callAdmin("create_user", { username: newUsername, password: newPassword, fieldId: newFieldId, expiresOn: newExpiry });
      setCredentials(result);
      setNewUsername("");
      setNewPassword("");
      setNewFieldId("");
      setMessage("Llogaria u krijua dhe aksesi u aktivizua.");
      await loadUsers();
    } catch (error) {
      setErrorMessage(errorText(error));
    }
  }

  function handleGenerateCode() {
    setNewPassword(generateAccessCode());
    setMessage("");
    setErrorMessage("");
  }

  async function deleteUser(account) {
    const confirmed = window.confirm(`A je i sigurt që dëshiron të fshish përdoruesin "${account.username}"? Ky veprim nuk mund të zhbëhet.`);
    if (!confirmed) return;
    setBusyUserId(account.id);
    setMessage("");
    setErrorMessage("");
    try {
      await callAdmin("delete_user", { userId: account.id });
      setDeletedUsername(account.username);
      setActiveTab("control");
      await loadUsers();
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setBusyUserId(null);
    }
  }

  async function copyCredentials(value = credentials) {
    if (!value?.username || !value?.password) {
      setErrorMessage("Kredencialet nuk u gjetën. Provo përsëri.");
      return;
    }
    await navigator.clipboard.writeText(`Username: ${value.username}\nFjalëkalimi: ${value.password}`);
    setMessage("Kredencialet u kopjuan.");
  }

  async function resetUserPassword(account) {
    const confirmed = window.confirm(`Te gjenerohet nje fjalekalim i ri per "${account.username}"? Fjalekalimi aktual nuk do te funksionoje me.`);
    if (!confirmed) return;
    const password = generateAccessCode();
    setBusyUserId(account.id);
    setMessage("");
    setErrorMessage("");
    setResetCredentials(null);
    try {
      await callAdmin("reset_password", { userId: account.id, password });
      setResetCredentials({ username: account.username, password });
      setMessage("Fjalekalimi i ri u krijua. Kopjoja perdoruesit.");
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setBusyUserId(null);
    }
  }

  const managedUsers = users.map((account) => {
    const userGrants = grants.filter((grant) => grant.user_id === account.id);
    const singleGrant = userGrants.length === 1 ? userGrants[0] : null;
    const assignedField = fields.find((field) => field.id === singleGrant?.field_id);
    const assignedFieldTitles = userGrants.map((grant) => fields.find((field) => field.id === grant.field_id)?.title).filter(Boolean);
    const packageSummary = assignedFieldTitles.length > 1 ? `Disa paketa: ${assignedFieldTitles.join(", ")}` : assignedFieldTitles[0] ?? "";
    const expiration = singleGrant?.expires_at ?? null;
    const expiryTime = expiration ? new Date(expiration).getTime() : null;
    const hasActiveAccess = userGrants.some((grant) => !grant.expires_at || new Date(grant.expires_at).getTime() > now);
    const isExpired = Boolean(userGrants.length > 0 && !hasActiveAccess);
    const isExpiringSoon = Boolean(hasActiveAccess && expiryTime !== null && expiryTime > now && expiryTime <= now + 7 * 24 * 60 * 60 * 1000);
    const status = account.is_admin ? "Administrator" : userGrants.length > 1 ? "Ka disa paketa - kontrollo" : !userGrants.length ? "Pa pakete" : isExpired ? "Aksesi ka skaduar" : isExpiringSoon ? "Skadon se shpejti" : "Aktiv";
    return { ...account, fieldId: singleGrant?.field_id ?? "", packageTitle: assignedField?.title ?? "", packageSummary, hasAccess: userGrants.length > 0, hasActiveAccess, expiration, isExpired, isExpiringSoon, status };
  });
  const visibleUsers = managedUsers.filter((account) => {
    const matchesSearch = (account.username ?? "").toLocaleLowerCase().includes(userSearch.trim().toLocaleLowerCase());
    const matchesFilter = listFilter === "all"
      || (listFilter === "active" && account.hasActiveAccess)
      || (listFilter === "expiring" && account.isExpiringSoon)
      || (listFilter === "expired" && account.isExpired)
      || grants.some((grant) => grant.user_id === account.id && grant.field_id === listFilter);
    return matchesSearch && matchesFilter;
  });
  const studyFieldOrder = ["pranimi", "licenca", "specializimi", "stomatologji", "farmaci", "veterineri"];
  const orderedStudyFields = [...fields].sort((first, second) => studyFieldOrder.indexOf(first.id) - studyFieldOrder.indexOf(second.id));
  const presenceByUser = new Map(presence.map((entry) => [entry.user_id, entry.last_seen]));
  const onlineUsers = users.filter((account) => {
    const lastSeen = presenceByUser.get(account.id);
    return !account.is_admin && lastSeen && new Date(lastSeen).getTime() >= now - 90_000;
  });

  return (
    <div className={`adminOverlay ${isPage ? "adminOverlay--page" : ""}`} onMouseDown={(event) => !isPage && event.target === event.currentTarget && onClose()}>
      <section className="adminPanel" role="dialog" aria-modal="true" aria-labelledby="adminTitle">
        <header className="adminHeader">
          <div><p className="adminEyebrow">MENTORA · ADMIN</p><h2 id="adminTitle">Kontrollo përdoruesit</h2></div>
          <button className="adminClose" type="button" onClick={onClose} aria-label={isPage ? "Dil nga llogaria" : "Mbyll"}>{isPage ? "Dil" : "×"}</button>
        </header>
        <p className="adminDescription">Krijo llogari, zgjidh paketën e blerë dhe cakto datën e fundit të aksesit.</p>

        <div className="adminTabs" role="tablist" aria-label="Menaxhimi i përdoruesve">
          <button type="button" role="tab" aria-selected={activeTab === "add"} onClick={() => setActiveTab("add")}>Shto përdorues</button>
          <button type="button" role="tab" aria-selected={activeTab === "control"} onClick={() => setActiveTab("control")}>Kontrollo përdoruesit</button>
          <button type="button" role="tab" aria-selected={activeTab === "all"} onClick={() => setActiveTab("all")}>Tabela e përdoruesve</button>
          <button type="button" role="tab" aria-selected={activeTab === "online"} onClick={() => setActiveTab("online")}>Online ({onlineUsers.length})</button>
        </div>

        {activeTab === "add" && <>
        <form className="adminCreateForm" onSubmit={createUser}>
          <label>Username<input type="text" required minLength={3} maxLength={32} pattern="[a-zA-Z0-9._-]+" value={newUsername} onChange={(event) => setNewUsername(event.target.value)} placeholder="username" /></label>
          <label>Paketa e blerë<select required value={newFieldId} onChange={(event) => setNewFieldId(event.target.value)}><option value="">Zgjidh paketën</option><optgroup label="Mjekësia e Përgjithshme">{fields.filter((field) => ["pranimi", "licenca", "specializimi"].includes(field.id)).map((field) => <option key={field.id} value={field.id}>{field.title}</option>)}</optgroup><optgroup label="Fusha të tjera">{fields.filter((field) => ["stomatologji", "farmaci", "veterineri"].includes(field.id)).map((field) => <option key={field.id} value={field.id}>{field.title}</option>)}</optgroup></select></label>
          <label>Kodi i hyrjes<div className="adminCodeGroup"><input type="text" readOnly required minLength={8} maxLength={8} pattern="[A-Za-z0-9]{8}" value={newPassword} placeholder="Gjenero kodin" /><button className="adminGenerateCodeButton" type="button" onClick={handleGenerateCode}>Gjenero</button></div></label>
          <label>Akses deri më<input type="date" required min={todayDate()} value={newExpiry} onChange={(event) => setNewExpiry(event.target.value)} /></label>
          <button type="submit" disabled={!newFieldId || !newExpiry || newPassword.length < 8}>Krijo llogarinë</button>
        </form>

        {credentials && (
          <div className="adminCredentials" role="status">
            <strong>Kredencialet për t’ia dërguar përdoruesit</strong>
            <span>Username: {credentials.username}</span>
            <span>Fjalëkalimi: {credentials.password}</span>
            <button type="button" onClick={() => copyCredentials()}>Kopjo kredencialet</button>
          </div>
        )}
        </>}
        {message && <p className="adminMessage" role="status">{message}</p>}
        {errorMessage && <p className="quizMessage" role="alert">{errorMessage}</p>}
        {activeTab === "control" && resetCredentials && <div className="adminCredentials" role="status">
          <strong>Kredencialet e reja per perdoruesin</strong>
          <span>Username: {resetCredentials.username}</span>
          <span>Fjalekalimi i ri: {resetCredentials.password}</span>
          <div className="adminCredentialActions">
            <button type="button" onClick={() => copyCredentials(resetCredentials)}>Kopjo kredencialet</button>
            <button type="button" className="adminCredentialClose" onClick={() => setResetCredentials(null)}>Mbyll</button>
          </div>
        </div>}

        {activeTab === "control" && <>
        <h3 className="adminListTitle">Përdoruesit ekzistues</h3>
        <div className="adminUserFilters">
          <input type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Kërko username…" aria-label="Kërko sipas username-it" />
          <div className="adminFilterChips" role="group" aria-label="Filtro përdoruesit">
            <button type="button" className={listFilter === "all" ? "isSelected" : ""} onClick={() => setListFilter("all")}>Të gjithë</button>
            {orderedStudyFields.map((field) => <button type="button" key={field.id} className={listFilter === field.id ? "isSelected" : ""} onClick={() => setListFilter(field.id)}>{field.title}</button>)}
            <button type="button" className={listFilter === "active" ? "isSelected" : ""} onClick={() => setListFilter("active")}>Aktivë</button>
            <button type="button" className={listFilter === "expiring" ? "isSelected" : ""} onClick={() => setListFilter("expiring")}>Skadojnë së shpejti</button>
            <button type="button" className={listFilter === "expired" ? "isSelected" : ""} onClick={() => setListFilter("expired")}>Të skaduar</button>
          </div>
        </div>
        {isLoading ? <p>Duke ngarkuar përdoruesit…</p> : (
          <div className="adminUsers">
            {visibleUsers.map((account) => {
              return (
                <article className="adminUser adminManagedUser" key={account.id}>
                  <div className="adminUserInfo">
                    <strong>{account.username || "Username mungon"}</strong>
                    <span>{account.status}</span>
                    {!account.is_admin && <span>{account.packageSummary ? `${account.packageSummary}${account.expiration ? ` - akses deri ${localDate(account.expiration)}` : ""}` : "Pa pakete te caktuar"}</span>}
                  </div>
                  {account.is_admin ? <span className="adminRoleBadge">Admin</span> : <div className="adminUserControls">
                    <button type="button" disabled={busyUserId === account.id} onClick={() => resetUserPassword(account)}>Gjenero fjalëkalim të ri</button>
                    <button className="adminDeleteButton" type="button" disabled={busyUserId === account.id} onClick={() => deleteUser(account)}>Fshi përdoruesin</button>
                  </div>}
                </article>
              );
            })}
            {visibleUsers.length === 0 && <p>Nuk u gjet asnjë përdorues që përputhet me kërkimin dhe filtrin.</p>}
          </div>
        )}
        </>}

        {activeTab === "all" && <>
          <h3 className="adminListTitle">Tabela e të gjithë përdoruesve</h3>
          {isLoading ? <p>Duke ngarkuar përdoruesit…</p> : (
            <div className="adminTableWrap">
              <table className="adminUserTable">
                <thead><tr><th>Username</th><th>Aksesi</th><th>Roli</th><th>Krijuar më</th></tr></thead>
                <tbody>{users.map((account) => {
                  const userGrants = grants.filter((grant) => grant.user_id === account.id);
                  const packageTitle = userGrants.length === 1 ? fields.find((field) => field.id === userGrants[0].field_id)?.title : null;
                  const expiration = userGrants.length === 1 ? userGrants[0].expires_at : null;
                  const expired = expiration && new Date(expiration).getTime() < now;
                  const status = account.is_admin ? "Administrator" : userGrants.length > 1 ? "Disa paketa - rishiko" : !userGrants.length ? "Pa pakete" : `${packageTitle}${expired ? " - skaduar" : expiration ? ` - deri me ${localDate(expiration)}` : " - pa afat"}`;
                  return <tr key={account.id}><td>{account.username || "—"}</td><td>{status}</td><td>{account.is_admin ? "Admin" : "Përdorues"}</td><td>{localDate(account.created_at)}</td></tr>;
                })}</tbody>
              </table>
              {users.length === 0 && <p>Nuk ka ende përdorues.</p>}
            </div>
          )}
        </>}

        {activeTab === "online" && <>
          <h3 className="adminListTitle">Perdorues online</h3>
          <p className="adminDescription">Shfaqen perdoruesit me aktivitet ne 90 sekondat e fundit. Lista rifreskohet automatikisht.</p>
          {isLoading ? <p>Duke ngarkuar perdoruesit...</p> : (() => {
            return <>
              <p className={`adminOnlineCount ${onlineUsers.length === 0 ? "isEmpty" : ""}`}>{onlineUsers.length} users online</p>
              {onlineUsers.length > 0 && <div className="adminUsers">
                {onlineUsers.map((account) => <article className="adminUser" key={account.id}>
                  <div className="adminUserInfo"><strong>{account.username || "Username mungon"}</strong><span className="adminOnlineLabel">Online tani</span></div>
                  <span>{new Intl.DateTimeFormat("sq-AL", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(presenceByUser.get(account.id)))}</span>
                </article>)}
              </div>}
            </>;
          })()}
        </>}
      </section>
      {deletedUsername && (
        <div className="adminDeleteSuccessOverlay">
          <section className="adminDeleteSuccess" role="alertdialog" aria-modal="true" aria-labelledby="deletedUserTitle">
            <div className="adminDeleteSuccessIcon" aria-hidden="true">✓</div>
            <h2 id="deletedUserTitle">Përdoruesi u fshi</h2>
            <p>Llogaria <strong>{deletedUsername}</strong> u fshi me sukses.</p>
            <button type="button" onClick={() => setDeletedUsername("")}>Kthehu te kontrolli</button>
          </section>
        </div>
      )}
    </div>
  );
}
