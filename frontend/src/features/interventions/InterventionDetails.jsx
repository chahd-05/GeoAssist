function formatDate(date) {
  if (!date) return "Non renseignée";

  return new Date(date).toLocaleString("fr-FR");
}

function InterventionDetails({ intervention, onClose }) {
  if (!intervention) return null;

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
        <strong>Créé le :</strong> {formatDate(intervention.createdAt)}
      </p>

      {intervention.closedAt && (
        <p>
          <strong>Clôturé le :</strong> {formatDate(intervention.closedAt)}
        </p>
      )}

      <h3>Historique des statuts</h3>

      {intervention.statusHistory?.length > 0 ? (
        <ul>
          {intervention.statusHistory.map((event, index) => (
            <li key={`${event.status}-${event.createdAt}-${index}`}>
              <strong>{event.status}</strong>
              <p>{formatDate(event.createdAt)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucun historique disponible.</p>
      )}

      <h3>Notes</h3>

      {intervention.notes?.length > 0 ? (
        <ul>
          {intervention.notes.map((note, index) => (
            <li key={`${note.createdAt}-${index}`}>
              <p>{note.text}</p>
              <small>{formatDate(note.createdAt)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucune note disponible.</p>
      )}
    </section>
  );
}

export default InterventionDetails;