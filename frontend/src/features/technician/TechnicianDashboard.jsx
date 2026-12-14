import { useCallback, useEffect, useRef, useState } from "react";
import TechnicianMap from "./TechnicianMap";
import BrandMark from "../../components/BrandMark";
import InterventionNotes from "../interventions/InterventionNotes";
import InterventionTimeline from "../interventions/InterventionTimeline";
import {
    updateMyPositionApi,
    getNearbyInterventionsApi,
    assignInterventionApi,
    getMyTechnicianInterventionsApi,
    startInterventionApi,
    completeInterventionApi,
} from "../../services/api";

function TechnicianDashboard({ user, token, onLogout }) {
    const [position, setPosition] = useState(null);
    const [interventions, setInterventions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [assigningId, setAssigningId] = useState(null);
    const [assignmentMessage, setAssignmentMessage] = useState("");
    const [assignmentError, setAssignmentError] = useState("");

    const [missions, setMissions] = useState([]);
    const [missionsLoading, setMissionsLoading] = useState(true);
    const [missionsError, setMissionsError] = useState("");
    const [missionMessage, setMissionMessage] = useState("");
    const [transitioningId, setTransitioningId] = useState(null);

    const started = useRef(false);

    const loadMyMissions = useCallback(async () => {
        setMissionsLoading(true);
        setMissionsError("");

        try {
            const response = await getMyTechnicianInterventionsApi(token);
            setMissions(response.data?.interventions || []);
        } catch (apiError) {
            setMissionsError(apiError.message);
        } finally {
            setMissionsLoading(false);
        }
    }, [token]);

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

    useEffect(() => {
        let cancelled = false;

        const fetchMissions = async () => {
            try {
                const response = await getMyTechnicianInterventionsApi(token);

                if (!cancelled) {
                    setMissions(response.data?.interventions || []);
                }
            } catch (apiError) {
                if (!cancelled) {
                    setMissionsError(apiError.message);
                }
            } finally {
                if (!cancelled) {
                    setMissionsLoading(false);
                }
            }
        };

        fetchMissions();

        return () => {
            cancelled = true;
        };
    }, [token]);

    const handleAssign = async (interventionId) => {
        setAssigningId(interventionId);
        setAssignmentError("");
        setAssignmentMessage("");

        try {
            const response = await assignInterventionApi(token, interventionId, 5);

            setInterventions((current) =>
                current.filter((item) => item._id !== interventionId)
            );

            await loadMyMissions();

            setAssignmentMessage(
                response.message || "Intervention affectée avec succès."
            );
        } catch (apiError) {
            setAssignmentError(apiError.message);
        } finally {
            setAssigningId(null);
        }
    };

    const handleMissionNotesChange = (missionId, updatedNotes) => {
        setMissions((current) =>
            current.map((mission) =>
                mission._id === missionId
                    ? { ...mission, notes: updatedNotes }
                    : mission
            )
        );
    };

    const handleMissionTransition = async (mission) => {
        setTransitioningId(mission._id);
        setMissionsError("");
        setMissionMessage("");

        try {
            if (mission.status === "AFFECTEE") {
                await startInterventionApi(token, mission._id);
                setMissionMessage("Mission démarrée avec succès.");
            } else if (mission.status === "EN_COURS") {
                await completeInterventionApi(token, mission._id);
                setMissionMessage("Mission terminée avec succès.");
            }

            await loadMyMissions();
        } catch (apiError) {
            setMissionsError(apiError.message);
        } finally {
            setTransitioningId(null);
        }
    };

    const getStatusLabel = (status) => {
        const labels = {
            AFFECTEE: "Affectée",
            EN_COURS: "En cours",
            TERMINEE: "Terminée",
            A_PRENDRE_EN_CHARGE: "À prendre en charge",
        };

        return labels[status] || status;
    };

    const hasActiveMission = missions.some(
        (mission) => mission.status === "AFFECTEE" || mission.status === "EN_COURS"
    );

    return (
        <div className="technician-app">
            <header className="technician-topbar">
                <div className="technician-brand">
                    <BrandMark variant="teal" />
                    <strong>GeoAssist</strong>
                    <span className="workspace-pill workspace-pill--teal">Espace Technicien</span>
                </div>

                <span className={`availability-pill ${hasActiveMission ? "is-busy" : ""}`}>
                    <i />
                    {missionsLoading ? "Chargement" : hasActiveMission ? "En mission" : "Disponible"}
                </span>

                <div className="technician-user">
                    <span className="user-avatar">{
                        user.name
                            ?.split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")
                            .toUpperCase()
                    }</span>
                    <span>
                        <strong>{user.name}</strong>
                        <small>{user.company || "Équipe technique"}</small>
                    </span>
                    <button type="button" className="logout-button" onClick={onLogout} aria-label="Déconnexion">
                        ↗
                    </button>
                </div>
            </header>

            <main className="technician-page">
                <div className="technician-layout">
                    <div className="technician-primary-column">
                        <section className="technician-section technician-location-panel">
                            <div className="technician-section-heading">
                                <div className="section-title-with-icon">
                                    <span className="section-icon" aria-hidden="true">⌖</span>
                                    <div>
                                        <h2>Position GPS actuelle</h2>
                                        <p>{position ? "Position mise à jour" : "Votre position est nécessaire pour rechercher à proximité."}</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={loadLocationAndInterventions}
                                    disabled={loading || assigningId !== null}
                                >
                                    {loading ? "Actualisation..." : "Mettre à jour ma position"}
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

                            {position ? (
                                <>
                                    <div className="map-legend">
                                        <span><i className="legend-dot technician-dot" />Ma position</span>
                                        <span><i className="legend-dot intervention-dot" />Interventions</span>
                                    </div>
                                    <TechnicianMap
                                        position={position}
                                        interventions={interventions}
                                    />
                                </>
                            ) : !loading && !error ? (
                                <p className="info-message">Votre position n'est pas encore disponible.</p>
                            ) : null}
                            <p className="map-help">En l’absence de signal GPS, vous pouvez réessayer la localisation.</p>
                        </section>

                        <section className="technician-section technician-nearby-panel">
                            <div className="technician-section-heading">
                                <div>
                                    <h2>Recherche à proximité</h2>
                                    <p>Jusqu’à 5 demandes ouvertes triées par distance croissante.</p>
                                </div>
                                <span className="radius-pill">Rayon de 5 km</span>
                            </div>

                            {assignmentMessage && (
                                <p className="info-message" role="status">{assignmentMessage}</p>
                            )}
                            {assignmentError && (
                                <p className="error-message" role="alert">{assignmentError}</p>
                            )}

                            {position && !loading && (
                                <div className="nearby-results">
                                    {interventions.length === 0 ? (
                                        <p className="info-message">
                                            Aucune intervention disponible dans ce rayon.
                                        </p>
                                    ) : (
                                        <div className="nearby-list">
                                            {interventions.map((intervention) => (
                                                <article className="nearby-card" key={intervention._id}>
                                                    <div className="nearby-distance">
                                                        {Number(intervention.distanceKm).toFixed(1)} km
                                                    </div>
                                                    <div className="nearby-card-copy">
                                                        <h3>{intervention.title}</h3>
                                                        <p>{intervention.siteId?.name || intervention.description}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAssign(intervention._id)}
                                                        disabled={assigningId !== null || hasActiveMission}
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
                            )}
                        </section>
                    </div>

                    <section className="technician-section technician-missions-panel">
                        <div className="technician-section-heading">
                            <div>
                                <p className="eyebrow">SUIVI TERRAIN</p>
                                <h2>Mes missions</h2>
                                <p>Consultez et gérez vos interventions affectées.</p>
                            </div>
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={loadMyMissions}
                                disabled={missionsLoading || transitioningId !== null}
                            >
                                {missionsLoading ? "Actualisation..." : "Actualiser"}
                            </button>
                        </div>

                        {missionMessage && (
                            <p className="info-message" role="status">{missionMessage}</p>
                        )}
                        {missionsError && (
                            <p className="error-message" role="alert">{missionsError}</p>
                        )}

                        {missionsLoading ? (
                            <p className="info-message" role="status">Chargement de vos missions...</p>
                        ) : missions.length === 0 ? (
                            <p className="empty-state">Vous n'avez aucune mission affectée pour le moment.</p>
                        ) : (
                            <div className="mission-list">
                                {missions.map((mission) => (
                                    <article className="mission-card" key={mission._id}>
                                        <div className="mission-details">
                                            <div className="mission-heading">
                                                <p className="eyebrow">MISSION {mission.status === "TERMINEE" ? "TERMINÉE" : "ACTIVE"}</p>
                                                <span className={`mission-status status-${mission.status?.toLowerCase()}`}>
                                                    {getStatusLabel(mission.status)}
                                                </span>
                                            </div>
                                            <h3>{mission.title}</h3>
                                            <p>{mission.siteId?.name || mission.description}</p>
                                            {mission.clientId?.name && (
                                                <small>{mission.clientId.name}</small>
                                            )}
                                            <div className="mission-progress" aria-label={`Statut : ${getStatusLabel(mission.status)}`}>
                                                <span className={mission.status === "AFFECTEE" || mission.status === "EN_COURS" || mission.status === "TERMINEE" ? "is-current" : ""}>Affectée</span>
                                                <span className={mission.status === "EN_COURS" || mission.status === "TERMINEE" ? "is-current" : ""}>En cours</span>
                                                <span className={mission.status === "TERMINEE" ? "is-current" : ""}>Terminée</span>
                                            </div>
                                            <InterventionTimeline
                                                statusHistory={mission.statusHistory || []}
                                                notes={mission.notes || []}
                                            />
                                        </div>

                                        <div className="mission-actions">
                                            <InterventionNotes
                                                key={mission._id}
                                                intervention={mission}
                                                token={token}
                                                onNotesChange={(updatedNotes) =>
                                                    handleMissionNotesChange(mission._id, updatedNotes)
                                                }
                                            />
                                            {(mission.status === "AFFECTEE" || mission.status === "EN_COURS") && (
                                                <button
                                                    type="button"
                                                    className="primary-button mission-transition-button"
                                                    onClick={() => handleMissionTransition(mission)}
                                                    disabled={transitioningId !== null}
                                                >
                                                    {transitioningId === mission._id
                                                        ? "Traitement..."
                                                        : mission.status === "AFFECTEE"
                                                            ? "Démarrer l’intervention"
                                                            : "Terminer l’intervention"}
                                                </button>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}

export default TechnicianDashboard;