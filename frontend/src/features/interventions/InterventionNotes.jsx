import { useState } from "react";
import { addInterventionNoteApi } from "../../services/api";

function formatDate(date) {
  if (!date) return "Date non renseignée";
  return new Date(date).toLocaleString("fr-FR");
}

function InterventionNotes({ intervention, token }) {
  const [notes, setNotes] = useState(intervention.notes || []);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isClosed =
    intervention.status === "TERMINEE" || Boolean(intervention.closedAt);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!text.trim() || text.trim().length > 1000) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await addInterventionNoteApi(
        token,
        intervention._id,
        text
      );

      setNotes(response.data.intervention.notes || []);
      setText("");
      setSuccess("Note ajoutée avec succès.");
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="intervention-notes">
      <h3>Notes ({notes.length})</h3>

      {notes.length > 0 ? (
        <ul>
          {notes.map((note, index) => (
            <li key={note._id || `${note.createdAt}-${index}`}>
              <p>{note.text}</p>
              <small>
                {note.authorId?.name || "Utilisateur"} —{" "}
                {formatDate(note.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucune note disponible.</p>
      )}

      {isClosed ? (
        <p>Cette intervention est clôturée. L'ajout de notes est désactivé.</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor={`note-${intervention._id}`}>
            Ajouter une note
          </label>

          <textarea
            id={`note-${intervention._id}`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={1000}
            rows={4}
            placeholder="Écrivez votre note..."
            required
          />

          <small>{text.length}/1000 caractères</small>

          {error && <p className="error-message" role="alert">{error}</p>}
          {success && <p className="info-message" role="status">{success}</p>}

          <button
            type="submit"
            disabled={loading || !text.trim() || text.trim().length > 1000}
          >
            {loading ? "Ajout..." : "Ajouter la note"}
          </button>
        </form>
      )}
    </section>
  );
}

export default InterventionNotes;