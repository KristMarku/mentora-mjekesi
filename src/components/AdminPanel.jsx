import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import "../styles/Admin.css";

function AdminPanel({ onClose }) {
  const [users, setUsers] = useState([]);
  const [fields, setFields] = useState([]);
  const [grants, setGrants] = useState([]);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState(null);

  async function loadAccessData() {
    const [profilesResult, fieldsResult, grantsResult] = await Promise.all([
      supabase.from("profiles").select("id, email, created_at").order("created_at", { ascending: false }),
      supabase.from("fields").select("id, title").order("sort_order"),
      supabase.from("user_field_access").select("user_id, field_id"),
    ]);

    const failedResult = [profilesResult, fieldsResult, grantsResult].find((result) => result.error);
    if (failedResult) setErrorMessage(failedResult.error.message);
    setUsers(profilesResult.data ?? []);
    setFields(fieldsResult.data ?? []);
    setGrants(grantsResult.data ?? []);
    setIsLoading(false);
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void loadAccessData(); }, 0);
    return () => window.clearTimeout(initialLoad);
  }, []);

  async function grantAllFields(userId) {
    setBusyUserId(userId);
    setMessage("");
    setErrorMessage("");
    const existingFieldIds = grants.filter((grant) => grant.user_id === userId).map((grant) => grant.field_id);
    const missingGrants = fields
      .filter((field) => !existingFieldIds.includes(field.id))
      .map((field) => ({ user_id: userId, field_id: field.id }));

    if (missingGrants.length) {
      const { error } = await supabase.from("user_field_access").insert(missingGrants);
      if (error) setErrorMessage(error.message);
      else setMessage("Aksesi i plotë u dha.");
    } else {
      setMessage("Ky përdorues ka tashmë akses të plotë.");
    }

    await loadAccessData();
    setBusyUserId(null);
  }

  async function revokeAllFields(userId) {
    setBusyUserId(userId);
    setMessage("");
    setErrorMessage("");
    const { error } = await supabase.from("user_field_access").delete().eq("user_id", userId);
    if (error) setErrorMessage(error.message);
    else setMessage("Aksesi i plotë u hoq.");
    await loadAccessData();
    setBusyUserId(null);
  }

  return (
    <div className="adminOverlay">
      <section className="adminPanel" role="dialog" aria-modal="true" aria-labelledby="adminTitle">
        <header className="adminHeader">
          <div><p className="adminEyebrow">MENTORA · ADMIN</p><h2 id="adminTitle">Menaxho aksesin</h2></div>
          <button className="adminClose" type="button" onClick={onClose} aria-label="Mbyll">×</button>
        </header>
        <p className="adminDescription">Jep ose hiq aksesin e plotë në të gjitha fushat. Llogaritë falas ruajnë kapitullin falas në secilën fushë.</p>
        {message && <p className="adminMessage" role="status">{message}</p>}
        {errorMessage && <p className="quizMessage" role="alert">{errorMessage}</p>}
        {isLoading ? <p>Duke ngarkuar llogaritë…</p> : (
          <div className="adminUsers">
            {users.map((account) => {
              const hasAllFields = fields.length > 0 && fields.every((field) =>
                grants.some((grant) => grant.user_id === account.id && grant.field_id === field.id),
              );

              return (
                <article className="adminUser" key={account.id}>
                  <div className="adminUserInfo">
                    <strong>{account.email || "Email i panjohur"}</strong>
                    <span>{hasAllFields ? "Akses i plotë" : "Llogari falas"}</span>
                  </div>
                  {hasAllFields ? (
                    <button type="button" disabled={busyUserId === account.id} onClick={() => revokeAllFields(account.id)}>Hiq aksesin</button>
                  ) : (
                    <button type="button" disabled={busyUserId === account.id} onClick={() => grantAllFields(account.id)}>Jep akses të plotë</button>
                  )}
                </article>
              );
            })}
            {users.length === 0 && <p>Nuk ka ende llogari të regjistruara.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminPanel;
