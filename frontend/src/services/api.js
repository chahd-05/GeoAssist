import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: {
    "Content-Type": "application/json",
  },
});

async function apiRequest(url, options = {}) {
  try {
    const response = await api.request({
      url,
      method: options.method || "GET",
      data: options.body,
      headers: options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {},
    });

    return response.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.message ||
      "Une erreur est survenue.";

    const apiError = new Error(message);
    apiError.status = error.response?.status;

    throw apiError;
  }
}

export function loginApi(credentials) {
  return apiRequest("/auth/login", {
    method: "POST",
    body: credentials,
  });
}

export function getMySitesApi(token) {
  return apiRequest("/sites", { token });
}

export function createInterventionApi(token, intervention) {
  return apiRequest("/interventions", {
    method: "POST",
    token,
    body: intervention,
  });
}

export function getMyInterventionsApi(token) {
  return apiRequest("/interventions", { token });
}

export function getMyInterventionStatisticsApi(token, filters) {
  const params = new URLSearchParams();

  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  if (filters.secteurId) params.set("secteurId", filters.secteurId);
  const query = params.toString();

  return apiRequest(`/interventions/statistics${query ? `?${query}` : ""}`, {
    token,
  });
}

export function updateMyPositionApi(token, location) {
  return apiRequest("/technicians/me/position", {
    method: "PATCH",
    token,
    body: { location },
  });
}

export function getNearbyInterventionsApi(token, radiusKm = 5) {
  return apiRequest(
    `/technicians/me/nearby-interventions?radiusKm=${radiusKm}`,
    { token }
  );
}

export function assignInterventionApi(token, interventionId, radiusKm = 5) {
  return apiRequest(
    `/technicians/me/interventions/${interventionId}/assign`,
    {
      method: "POST",
      token,
      body: { radiusKm },
    }
  );
}

export function getMyTechnicianInterventionsApi(token) {
  return apiRequest("/technicians/me/interventions", { token });
}

export function startInterventionApi(token, interventionId) {
  return apiRequest(`/interventions/${interventionId}/start`, {
    method: "PATCH",
    token,
  });
}

export function completeInterventionApi(token, interventionId) {
  return apiRequest(`/interventions/${interventionId}/complete`, {
    method: "PATCH",
    token,
  });
}

export function addInterventionNoteApi(token, interventionId, text) {
  return apiRequest(`/interventions/${interventionId}/notes`, {
    method: "POST",
    token,
    body: { text },
  });
}
