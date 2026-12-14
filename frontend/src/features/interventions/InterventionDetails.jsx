import { useState } from "react";
import InterventionNotes from "./InterventionNotes";
import InterventionTimeline from "./InterventionTimeline";

function formatDate(date) {
  if (!date) return "Date non renseignée";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date non renseignée";
  }

  return parsedDate.toLocaleString("fr-FR");
}

function InterventionDetails({ intervention, onClose, token }) {
  const [notesState, setNotesState] = useState(null);

  if (!intervention) return null;

  const notes =
    notesState?.interventionId === intervention._id
      ? notesState.notes
      : intervention.notes || [];

  function handleNotesChange(updatedNotes) {
    setNotesState({
      interventionId: intervention._id,
      notes: updatedNotes,
    });
  }

  return (
    <section className="intervention-details">
      <div>
        <h2>Détail du signalement</h2>
        <button type="button" onClick={onClose}>
          Fermer
        </button>
      </div>

      <h3>{intervention.title}</h3>

      <p>
        <strong>Description :</strong>{" "}
        {intervention.description || "Aucune description"}
      </p>

      <p>
        <strong>Site :</strong>{" "}
        {intervention.siteId?.name || "Non renseigné"}
      </p>

      <p>
        <strong>Adresse :</strong>{" "}
        {intervention.siteId?.address || "Non renseignée"}
      </p>

      <p>
        <strong>Secteur :</strong>{" "}
        {intervention.secteurId?.label || "Non renseigné"}
      </p>

      <p>
        <strong>Statut :</strong> {intervention.status}
      </p>

      <p>
        <strong>Technicien :</strong>{" "}
        {intervention.technicianId?.name || "Non affecté"}
      </p>

      <p>
        <strong>Créé le :</strong>{" "}
        {formatDate(intervention.createdAt)}
      </p>

      {intervention.closedAt && (
        <p>
          <strong>Clôturé le :</strong>{" "}
          {formatDate(intervention.closedAt)}
        </p>
      )}

      <InterventionTimeline
        statusHistory={intervention.statusHistory || []}
        notes={notes}
      />

      <InterventionNotes
        intervention={intervention}
        token={token}
        onNotesChange={handleNotesChange}
      />
    </section>
  );
}

export default InterventionDetails;