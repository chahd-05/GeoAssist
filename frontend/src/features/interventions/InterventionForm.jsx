
import { useState } from "react";

function InterventionForm({ sites, onSubmit, loading, success, error }) {
  const [siteId, setSiteId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!siteId || !title.trim() || !description.trim()) {
      return;
    }

    onSubmit({
      siteId,
      title: title.trim(),
      description: description.trim(),
    });
  }

  return (
    <section className="form-card">
      <h2>Signaler une panne</h2>
      <p>Décrivez le problème rencontré sur votre site.</p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="site">Site concerné</label>
        <select
          id="site"
          value={siteId}
          onChange={(event) => setSiteId(event.target.value)}
          required
        >
          <option value="">Sélectionnez un site</option>

          {sites.map((site) => (
            <option key={site._id} value={site._id}>
              {site.name} — {site.address}
            </option>
          ))}
        </select>

        <label htmlFor="title">Titre de la panne</label>
        <input
          id="title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ex : Panne de climatisation"
          maxLength={120}
          required
        />

        <label htmlFor="description">Description</label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Décrivez le problème..."
          rows={5}
          maxLength={1000}
          required
        />

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        {success && (
          <p className="success-message" role="status">
            {success}
          </p>
        )}

        <button type="submit" disabled={loading || sites.length === 0}>
          {loading ? "Envoi en cours..." : "Envoyer le signalement"}
        </button>
      </form>
    </section>
  );
}

export default InterventionForm;
