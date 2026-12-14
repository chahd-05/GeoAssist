const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const path = require("node:path");

const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({
  path: path.resolve(__dirname, "../../../.env"),
  quiet: true,
});

const User = require("../../src/models/User");
const Intervention = require("../../src/models/Intervention");

const apiUrl = process.env.QA_API_URL;
const databaseName = process.env.MONGO_DATABASE;
const testRunId = process.env.QA_RUN_ID;
const testDatabasePrefix = "geoassist_gv41_e2e_";
const password = process.env.QA_PASSWORD;

function mongoUri(name) {
  const username = encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_USERNAME
  );
  const secret = encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_PASSWORD
  );

  return `mongodb://${username}:${secret}@localhost:27017/${name}?authSource=admin`;
}

async function apiRequest(
  route,
  { method = "GET", token, body } = {}
) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${apiUrl}${route}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  return { status: response.status, body: payload };
}

async function login(email) {
  const result = await apiRequest("/auth/login", {
    method: "POST",
    body: { email, password },
  });

  assert.equal(result.status, 200, "isolated test account login should succeed");
  assert.ok(result.body.data?.token, "login should return an access token");
  return result.body.data.token;
}

let tokens;

before(async () => {
  assert.ok(
    databaseName?.startsWith(testDatabasePrefix),
    "integration tests require the dedicated GV-41 test database"
  );
  assert.ok(testRunId, "integration tests require a test-run marker");
  assert.ok(password, "integration tests require a generated test password");

  await mongoose.connect(mongoUri(databaseName), {
    serverSelectionTimeoutMS: 8000,
  });
  const marker = await mongoose.connection.db
    .collection("_gv41_test_runs")
    .findOne({ _id: testRunId, databaseName });
  assert.ok(marker, "test database ownership marker must match this run");

  tokens = {
    client: await login(process.env.QA_CLIENT_EMAIL),
    otherClient: await login(process.env.QA_OTHER_CLIENT_EMAIL),
    geoTechnician: await login(process.env.QA_GEO_TECH_EMAIL),
    deniedTechnician: await login(process.env.QA_DENIED_TECH_EMAIL),
    raceA: await login(process.env.QA_RACE_TECH_A_EMAIL),
    raceB: await login(process.env.QA_RACE_TECH_B_EMAIL),
    lifecycle: await login(process.env.QA_LIFECYCLE_TECH_EMAIL),
    active: await login(process.env.QA_ACTIVE_TECH_EMAIL),
  };
});

