import { useState } from "react";
import LoginForm from "./features/auth/LoginForm";
import ClientDashboard from "./features/client/ClientDashboard";
import ClientStatistics from "./features/client/ClientStatistics";
import TechnicianDashboard from "./features/technician/TechnicianDashboard";
import InterventionForm from "./features/interventions/InterventionForm";
import InterventionList from "./features/interventions/InterventionList";
import {
  loginApi,
  getMySitesApi,
  createInterventionApi,
  getMyInterventionsApi,
} from "./services/api";
import "./App.css";

function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);

  const [sites, setSites] = useState([]);
  const [sitesLoading, setSitesLoading] = useState(false);
  const [sitesError, setSitesError] = useState("");

  const [interventions, setInterventions] = useState([]);
  const [interventionsLoading, setInterventionsLoading] = useState(false);
  const [interventionsError, setInterventionsError] = useState("");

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

  async function loadInterventions(accessToken) {
    setInterventionsLoading(true);
    setInterventionsError("");

    try {
      const response = await getMyInterventionsApi(accessToken);
      setInterventions(response.data.interventions);
    } catch (error) {
      setInterventionsError(error.message);
    } finally {
      setInterventionsLoading(false);
    }
  }

  async function handleLogin(credentials) {
    setLoginLoading(true);
    setLoginError("");

    try {
      const response = await loginApi(credentials);
      const {
        token: accessToken,
        user: loggedUser,
      } = response.data;

      setToken(accessToken);
      setUser(loggedUser);

      if (loggedUser.role === "CLIENT") {
        await Promise.all([
          loadSites(accessToken),
          loadInterventions(accessToken),
        ]);
      }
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

      await loadInterventions(token);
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
    setInterventions([]);
    setSitesError("");
    setInterventionsError("");
    setInterventionError("");
    setSuccess("");
    setLoginError("");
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

  if (user.role === "TECHNICIEN") {
    return (
      <TechnicianDashboard
        user={user}
        token={token}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <ClientDashboard user={user} onLogout={handleLogout}>
      <ClientStatistics token={token} />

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

      <section>
        {interventionsLoading && <p>Chargement des signalements...</p>}

        {interventionsError && (
          <div className="error-message" role="alert">
            <p>{interventionsError}</p>
            <button
              type="button"
              onClick={() => loadInterventions(token)}
            >
              Réessayer
            </button>
          </div>
        )}

        {!interventionsLoading && !interventionsError && (
          <InterventionList
            interventions={interventions}
            token={token}
          />
        )}
      </section>
    </ClientDashboard>
  );
}

export default App;