const STATUSES = [
  "A_PRENDRE_EN_CHARGE",
  "AFFECTEE",
  "EN_COURS",
  "TERMINEE",
];

function InterventionFilters({
  interventions = [],
  status,
  siteId,
  onStatusChange,
  onSiteChange,
}) {
  const sites = [
    ...new Map(
      interventions
        .filter((item) => item.siteId?._id)
        .map((item) => [
          item.siteId._id,
          { id: item.siteId._id, name: item.siteId.name },
        ])
    ).values(),
  ];

  return (
    <div className="intervention-filters">
      <label>
        Filtrer par statut
        <select
          value={status}
          onChange={(event) => onStatusChange(event.target.value)}
        >
          <option value="">Tous les statuts</option>
          {STATUSES.map((item) => (
            <option key={item} value={item}>
              {item.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>

      <label>
        Filtrer par site
        <select
          value={siteId}
          onChange={(event) => onSiteChange(event.target.value)}
        >
          <option value="">Tous les sites</option>
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export default InterventionFilters;
