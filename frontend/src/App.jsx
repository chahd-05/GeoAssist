import { useState } from "react";

import LoginForm from "./features/auth/LoginForm";
import ClientDashboard from "./features/client/ClientDashboard";
import InterventionForm from "./features/interventions/InterventionForm";

import {
  loginApi,
  getMySitesApi,
  createInterventionApi,
} from "./services/api";

import "./App.css";

function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);

  const [sites, setSites] = useState([]);
  const [sitesLoading, setSitesLoading] = useState(false);
  const [sitesError, setSitesError] = useState("");

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [interventionLoading, setInterventionLoading] = useState(false);
  const [interventionError, setInterventionError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadSites(accessToken) {
    setSitesLoading(true);
    setSitesError("");

    try {
      const response = await getMySitesApi(accessToken);
      setSites(response.data.sites);
    } catch (error) {
      setSitesError(error.message);
    } finally {
      setSitesLoading(false);
    }
  }

  async function handleLogin(credentials) {
    setLoginLoading(true);
    setLoginError("");

    try {
      const response = await loginApi(credentials);
      const { token: accessToken, user: loggedUser } = response.data;

      setToken(accessToken);
      setUser(loggedUser);

      await loadSites(accessToken);
    } catch (error) {
      setLoginError(error.message);
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleCreateIntervention(intervention) {
    setInterventionLoading(true);
    setInterventionError("");
    setSuccess("");

    try {
      const response = await createInterventionApi(token, intervention);

      setSuccess(response.message || "Signalement envoyé avec succès.");
    } catch (error) {
      setInterventionError(error.message);
    } finally {
      setInterventionLoading(false);
    }
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setSites([]);
    setSitesError("");
    setInterventionError("");
    setSuccess("");
  }

  if (!user) {
    return (
      <main className="page">
        <LoginForm
          onSubmit={handleLogin}
          loading={loginLoading}
          error={loginError}
        />
      </main>
    );
  }

  return (
    <ClientDashboard user={user} onLogout={handleLogout}>
      {sitesLoading && <p>Chargement des sites...</p>}

      {sitesError && (
        <div className="error-message" role="alert">
          <p>{sitesError}</p>
          <button type="button" onClick={() => loadSites(token)}>
            Réessayer
          </button>
        </div>
      )}

      {!sitesLoading && !sitesError && (
        <InterventionForm
          sites={sites}
          onSubmit={handleCreateIntervention}
          loading={interventionLoading}
          error={interventionError}
          success={success}
        />
      )}
    </ClientDashboard>
  );
}

export default App;
