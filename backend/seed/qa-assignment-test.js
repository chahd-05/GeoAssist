
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../../.env"),
});

const User = require("../src/models/User");
const Intervention = require("../src/models/Intervention");

const BASE_URL = "http://localhost:5000/api";
const PASSWORD = "GeoAssistQA@2026";
const RADIUS_KM = 5;

const TITLES = {
  raceA: "QA GV34 - Technician Race A",
  raceB: "QA GV34 - Technician Race B",
  shared: "QA GV34 - Shared Intervention Race",
  far: "QA GV34 - Outside Radius",
  active: "QA GV34 - Existing Active Mission",
};

const results = [];

const record = (name, passed, details = "") => {
  results.push({ name, passed });
  console.log(`${passed ? "PASS" : "FAIL"} - ${name}${details ? `: ${details}` : ""}`);
};

const connect = async () => {
  const uri = `mongodb://${process.env.MONGO_INITDB_ROOT_USERNAME}:${encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_PASSWORD
  )}@localhost:27017/${process.env.MONGO_DATABASE}?authSource=admin`;

  await mongoose.connect(uri);
};

const request = async (url, options = {}) => {
  const response = await fetch(`${BASE_URL}${url}`, options);
  const body = await response.json();

  return {
    status: response.status,
    body,
  };
};

const login = async (email) => {
  const response = await request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
    }),
  });

  if (response.status !== 200 || !response.body.data?.token) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(response.body)}`);
  }

  return response.body.data.token;
};

const assign = async (token, interventionId) => {
  return request(
    `/technicians/me/interventions/${interventionId}/assign`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ radiusKm: RADIUS_KM }),
    }
  );
};

const findIntervention = async (title) => {
  const intervention = await Intervention.findOne({ title });

  if (!intervention) {
    throw new Error(`Missing QA intervention: ${title}`);
  }

  return intervention;
};

const runTests = async () => {
  await connect();
  console.log("MongoDB connected.");

  const emails = [
    "qa.tech1@geoassist.test",
    "qa.tech2@geoassist.test",
    "qa.tech3@geoassist.test",
    "qa.tech4@geoassist.test",
  ];

  const accounts = {};

  for (const email of emails) {
    accounts[email] = await login(email);
  }

  record("All four QA technicians can login", true);

  const [raceA, raceB, shared, far, active] = await Promise.all(
    Object.values(TITLES).map(findIntervention)
  );

  const [tech1, tech2, tech3, tech4] = emails.map(
    (email) => accounts[email]
  );

  // Preconditions: race and shared interventions must be open.
  const openInterventions = [raceA, raceB, shared, far].every(
    (item) => item.status === "A_PRENDRE_EN_CHARGE"
  );

  if (!openInterventions || active.status !== "AFFECTEE") {
    throw new Error(
      "QA data is not in its initial state. Run qa-assignment-data.js first."
    );
  }

  // TEST 1: One technician requests two different interventions concurrently.
  console.log("\nTEST 1 - Same technician, two simultaneous assignments");

  const raceResults = await Promise.all([
    assign(tech1, raceA._id),
    assign(tech1, raceB._id),
  ]);

  const raceStatuses = raceResults.map((item) => item.status).sort();

  record(
    "Exactly one assignment succeeds for the same technician",
    raceStatuses[0] === 200 && raceStatuses[1] === 409,
    `HTTP ${raceResults.map((item) => item.status).join(" / ")}`
  );

  const tech1ActiveCount = await Intervention.countDocuments({
    technicianId: (await User.findOne({ email: emails[0] }))._id,
    status: { $in: ["AFFECTEE", "EN_COURS"] },
  });

  record(
    "Technician 1 has exactly one active mission",
    tech1ActiveCount === 1,
    `Active missions: ${tech1ActiveCount}`
  );

  // TEST 2: Two technicians compete for the same intervention.
  console.log("\nTEST 2 - Two technicians, one intervention");

  const sharedResults = await Promise.all([
    assign(tech2, shared._id),
    assign(tech3, shared._id),
  ]);

  const sharedStatuses = sharedResults.map((item) => item.status).sort();

  record(
    "Exactly one technician wins the shared intervention",
    sharedStatuses[0] === 200 && sharedStatuses[1] === 409,
    `HTTP ${sharedResults.map((item) => item.status).join(" / ")}`
  );

  const sharedAfter = await Intervention.findById(shared._id);

  const winnerIndex = sharedResults.findIndex(
    (item) => item.status === 200
  );

  const winnerEmail = emails[winnerIndex + 1];
  const winner = await User.findOne({ email: winnerEmail });

  record(
    "Shared intervention has one assigned technician",
    sharedAfter.status === "AFFECTEE" &&
      sharedAfter.technicianId.toString() === winner._id.toString() &&
      sharedAfter.activeTechnicianId.toString() === winner._id.toString()
  );

  // TEST 3: Use the losing technician from test 2 for the radius test.
  console.log("\nTEST 3 - Intervention outside the radius");

  const losingEmail = emails[
    sharedResults[0].status === 409 ? 1 : 2
  ];

  const freeTechToken = accounts[losingEmail];
  const farResult = await assign(freeTechToken, far._id);

  record(
    "Outside-radius assignment is rejected",
    farResult.status === 409,
    `HTTP ${farResult.status}`
  );

  // TEST 4: Technician 4 already has an active mission.
  console.log("\nTEST 4 - Technician already has an active mission");

  const activeResult = await assign(tech4, far._id);

  record(
    "Technician with an active mission receives 409",
    activeResult.status === 409,
    `HTTP ${activeResult.status}`
  );

  // Verify history and database state.
  console.log("\nDATABASE VERIFICATION");

  const assignedRace = await Intervention.findOne({
    _id: { $in: [raceA._id, raceB._id] },
    technicianId: (await User.findOne({ email: emails[0] }))._id,
  });

  const raceHistory = assignedRace?.statusHistory || [];
  const lastRaceEvent = raceHistory[raceHistory.length - 1];

  record(
    "Assignment history records the correct actor and status",
    assignedRace?.status === "AFFECTEE" &&
      lastRaceEvent?.status === "AFFECTEE" &&
      lastRaceEvent?.actorId.toString() ===
        assignedRace.technicianId.toString() &&
      lastRaceEvent?.createdAt instanceof Date
  );

  const farAfter = await Intervention.findById(far._id);

  record(
    "Rejected outside-radius intervention remains open",
    farAfter.status === "A_PRENDRE_EN_CHARGE" &&
      farAfter.technicianId === null
  );

  console.log("\n========== QA SUMMARY ==========");

  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} - ${result.name}`);
  }

  const passed = results.filter((item) => item.passed).length;
  const failed = results.length - passed;

  console.log(`\nPassed: ${passed}/${results.length}`);
  console.log(`Failed: ${failed}/${results.length}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
};

runTests()
  .catch((error) => {
    console.error("\nQA test runner failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });