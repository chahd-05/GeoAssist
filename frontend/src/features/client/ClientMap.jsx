import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

const STATUS_COLORS = {
  A_PRENDRE_EN_CHARGE: "#e58a00",
  AFFECTEE: "#5855f5",
  EN_COURS: "#e58a00",
  TERMINEE: "#00a477",
};

function getCoordinates(location) {
  const coordinates = location?.coordinates;

  if (
    !Array.isArray(coordinates) ||
    coordinates.length !== 2 ||
    !coordinates.every(Number.isFinite)
  ) {
    return null;
  }

  const [longitude, latitude] = coordinates;
  if (
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    return null;
  }

  return [latitude, longitude];
}

function ClientMap({ interventions = [], sites = [], mode = "interventions" }) {
  const interventionPoints = interventions
    .map((intervention) => {
      const coordinates = getCoordinates(
        intervention.location || intervention.siteId?.location
      );

      return coordinates
        ? {
            id: intervention._id,
            coordinates,
            label: intervention.title,
            siteName: intervention.siteId?.name,
            status: intervention.status,
            type: "intervention",
          }
        : null;
    })
    .filter(Boolean);

  const sitePoints = sites
    .map((site) => {
      const coordinates = getCoordinates(site.location);

      return coordinates
        ? {
            id: site._id,
            coordinates,
            label: site.name,
            siteName: site.name,
            type: "site",
          }
        : null;
    })
    .filter(Boolean);

  const points = mode === "sites" ? sitePoints : interventionPoints;

  if (points.length === 0) {
    return (
      <div className="client-map-empty" role="status">
        Aucune position cartographique disponible pour les éléments affichés.
      </div>
    );
  }

  const center = [
    points.reduce((total, point) => total + point.coordinates[0], 0) /
      points.length,
    points.reduce((total, point) => total + point.coordinates[1], 0) /
      points.length,
  ];

  return (
    <MapContainer
      key={`${mode}-${center.join(",")}`}
      center={center}
      zoom={12}
      scrollWheelZoom
      className="client-map"
      aria-label={mode === "sites" ? "Carte des sites" : "Carte des interventions"}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {points.map((point) => {
        const color =
          point.type === "site"
            ? "#137b87"
            : STATUS_COLORS[point.status] || "#e58a00";

        return (
          <CircleMarker
            key={`${point.type}-${point.id}`}
            center={point.coordinates}
            radius={point.type === "site" ? 7 : 9}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 0.9,
              weight: 2,
            }}
          >
            <Popup>
              <strong>{point.label}</strong>
              {point.siteName && <p>{point.siteName}</p>}
              {point.status && <p>{point.status.replaceAll("_", " ")}</p>}
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}

export default ClientMap;
