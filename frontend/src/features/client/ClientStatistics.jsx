import { useEffect, useState } from "react";
import { getMyInterventionStatisticsApi } from "../../services/api";

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDefaultPeriod() {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  return {
    startDate: toDateInputValue(monthStart),
    endDate: toDateInputValue(today),
  };
}

function formatResolutionTime(minutes) {
  if (minutes === null) return "Non applicable";

  return `${Number(minutes).toLocaleString("fr-FR", {
    maximumFractionDigits: 1,
  })} min`;
}

function ClientStatistics({ token }) {
  const [defaultPeriod] = useState(getDefaultPeriod);
  const [startDate, setStartDate] = useState(defaultPeriod.startDate);
  const [endDate, setEndDate] = useState(defaultPeriod.endDate);
  const [secteurId, setSecteurId] = useState("");
  const [requestState, setRequestState] = useState({
    key: null,
    statistics: null,
    error: "",
  });
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${startDate}|${endDate}|${secteurId}|${retryCount}`;
  const periodError =
    !startDate || !endDate
      ? "Sélectionnez une date de début et une date de fin."
      : startDate > endDate
        ? "La date de début doit précéder ou égaler la date de fin."
        : "";
  const hasCurrentResponse = requestState.key === requestKey;
  const statistics = hasCurrentResponse ? requestState.statistics : null;
  const error = hasCurrentResponse ? requestState.error : "";
  const loading = !periodError && !hasCurrentResponse;

  useEffect(() => {
    if (periodError) return undefined;

    let active = true;

    getMyInterventionStatisticsApi(token, {
      startDate,
      endDate,
      secteurId,
    })
      .then((response) => {
        if (active) {
          setRequestState({
            key: requestKey,
            statistics: response.data,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setRequestState({
            key: requestKey,
            statistics: null,
            error: requestError.message,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [token, startDate, endDate, secteurId, retryCount, periodError, requestKey]);

  function resetFilters() {
    const period = getDefaultPeriod();
    setStartDate(period.startDate);
    setEndDate(period.endDate);
    setSecteurId("");
  }

  return (
    <section className="client-statistics panel" aria-labelledby="statistics-title">
      <div className="statistics-heading">
        <div>
          <h2 id="statistics-title">Statistiques des interventions</h2>
          <p>Consultez les résultats par période et par secteur.</p>
        </div>
      </div>

      <div className="statistics-filters">
        <label htmlFor="statistics-start-date">
          Du
          <input
            id="statistics-start-date"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>

        <label htmlFor="statistics-end-date">
          Au
          <input
            id="statistics-end-date"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </label>

        <label htmlFor="statistics-sector">
          Secteur
          <select
            id="statistics-sector"
            value={secteurId}
            onChange={(event) => setSecteurId(event.target.value)}
          >
            <option value="">Tous les secteurs</option>
            {(statistics?.availableSectors || []).map((sector) => (
              <option key={sector.secteurId} value={sector.secteurId}>
                {sector.label || "Secteur sans fiche"}
                {sector.isActive === false ? " (inactif)" : ""}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="statistics-reset"
          onClick={resetFilters}
        >
          Réinitialiser
        </button>
      </div>

      {periodError && (
        <p className="statistics-error" role="alert">
          {periodError}
        </p>
      )}

      {loading && (
        <p className="statistics-loading" role="status">
          Chargement des statistiques...
        </p>
      )}

      {!loading && error && (
        <div className="statistics-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
            Réessayer
          </button>
        </div>
      )}

      {!loading && !error && !periodError && statistics && (
        <>
          {statistics.summary.totalInterventions === 0 ? (
            <p className="statistics-empty" role="status">
              Aucune intervention ne correspond aux filtres sélectionnés.
            </p>
          ) : (
            <>
              <div className="statistics-summary">
                <article className="statistics-metric">
                  <span>Total des interventions</span>
                  <strong>{statistics.summary.totalInterventions}</strong>
                </article>
                <article className="statistics-metric">
                  <span>Interventions terminées</span>
                  <strong>{statistics.summary.completedInterventions}</strong>
                </article>
                <article className="statistics-metric">
                  <span>Temps moyen de résolution</span>
                  <strong>
                    {formatResolutionTime(
                      statistics.summary.averageResolutionTime
                    )}
                  </strong>
                </article>
              </div>

              <div className="statistics-sector-list">
                <h3>Détail par secteur</h3>
                {statistics.sectors.map((sector) => (
                  <article
                    className="statistics-sector"
                    key={sector.secteurId}
                  >
                    <div className="statistics-sector-heading">
                      <h4>{sector.secteurLabel || "Secteur sans fiche"}</h4>
                      {sector.secteurIsActive === false && (
                        <span className="statistics-inactive">Inactif</span>
                      )}
                    </div>
                    <dl>
                      <div>
                        <dt>Total</dt>
                        <dd>{sector.totalInterventions}</dd>
                      </div>
                      <div>
                        <dt>Terminées</dt>
                        <dd>{sector.completedInterventions}</dd>
                      </div>
                      <div>
                        <dt>Résolution moyenne</dt>
                        <dd>
                          {formatResolutionTime(
                            sector.averageResolutionTime
                          )}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default ClientStatistics;
