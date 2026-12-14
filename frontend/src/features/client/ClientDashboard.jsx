import { useState } from "react";
import BrandMark from "../../components/BrandMark";
import ClientMap from "./ClientMap";

const TABS = [
  { id: "interventions", label: "Mes interventions" },
  { id: "sites", label: "Mes sites" },
  { id: "statistics", label: "Statistiques" },
];

function getInitials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function ClientDashboard({
  user,
  onLogout,
  sites = [],
  interventions = [],
  sitesLoading,
  sitesError,
  onRetrySites,
  interventionsLoading,
  interventionsError,
  onRetryInterventions,
  statistics,
  reportForm,
  interventionList,
}) {
  const [activeTab, setActiveTab] = useState("interventions");
  const [showReportForm, setShowReportForm] = useState(false);

  function selectTab(tab) {
    setActiveTab(tab);
    setShowReportForm(false);
  }

  return (
    <div className="client-app">
      <header className="client-topbar">
        <div className="client-brand">
          <BrandMark />
          <strong>GeoAssist</strong>
          <span className="workspace-pill">Espace Client</span>
        </div>

        <nav className="client-navigation" aria-label="Navigation client">
          {TABS.map((tab) => (
            <button
              type="button"
              key={tab.id}
              className={activeTab === tab.id ? "is-active" : ""}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => selectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="client-user">
          {activeTab === "interventions" && (
            <button
              type="button"
              className="primary-button new-report-button"
              onClick={() => setShowReportForm((visible) => !visible)}
              aria-expanded={showReportForm}
            >
              <span aria-hidden="true">＋</span>
              {showReportForm ? "Fermer le formulaire" : "Nouveau signalement"}
            </button>
          )}
          <span className="user-avatar" aria-hidden="true">
            {getInitials(user?.name)}
          </span>
          <span className="client-user-name">
            <strong>{user?.name}</strong>
            <small>{user?.company || "Compte client"}</small>
          </span>
          <button
            type="button"
            className="logout-button"
            onClick={onLogout}
            aria-label="Déconnexion"
            title="Déconnexion"
          >
            ↗
          </button>
        </div>
      </header>

      <main className="client-content">
        {activeTab === "interventions" && (
          <>
            <div className="client-page-heading">
              <div>
                <h1>Mes interventions</h1>
                <p>
                  Suivez l’état de vos demandes par site et échangez avec le
                  technicien affecté.
                </p>
              </div>
              <span className="client-page-context">
                {interventions.length} signalement{interventions.length > 1 ? "s" : ""}
              </span>
            </div>

            {showReportForm && (
              <div className="client-form-panel">{reportForm}</div>
            )}

            <div className="client-workspace-grid">
              <section className="client-map-panel panel">
                <div className="client-map-heading">
                  <h2><span aria-hidden="true">▧</span> Carte des sites & signalements</h2>
                  <div className="map-status-legend" aria-label="Légende des statuts">
                    <span><i className="legend-dot status-pending" />En attente / En cours</span>
                    <span><i className="legend-dot status-assigned" />Affectée</span>
                    <span><i className="legend-dot status-completed" />Terminée</span>
                  </div>
                </div>
                <ClientMap interventions={interventions} sites={sites} />
                <div className="map-caption">
                  <span>Cliquez sur un marqueur pour consulter son emplacement.</span>
                  <span>{sites.length} site{sites.length > 1 ? "s" : ""}</span>
                </div>
              </section>

              <section className="client-list-panel">
                {interventionsLoading && (
                  <p className="loading" role="status">Chargement des signalements...</p>
                )}
                {interventionsError && (
                  <div className="error-message" role="alert">
                    <p>{interventionsError}</p>
                    <button type="button" onClick={onRetryInterventions}>
                      Réessayer
                    </button>
                  </div>
                )}
                {!interventionsLoading && !interventionsError && interventionList}
              </section>
            </div>
          </>
        )}

        {activeTab === "sites" && (
          <>
            <div className="client-page-heading">
              <div>
                <h1>Mes sites</h1>
                <p>Retrouvez les sites techniques associés à votre compte.</p>
              </div>
              <span className="client-page-context">
                {sites.length} site{sites.length > 1 ? "s" : ""}
              </span>
            </div>

            {sitesLoading && <p className="loading" role="status">Chargement des sites...</p>}
            {sitesError && (
              <div className="error-message" role="alert">
                <p>{sitesError}</p>
                <button type="button" onClick={onRetrySites}>Réessayer</button>
              </div>
            )}
            {!sitesLoading && !sitesError && (
              <div className="client-sites-grid">
                <section className="client-map-panel panel">
                  <div className="client-map-heading">
                    <h2><span aria-hidden="true">▧</span> Carte de mes sites</h2>
                  </div>
                  <ClientMap sites={sites} mode="sites" />
                </section>
                <section className="client-sites-list" aria-label="Liste des sites">
                  {sites.length === 0 ? (
                    <p className="empty-state">Aucun site n’est associé à votre compte.</p>
                  ) : (
                    sites.map((site) => (
                      <article className="site-card" key={site._id}>
                        <span className="site-card-icon" aria-hidden="true">⌖</span>
                        <div>
                          <h2>{site.name}</h2>
                          <p>{site.address}</p>
                          {site.secteurId?.label && (
                            <small>{site.secteurId.label}</small>
                          )}
                        </div>
                      </article>
                    ))
                  )}
                </section>
              </div>
            )}
          </>
        )}

        {activeTab === "statistics" && (
          <div className="client-statistics-view">{statistics}</div>
        )}
      </main>
    </div>
  );
}

export default ClientDashboard;
