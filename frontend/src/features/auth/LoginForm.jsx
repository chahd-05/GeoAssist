
import { useState } from "react";
import BrandMark from "../../components/BrandMark";

function LoginForm({ onSubmit, loading, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!email.trim() || !password.trim()) {
      return;
    }

    onSubmit({
      email: email.trim(),
      password,
    });
  }

  return (
    <main className="login-shell">
      <section className="login-story" aria-labelledby="login-story-title">
        <div className="login-brand-row">
          <div className="login-brand">
            <BrandMark />
            <span>
              <strong>GeoAssist</strong>
              <small>Dispatch terrain par proximité</small>
            </span>
          </div>
          <span className="version-pill">v2.4 · Opérations</span>
        </div>

        <div className="login-story-content">
          <p className="eyebrow">LA BONNE INTERVENTION, AU BON ENDROIT</p>
          <h1 id="login-story-title">
            Localisez, affectez et suivez chaque intervention terrain.
          </h1>
          <p className="login-story-copy">
            Une cartographie opérationnelle épurée qui relie vos sites
            techniques aux techniciens disponibles dans le bon rayon d’action.
          </p>

          <div className="login-map-art" aria-hidden="true">
            <svg viewBox="0 0 760 340" role="presentation">
              <path d="M22 104c104-27 156 14 255 3s142-48 257-19 147 24 204 8" />
              <path d="M18 178c98-23 160 13 256-1s146-32 235-17 153 38 231 17" />
              <path d="M24 247c93-27 169 4 247-3s167-27 246-4 145 22 222 2" />
              <circle className="login-radius" cx="354" cy="169" r="118" />
              <circle className="login-range" cx="354" cy="169" r="80" />
              <path className="login-route" d="M354 169 488 104" />
              <circle className="login-center" cx="354" cy="169" r="12" />
              <circle className="login-center-core" cx="354" cy="169" r="5" />
              <circle className="login-marker login-marker--blue" cx="235" cy="217" r="10" />
              <circle className="login-marker login-marker--green" cx="579" cy="232" r="9" />
              <circle className="login-marker login-marker--orange" cx="489" cy="104" r="9" />
              <rect className="login-map-label" x="170" y="185" width="104" height="28" rx="14" />
              <text x="222" y="203" textAnchor="middle">Rayon 15 km</text>
              <rect className="login-map-label" x="449" y="78" width="86" height="28" rx="14" />
              <text x="492" y="96" textAnchor="middle">2,4 km</text>
            </svg>
          </div>
        </div>

        <div className="login-footer">
          <span>Couverture France métropolitaine · Suivi temps réel</span>
          <span className="coordinates">Cartographie opérationnelle</span>
        </div>
      </section>

      <section className="login-panel" aria-label="Connexion">
        <div className="auth-card">
          <p className="eyebrow">VOTRE ESPACE DE TRAVAIL</p>
          <h2>Connexion à votre espace</h2>
          <p className="auth-intro">
            Accédez à vos signalements ou à votre secteur d’intervention.
          </p>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">Adresse e-mail professionnelle</label>
            <div className="login-input-wrap">
              <span aria-hidden="true">@</span>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nom@exemple.com"
                autoComplete="username"
                required
              />
            </div>

            <label htmlFor="password">Mot de passe</label>
            <div className="login-input-wrap">
              <span aria-hidden="true">⌑</span>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading}>
              {loading ? "Connexion..." : "Se connecter à GeoAssist"}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="role-detection">
            <div className="role-detection-heading">
              <span aria-hidden="true">◎</span>
              <strong>Détection automatique du rôle</strong>
            </div>
            <p>
              Votre espace s’adapte automatiquement après authentification.
            </p>
            <div className="role-options">
              <div>
                <i className="role-dot role-dot--blue" />
                <span><strong>Espace Client</strong><small>Sites & signalements</small></span>
              </div>
              <div>
                <i className="role-dot role-dot--teal" />
                <span><strong>Espace Technicien</strong><small>Rayon & missions</small></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default LoginForm;
