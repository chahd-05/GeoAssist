import { useState } from "react";
import InterventionFilters from "./InterventionFilters";
import InterventionDetails from "./InterventionDetails";

function InterventionList({ interventions = [], token }) {
  const [statusFilter, setStatusFilter] = useState("");
  const [siteFilter, setSiteFilter] = useState("");
  const [selectedIntervention, setSelectedIntervention] = useState(null);

  const filteredInterventions = interventions.filter((intervention) => {
    const matchesStatus =
      !statusFilter || intervention.status === statusFilter;

    const matchesSite =
      !siteFilter || intervention.siteId?._id === siteFilter;

    return matchesStatus && matchesSite;
  });

  if (selectedIntervention) {
    return (
      <InterventionDetails
        intervention={selectedIntervention}
        onClose={() => setSelectedIntervention(null)}
        token={token}
      />
    );
  }

  return (
    <section className="intervention-list">
      <h2>Mes signalements</h2>

      <InterventionFilters
        interventions={interventions}
        status={statusFilter}
        siteId={siteFilter}
        onStatusChange={setStatusFilter}
        onSiteChange={setSiteFilter}
      />

      {filteredInterventions.length === 0 ? (
        <p>
          {interventions.length === 0
            ? "Vous n'avez aucun signalement pour le moment."
            : "Aucun signalement ne correspond à ces filtres."}
        </p>
      ) : (
        <div className="intervention-list__items">
          {filteredInterventions.map((intervention) => (
            <article
              key={intervention._id}
              className="intervention-card"
              onClick={() => setSelectedIntervention(intervention)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedIntervention(intervention);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <h3>{intervention.title}</h3>

              <p>
                Site : {intervention.siteId?.name || "Non renseigné"}
              </p>

              <p>
                Secteur : {intervention.secteurId?.label || "Non renseigné"}
              </p>

              <p>Statut : {intervention.status}</p>

              <p>
                Créé le:{" "}
                {new Date(intervention.createdAt).toLocaleDateString("fr-FR")}
              </p>

              <small>Cliquer pour voir les détails</small>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default InterventionList;