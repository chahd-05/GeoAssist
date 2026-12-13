import { useState } from "react";
import { addInterventionNoteApi } from "../../services/api";

function InterventionNotes({ intervention, token, onNotesChange }) {
    const [text, setText] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const isClosed =
        intervention.status === "TERMINEE" ||
        Boolean(intervention.closedAt);

    async function handleSubmit(event) {
        event.preventDefault();

        const trimmedText = text.trim();

        if (!trimmedText || trimmedText.length > 1000) return;

        setLoading(true);
        setError("");
        setSuccess("");

        try {
            const response = await addInterventionNoteApi(
                token,
                intervention._id,
                trimmedText
            );
            const updatedNotes =
                response.data?.intervention?.notes || [];

            onNotesChange(updatedNotes);

            setText("");
            setSuccess("Note ajoutée avec succès.");
        } catch (apiError) {
            setError(apiError.message || "Impossible d'ajouter la note.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="intervention-notes">
            <h3>Ajouter une note</h3>

            {isClosed ? (
                <p>
                    Cette intervention est clôturée. L'ajout de notes est désactivé.
                </p>
            ) : (
                <form onSubmit={handleSubmit}>
                    <label htmlFor={`note-${intervention._id}`}>
                        Votre note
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

                    {error && (
                        <p className="error-message" role="alert">
                            {error}
                        </p>
                    )}

                    {success && (
                        <p className="info-message" role="status">
                            {success}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading || !text.trim()}
                    >
                        {loading ? "Ajout..." : "Ajouter la note"}
                    </button>
                </form>
            )}
        </section>
    );
}

export default InterventionNotes;