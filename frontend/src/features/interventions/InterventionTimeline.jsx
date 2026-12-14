function formatDate(date) {
  if (!date) return "Date non renseignée";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date non renseignée";
  }

  return parsedDate.toLocaleString("fr-FR");
}

function getActorName(actor) {
  if (!actor || typeof actor !== "object") {
    return "Utilisateur inconnu";
  }

  const name = actor.name || "Utilisateur inconnu";
  const role = actor.role ? ` (${actor.role})` : "";

  return `${name}${role}`;
}

function buildTimeline(statusHistory, notes) {
  const events = [
    ...statusHistory.map((event, index) => ({
      id: event._id || `status-${index}`,
      type: "status",
      date: event.createdAt,
      actor: event.actorId,
      status: event.status,
    })),
    ...notes.map((note, index) => ({
      id: note._id || `note-${index}`,
      type: "note",
      date: note.createdAt,
      actor: note.authorId,
      text: note.text,
    })),
  ];

  return events
    .map((event, order) => {
      const timestamp = new Date(event.date).getTime();

      return {
        ...event,
        order,
        timestamp: Number.isNaN(timestamp) ? 0 : timestamp,
      };
    })
    .sort(
      (a, b) => a.timestamp - b.timestamp || a.order - b.order
    );
}

function InterventionTimeline({
  statusHistory = [],
  notes = [],
}) {
  const timeline = buildTimeline(statusHistory, notes);

  return (
    <section className="intervention-timeline">
      <h3>Journal complet des événements</h3>

      {timeline.length > 0 ? (
        <ul>
          {timeline.map((event) => (
            <li key={event.id}>
              {event.type === "status" ? (
                <strong>
                  Changement de statut : {event.status}
                </strong>
              ) : (
                <>
                  <strong>Note ajoutée</strong>
                  <p>{event.text}</p>
                </>
              )}

              <small>
                {getActorName(event.actor)} —{" "}
                {formatDate(event.date)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucun événement disponible.</p>
      )}
    </section>
  );
}

export default InterventionTimeline;
