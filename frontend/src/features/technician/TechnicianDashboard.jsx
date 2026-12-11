import { useCallback, useEffect, useRef, useState } from "react";
import TechnicianMap from "./TechnicianMap";
import {
  updateMyPositionApi,
  getNearbyInterventionsApi,
  assignInterventionApi,
} from "../../services/api";

function TechnicianDashboard({ user, token, onLogout }) {
  const [position, setPosition] = useState(null);
  const [interventions, setInterventions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [assigningId, setAssigningId] = useState(null);
  const [assignmentMessage, setAssignmentMessage] = useState("");
  const [assignmentError, setAssignmentError] = useState("");

  const started = useRef(false);

  const loadLocationAndInterventions = useCallback(() => {
    if (!navigator.geolocation) {
      setError("La géolocalisation n'est pas supportée par ce navigateur.");
      return;
    }

    setLoading(true);
    setError("");
    setAssignmentError("");
    setAssignmentMessage("");

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const location = {
          type: "Point",
          coordinates: [coords.longitude, coords.latitude],
        };

        try {
          await updateMyPositionApi(token, location);
          setPosition(location);

          const response = await getNearbyInterventionsApi(token, 5);
          setInterventions(response.data.interventions || []);
        } catch (apiError) {
          setError(apiError.message);
          setInterventions([]);
        } finally {
          setLoading(false);
        }
      },
      (geoError) => {
        const messages = {
          1: "Permission GPS refusée. Autorisez la localisation pour afficher la carte.",
          2: "Position GPS indisponible. Vérifiez votre connexion ou votre GPS.",
          3: "La demande GPS a expiré. Réessayez.",
        };

        setError(
          messages[geoError.code] ||
            "Impossible de récupérer votre position."
        );
        setLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [token]);

  useEffect(() => {
    if (started.current) return;

    started.current = true;
    loadLocationAndInterventions();
  }, [loadLocationAndInterventions]);

  const handleAssign = async (interventionId) => {
    setAssigningId(interventionId);
    setAssignmentError("");
    setAssignmentMessage("");

    try {
      const response = await assignInterventionApi(
        token,
        interventionId,
        5
      );

      setInterventions((current) =>
        current.filter((item) => item._id !== interventionId)
      );

      setAssignmentMessage(
        response.message || "Intervention affectée avec succès."
      );
    } catch (apiError) {
      setAssignmentError(apiError.message);
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <main className="technician-page">
      <header className="technician-header">
        <div>
          <h1>Espace technicien</h1>
          <p>Bonjour, {user.name}</p>
        </div>

        <button type="button" onClick={onLogout}>
          Déconnexion
        </button>
      </header>

      <section className="technician-section">
        <div className="technician-section-heading">
          <div>
            <h2>Interventions à proximité</h2>
            <p>Recherche dans un rayon de 5 km.</p>
          </div>

          <button
            type="button"
            onClick={loadLocationAndInterventions}
            disabled={loading || assigningId !== null}
          >
            {loading ? "Actualisation..." : "Actualiser ma position"}
          </button>
        </div>

        {loading && (
          <p className="info-message" role="status">
            Récupération de votre position et des interventions...
          </p>
        )}

        {error && (
          <div className="error-message" role="alert">
            <p>{error}</p>
            <button
              type="button"
              onClick={loadLocationAndInterventions}
              disabled={loading}
            >
              Réessayer
            </button>
          </div>
        )}

        {assignmentMessage && (
          <p className="info-message" role="status">
            {assignmentMessage}
          </p>
        )}

        {assignmentError && (
          <p className="error-message" role="alert">
            {assignmentError}
          </p>
        )}

        {position && (
          <>
            <div className="map-legend">
              <span>
                <i className="legend-dot technician-dot" />
                Ma position
              </span>
              <span>
                <i className="legend-dot intervention-dot" />
                Interventions
              </span>
            </div>

            <TechnicianMap
              position={position}
              interventions={interventions}
            />

            <div className="nearby-results">
              <h2>Résultats ({interventions.length}/5)</h2>

              {interventions.length === 0 ? (
                <p className="info-message">
                  Aucune intervention disponible dans ce rayon.
                </p>
              ) : (
                <div className="nearby-list">
                  {interventions.map((intervention) => (
                    <article
                      className="nearby-card"
                      key={intervention._id}
                    >
                      <div>
                        <h3>{intervention.title}</h3>
                        <p>{intervention.description}</p>
                      </div>

                      <strong>
                        {Number(intervention.distanceKm).toFixed(2)} km
                      </strong>

                      <button
                        type="button"
                        onClick={() => handleAssign(intervention._id)}
                        disabled={assigningId !== null}
                      >
                        {assigningId === intervention._id
                          ? "Affectation..."
                          : "Prendre en charge"}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {!position && !loading && !error && (
          <p className="info-message">
            Votre position n'est pas encore disponible.
          </p>
        )}
      </section>
    </main>
  );
}

export default TechnicianDashboard;