after(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test("authentication, authorization, and invalid requests return expected statuses", async () => {
  const unauthenticated = await apiRequest("/interventions");
  assert.equal(unauthenticated.status, 401);

  const unauthenticatedStatistics = await apiRequest(
    "/interventions/statistics"
  );
  assert.equal(unauthenticatedStatistics.status, 401);

  const technicianStatistics = await apiRequest(
    "/interventions/statistics",
    { token: tokens.raceA }
  );
  assert.equal(technicianStatistics.status, 403);

  const clientTechnicianRoute = await apiRequest(
    "/technicians/me/nearby-interventions?radiusKm=5",
    { token: tokens.client }
  );
  assert.equal(clientTechnicianRoute.status, 403);

  const technicianClientRoute = await apiRequest("/interventions", {
    token: tokens.raceA,
  });
  assert.equal(technicianClientRoute.status, 403);

  const invalidIntervention = await apiRequest("/interventions", {
    method: "POST",
    token: tokens.client,
    body: {},
  });
  assert.equal(invalidIntervention.status, 400);

  const invalidRadius = await apiRequest(
    "/technicians/me/nearby-interventions?radiusKm=not-a-number",
    { token: tokens.raceA }
  );
  assert.equal(invalidRadius.status, 400);

  const malformedId = await apiRequest(
    "/interventions/not-an-id/start",
    { method: "PATCH", token: tokens.raceA }
  );
  assert.equal(malformedId.status, 400);

  const unknownId = await apiRequest(
    "/interventions/000000000000000000000000/start",
    { method: "PATCH", token: tokens.raceA }
  );
  assert.equal(unknownId.status, 404);
});

test("client statistics include only owned records and apply period/sector filters", async () => {
  const currentDate = process.env.QA_STATS_CURRENT_DATE;
  const historicalDate = process.env.QA_STATS_HISTORICAL_DATE;
  const activeSectorId = process.env.QA_STATS_ACTIVE_SECTOR_ID;
  const inactiveSectorId = process.env.QA_STATS_INACTIVE_SECTOR_ID;
  const currentPeriod =
    `/interventions/statistics?startDate=${currentDate}&endDate=${currentDate}`;

  const current = await apiRequest(currentPeriod, { token: tokens.client });
  assert.equal(current.status, 200);
  assert.deepEqual(current.body.data.summary, {
    totalInterventions: 3,
    completedInterventions: 2,
    averageResolutionTime: 60,
  });
  assert.equal(current.body.data.sectors.length, 1);
  assert.equal(
    current.body.data.sectors[0].secteurId,
    activeSectorId
  );
  assert.equal(current.body.data.sectors[0].secteurIsActive, true);

  const allSectors = await apiRequest(
    `/interventions/statistics?startDate=${historicalDate}&endDate=${currentDate}`,
    { token: tokens.client }
  );
  assert.equal(allSectors.status, 200);
  assert.deepEqual(allSectors.body.data.summary, {
    totalInterventions: 4,
    completedInterventions: 2,
    averageResolutionTime: 60,
  });
  assert.equal(allSectors.body.data.sectors.length, 2);

  const inactiveHistory = await apiRequest(
    `/interventions/statistics?startDate=${historicalDate}&endDate=${historicalDate}&secteurId=${inactiveSectorId}`,
    { token: tokens.client }
  );
  assert.equal(inactiveHistory.status, 200);
  assert.deepEqual(inactiveHistory.body.data.summary, {
    totalInterventions: 1,
    completedInterventions: 0,
    averageResolutionTime: null,
  });
  assert.equal(inactiveHistory.body.data.sectors[0].secteurIsActive, false);
  assert.equal(
    inactiveHistory.body.data.sectors[0].averageResolutionTime,
    null
  );

  const activeSectorOnly = await apiRequest(
    `${currentPeriod}&secteurId=${activeSectorId}`,
    { token: tokens.client }
  );
  assert.equal(activeSectorOnly.status, 200);
  assert.equal(activeSectorOnly.body.data.summary.totalInterventions, 3);

  const inactiveSectorOutsidePeriod = await apiRequest(
    `${currentPeriod}&secteurId=${inactiveSectorId}`,
    { token: tokens.client }
  );
  assert.equal(inactiveSectorOutsidePeriod.status, 200);
  assert.equal(
    inactiveSectorOutsidePeriod.body.data.summary.totalInterventions,
    0
  );
  assert.ok(
    inactiveSectorOutsidePeriod.body.data.availableSectors.some(
      (sector) =>
        sector.secteurId === inactiveSectorId && sector.isActive === false
    )
  );

  const otherClient = await User.findOne({
    email: process.env.QA_OTHER_CLIENT_EMAIL,
  }).select("_id");
  const otherClientOwnStatistics = await apiRequest(currentPeriod, {
    token: tokens.otherClient,
  });
  assert.equal(otherClientOwnStatistics.status, 200);
  assert.equal(
    otherClientOwnStatistics.body.data.summary.totalInterventions,
    1
  );

  const clientIdSpoof = await apiRequest(
    `${currentPeriod}&clientId=${otherClient._id}`,
    { token: tokens.client }
  );
  assert.equal(clientIdSpoof.status, 200);
  assert.equal(clientIdSpoof.body.data.summary.totalInterventions, 3);
  assert.deepEqual(
    clientIdSpoof.body.data.sectors.map((sector) => sector.secteurId),
    [activeSectorId]
  );

  const emptyPeriod = await apiRequest(
    "/interventions/statistics?startDate=2099-01-01&endDate=2099-01-31",
    { token: tokens.client }
  );
  assert.equal(emptyPeriod.status, 200);
  assert.deepEqual(emptyPeriod.body.data.summary, {
    totalInterventions: 0,
    completedInterventions: 0,
    averageResolutionTime: null,
  });
  assert.deepEqual(emptyPeriod.body.data.sectors, []);

  const invalidFilters = [
    "/interventions/statistics?startDate=2025-01-15",
    "/interventions/statistics?startDate=2025-02-30&endDate=2025-03-01",
    "/interventions/statistics?startDate=2025-01-16&endDate=2025-01-15",
    `${currentPeriod}&secteurId=not-a-sector-id`,
  ];
  for (const route of invalidFilters) {
    const invalidResponse = await apiRequest(route, { token: tokens.client });
    assert.equal(invalidResponse.status, 400);
  }
});

test("nearby search sorts within-radius results and rejects active technicians", async () => {
  const nearby = await apiRequest(
    "/technicians/me/nearby-interventions?radiusKm=5",
    { token: tokens.raceA }
  );
  assert.equal(nearby.status, 200);

  const results = nearby.body.data.interventions;
  const titles = results.map((item) => item.title);
  assert.ok(titles.includes(process.env.QA_RACE_TARGET_TITLE));
  assert.ok(titles.includes(process.env.QA_RACE_SECOND_TITLE));
  assert.ok(!titles.includes(process.env.QA_GEO_FAR_TITLE));
  assert.deepEqual(
    results.map((item) => item.distanceKm),
    [...results.map((item) => item.distanceKm)].sort((a, b) => a - b)
  );

  const activeTechnicianSearch = await apiRequest(
    "/technicians/me/nearby-interventions?radiusKm=5",
    { token: tokens.active }
  );
  assert.equal(activeTechnicianSearch.status, 409);
});

test("two technicians racing for one intervention create one assignment", async () => {
  const target = await Intervention.findOne({
    title: process.env.QA_RACE_TARGET_TITLE,
  }).select("_id status");
  assert.ok(target, "race fixture must exist");

  const [responseA, responseB] = await Promise.all([
    apiRequest(
      `/technicians/me/interventions/${target._id}/assign`,
      { method: "POST", token: tokens.raceA, body: { radiusKm: 5 } }
    ),
    apiRequest(
      `/technicians/me/interventions/${target._id}/assign`,
      { method: "POST", token: tokens.raceB, body: { radiusKm: 5 } }
    ),
  ]);
  const responses = [
    { technician: "A", ...responseA },
    { technician: "B", ...responseB },
  ];

  assert.deepEqual(
    responses.map((response) => response.status).sort((a, b) => a - b),
    [200, 409]
  );
  const winner = responses.find((response) => response.status === 200);
  const winnerUser = await User.findOne({
    email:
      winner.technician === "A"
        ? process.env.QA_RACE_TECH_A_EMAIL
        : process.env.QA_RACE_TECH_B_EMAIL,
  }).select("_id");

  const verificationConnection = await mongoose
    .createConnection(mongoUri(databaseName), {
      serverSelectionTimeoutMS: 8000,
    })
    .asPromise();

  try {
    const VerifiedIntervention = verificationConnection.model(
      "Intervention",
      Intervention.schema
    );
    const VerifiedUser = verificationConnection.model("User", User.schema);
    const saved = await VerifiedIntervention.findById(target._id).lean();
    const assignedEvents = saved.statusHistory.filter(
      (event) => event.status === "AFFECTEE"
    );

    assert.equal(saved.status, "AFFECTEE");
    assert.equal(saved.technicianId.toString(), winnerUser._id.toString());
    assert.equal(
      saved.activeTechnicianId.toString(),
      winnerUser._id.toString()
    );
    assert.equal(assignedEvents.length, 1);
    assert.equal(
      assignedEvents[0].actorId.toString(),
      winnerUser._id.toString()
    );
    assert.ok(assignedEvents[0].createdAt instanceof Date);

    const raceUsers = await VerifiedUser.find({
      email: {
        $in: [
          process.env.QA_RACE_TECH_A_EMAIL,
          process.env.QA_RACE_TECH_B_EMAIL,
        ],
      },
    }).select("_id");
    const activeCounts = await Promise.all(
      raceUsers.map((user) =>
        VerifiedIntervention.countDocuments({
          technicianId: user._id,
          status: { $in: ["AFFECTEE", "EN_COURS"] },
        })
      )
    );
    assert.equal(activeCounts.reduce((sum, count) => sum + count, 0), 1);

    const loser = responses.find((response) => response.status === 409);
    const loserToken = loser.technician === "A" ? tokens.raceA : tokens.raceB;
    const duplicateClaim = await apiRequest(
      `/technicians/me/interventions/${target._id}/assign`,
      { method: "POST", token: loserToken, body: { radiusKm: 5 } }
    );
    assert.equal(duplicateClaim.status, 409);

    const winnerToken =
      winner.technician === "A" ? tokens.raceA : tokens.raceB;
    const secondTarget = await VerifiedIntervention.findOne({
      title: process.env.QA_RACE_SECOND_TITLE,
    }).select("_id");
    assert.ok(secondTarget, "second race fixture must exist");
    const secondClaim = await apiRequest(
      `/technicians/me/interventions/${secondTarget._id}/assign`,
      { method: "POST", token: winnerToken, body: { radiusKm: 5 } }
    );
    assert.equal(secondClaim.status, 409);

    const secondTargetAfter = await VerifiedIntervention.findOne({
      title: process.env.QA_RACE_SECOND_TITLE,
    }).lean();
    assert.equal(secondTargetAfter.status, "A_PRENDRE_EN_CHARGE");
    assert.equal(secondTargetAfter.technicianId, null);
  } finally {
    await verificationConnection.close();
  }
});

test("lifecycle transitions are atomic, recorded, and release the active lock", async () => {
  const target = await Intervention.findOne({
    title: process.env.QA_LIFECYCLE_TARGET_TITLE,
  }).select("_id technicianId status");
  const lifecycleUser = await User.findOne({
    email: process.env.QA_LIFECYCLE_TECH_EMAIL,
  }).select("_id");
  assert.ok(target && lifecycleUser);

  const clientStart = await apiRequest(
    `/interventions/${target._id}/start`,
    { method: "PATCH", token: tokens.client }
  );
  assert.equal(clientStart.status, 403);

  const unrelatedTechnicianStart = await apiRequest(
    `/interventions/${target._id}/start`,
    { method: "PATCH", token: tokens.raceA }
  );
  assert.equal(unrelatedTechnicianStart.status, 403);

  const directCompletion = await apiRequest(
    `/interventions/${target._id}/complete`,
    { method: "PATCH", token: tokens.lifecycle }
  );
  assert.equal(directCompletion.status, 409);

  const unsupportedReopen = await apiRequest(
    `/interventions/${target._id}/reopen`,
    { method: "PATCH", token: tokens.lifecycle }
  );
  assert.equal(unsupportedReopen.status, 404);

  const concurrentStarts = await Promise.all([
    apiRequest(`/interventions/${target._id}/start`, {
      method: "PATCH",
      token: tokens.lifecycle,
    }),
    apiRequest(`/interventions/${target._id}/start`, {
      method: "PATCH",
      token: tokens.lifecycle,
    }),
  ]);
  assert.deepEqual(
    concurrentStarts.map((response) => response.status).sort((a, b) => a - b),
    [200, 409]
  );

  const started = await Intervention.findById(target._id).lean();
  assert.equal(started.status, "EN_COURS");
  const startedEvents = started.statusHistory.filter(
    (event) => event.status === "EN_COURS"
  );
  assert.equal(startedEvents.length, 1);
  assert.equal(
    startedEvents[0].actorId.toString(),
    lifecycleUser._id.toString()
  );
  assert.ok(startedEvents[0].createdAt instanceof Date);

  const repeatedStart = await apiRequest(
    `/interventions/${target._id}/start`,
    { method: "PATCH", token: tokens.lifecycle }
  );
  assert.equal(repeatedStart.status, 409);

  const concurrentCompletions = await Promise.all([
    apiRequest(`/interventions/${target._id}/complete`, {
      method: "PATCH",
      token: tokens.lifecycle,
    }),
    apiRequest(`/interventions/${target._id}/complete`, {
      method: "PATCH",
      token: tokens.lifecycle,
    }),
  ]);
  assert.deepEqual(
    concurrentCompletions
      .map((response) => response.status)
      .sort((a, b) => a - b),
    [200, 409]
  );

  const completed = await Intervention.findById(target._id).lean();
  const completionEvents = completed.statusHistory.filter(
    (event) => event.status === "TERMINEE"
  );
  assert.equal(completed.status, "TERMINEE");
  assert.ok(completed.closedAt instanceof Date);
  assert.equal(completionEvents.length, 1);
  assert.equal(
    completionEvents[0].actorId.toString(),
    lifecycleUser._id.toString()
  );
  assert.ok(completionEvents[0].createdAt instanceof Date);
  assert.ok(
    completed.statusHistory.every(
      (event, index, history) =>
        index === 0 || event.createdAt >= history[index - 1].createdAt
    )
  );
  assert.equal(completed.activeTechnicianId, undefined);
  assert.equal(
    completed.technicianId.toString(),
    lifecycleUser._id.toString()
  );

  const repeatedCompletion = await apiRequest(
    `/interventions/${target._id}/complete`,
    { method: "PATCH", token: tokens.lifecycle }
  );
  assert.equal(repeatedCompletion.status, 409);

  const nextTarget = await Intervention.findOne({
    title: process.env.QA_LIFECYCLE_NEXT_TITLE,
  }).select("_id");
  assert.ok(nextTarget, "next lifecycle fixture must exist");
  const nextClaim = await apiRequest(
    `/technicians/me/interventions/${nextTarget._id}/assign`,
    {
      method: "POST",
      token: tokens.lifecycle,
      body: { radiusKm: 5 },
    }
  );
  assert.equal(nextClaim.status, 200);

  const technicianMissions = await apiRequest(
    "/technicians/me/interventions",
    { token: tokens.lifecycle }
  );
  assert.equal(technicianMissions.status, 200);
  assert.ok(
    technicianMissions.body.data.interventions.some(
      (item) =>
        item._id === target._id.toString() &&
        item.status === "TERMINEE" &&
        item.statusHistory.length === completed.statusHistory.length
    )
  );
});

test("history and notes preserve server authorship and enforce ownership", async () => {
  const target = await Intervention.findOne({
    title: process.env.QA_GEO_NEAR_TITLE,
  }).select("_id");
  const clientOwner = await User.findOne({
    email: process.env.QA_OTHER_CLIENT_EMAIL,
  }).select("_id");
  assert.ok(target && clientOwner);

  const noteText = "Integration test note with backend author and date";
  const noteResponse = await apiRequest(
    `/interventions/${target._id}/notes`,
    {
      method: "POST",
      token: tokens.otherClient,
      body: { text: noteText },
    }
  );
  assert.equal(noteResponse.status, 201);

  const note = noteResponse.body.data.intervention.notes.at(-1);
  assert.equal(note.text, noteText);
  assert.equal(note.authorId.name, "GV-41 E2E Other Client");
  assert.equal(note.authorId.role, "CLIENT");
  assert.ok(Number.isFinite(Date.parse(note.createdAt)));

  const otherClientHistory = await apiRequest("/interventions", {
    token: tokens.otherClient,
  });
  assert.equal(otherClientHistory.status, 200);
  const ownerView = otherClientHistory.body.data.interventions.find(
    (item) => item._id === target._id.toString()
  );
  assert.ok(ownerView);
  assert.equal(ownerView.statusHistory[0].actorId.name, "GV-41 E2E Other Client");
  assert.equal(ownerView.notes.at(-1).authorId.role, "CLIENT");

  const otherClientNote = await apiRequest(
    `/interventions/${target._id}/notes`,
    {
      method: "POST",
      token: tokens.client,
      body: { text: "Unauthorized client note" },
    }
  );
  assert.equal(otherClientNote.status, 403);

  const unrelatedTechnicianNote = await apiRequest(
    `/interventions/${target._id}/notes`,
    {
      method: "POST",
      token: tokens.geoTechnician,
      body: { text: "Unauthorized technician note" },
    }
  );
  assert.equal(unrelatedTechnicianNote.status, 403);

  const clientView = await apiRequest("/interventions", {
    token: tokens.client,
  });
  assert.equal(clientView.status, 200);
  assert.ok(
    !clientView.body.data.interventions.some(
      (item) => item._id === target._id.toString()
    )
  );

  const technicianView = await apiRequest(
    "/technicians/me/interventions",
    { token: tokens.geoTechnician }
  );
  assert.equal(technicianView.status, 200);
  assert.ok(
    !technicianView.body.data.interventions.some(
      (item) => item._id === target._id.toString()
    )
  );

  const closedTarget = await Intervention.findOne({
    title: process.env.QA_CLOSED_TARGET_TITLE,
  }).select("_id");
  assert.ok(closedTarget, "closed-note fixture must exist");
  const closedNote = await apiRequest(
    `/interventions/${closedTarget._id}/notes`,
    {
      method: "POST",
      token: tokens.otherClient,
      body: { text: "Closed intervention note" },
    }
  );
  assert.equal(closedNote.status, 409);

  const verificationConnection = await mongoose
    .createConnection(mongoUri(databaseName), {
      serverSelectionTimeoutMS: 8000,
    })
    .asPromise();

  try {
    const VerifiedIntervention = verificationConnection.model(
      "Intervention",
      Intervention.schema
    );
    verificationConnection.model("User", User.schema);
    const persisted = await VerifiedIntervention.findById(target._id)
      .populate("notes.authorId", "name role")
      .lean();
    assert.equal(persisted.notes.length, 1);
    assert.equal(persisted.notes[0].text, noteText);
    assert.equal(persisted.notes[0].authorId._id.toString(), clientOwner._id.toString());
    assert.ok(persisted.notes[0].createdAt instanceof Date);
  } finally {
    await verificationConnection.close();
  }
});
