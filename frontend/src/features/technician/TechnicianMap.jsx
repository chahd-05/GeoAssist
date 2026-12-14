import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

function TechnicianMap({ position, interventions }) {
  const technicianCoordinates = [
    position.coordinates[1],
    position.coordinates[0],
  ];

  return (
    <MapContainer
      key={technicianCoordinates.join(",")}
      center={technicianCoordinates}
      zoom={13}
      scrollWheelZoom
      className="technician-map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <CircleMarker
        center={technicianCoordinates}
        radius={10}
        pathOptions={{
          color: "#155eef",
          fillColor: "#155eef",
          fillOpacity: 1,
        }}
      >
        <Popup>
          <strong>Ma position</strong>
          <p>Position actuelle du technicien.</p>
        </Popup>
      </CircleMarker>

      {interventions.map((intervention) => {
        const coordinates = [
          intervention.location.coordinates[1],
          intervention.location.coordinates[0],
        ];

        return (
          <CircleMarker
            key={intervention._id}
            center={coordinates}
            radius={8}
            pathOptions={{
              color: "#d92d20",
              fillColor: "#f04438",
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <strong>{intervention.title}</strong>
              <p>{intervention.description}</p>
              <p>
                Distance : {Number(intervention.distanceKm).toFixed(2)} km
              </p>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}

export default TechnicianMap;