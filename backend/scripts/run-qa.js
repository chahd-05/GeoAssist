const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const net = require("node:net");
const path = require("node:path");

const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
  quiet: true,
});

const User = require("../src/models/User");
const Site = require("../src/models/Site");
const Secteur = require("../src/models/Secteur");
const Intervention = require("../src/models/Intervention");

const REPOSITORY_ROOT = path.resolve(__dirname, "../..");
const BACKEND_ROOT = path.resolve(__dirname, "..");
const FRONTEND_ROOT = path.join(REPOSITORY_ROOT, "frontend");
const DATABASE_PREFIX = "geoassist_gv41_e2e_";
const MARKER_COLLECTION = "_gv41_test_runs";
const STATISTICS_CURRENT_DATE = "2025-01-15";
const STATISTICS_HISTORICAL_DATE = "2024-12-15";
const mode = process.argv[2] || "all";

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function requiredEnvironment() {
  const required = [
    "MONGO_INITDB_ROOT_USERNAME",
    "MONGO_INITDB_ROOT_PASSWORD",
    "MONGO_DATABASE",
    "JWT_SECRET",
  ];

  if (required.some((key) => !process.env[key])) {
    throw new Error("Required MongoDB/JWT environment is incomplete.");
  }
}

function mongoUri(databaseName) {
  const username = encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_USERNAME
  );
  const password = encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_PASSWORD
  );

  return `mongodb://${username}:${password}@localhost:27017/${databaseName}?authSource=admin`;
}

async function assertDatabaseAbsent(databaseName) {
  if (
    !databaseName.startsWith(DATABASE_PREFIX) ||
    databaseName === process.env.MONGO_DATABASE
  ) {
    throw new Error("Refusing to use a database outside the GV-41 test namespace.");
  }

  const adminConnection = await mongoose
    .createConnection(mongoUri("admin"), {
      serverSelectionTimeoutMS: 8000,
    })
    .asPromise();

  try {
    const result = await adminConnection.db
      .admin()
      .listDatabases({ nameOnly: true });

    if (result.databases.some((database) => database.name === databaseName)) {
      throw new Error("Generated GV-41 test database already exists; refusing to write.");
    }
  } finally {
    await adminConnection.close();
  }
}

function getFreePort(excludedPorts = new Set()) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();

    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();

      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        if (excludedPorts.has(port)) {
          getFreePort(excludedPorts).then(resolve, reject);
          return;
        }

        resolve(port);
      });
    });
  });
}

function point(longitude, latitude) {
  return {
    type: "Point",
    coordinates: [longitude, latitude],
  };
}

function makeIntervention({
  title,
  clientId,
  siteId,
  secteurId,
  coordinates,
  createdAt: fixtureCreatedAt,
  closedAt: fixtureClosedAt,
  status = "A_PRENDRE_EN_CHARGE",
  technicianId = null,
}) {
  const createdAt = fixtureCreatedAt || new Date(Date.now() - 4000);
  const statusHistory = [
    {
      status: "A_PRENDRE_EN_CHARGE",
      actorId: clientId,
      createdAt,
    },
  ];

  if (status === "AFFECTEE" || status === "EN_COURS" || status === "TERMINEE") {
    statusHistory.push({
      status: "AFFECTEE",
      actorId: technicianId,
      createdAt: new Date(createdAt.getTime() + 1000),
    });
  }

  if (status === "EN_COURS" || status === "TERMINEE") {
    statusHistory.push({
      status: "EN_COURS",
      actorId: technicianId,
      createdAt: new Date(createdAt.getTime() + 2000),
    });
  }

  if (status === "TERMINEE") {
    statusHistory.push({
      status: "TERMINEE",
      actorId: technicianId,
      createdAt: new Date(createdAt.getTime() + 3000),
    });
  }

  return {
    title,
    description: `Isolated GV-41 test fixture: ${title}`,
    clientId,
    siteId,
    secteurId,
    location: point(coordinates[0], coordinates[1]),
    status,
    technicianId,
    createdAt,
    updatedAt: createdAt,
    ...(status === "AFFECTEE" || status === "EN_COURS"
      ? { activeTechnicianId: technicianId }
      : {}),
    ...(status === "TERMINEE"
      ? {
          closedAt:
            fixtureClosedAt || new Date(createdAt.getTime() + 3000),
        }
      : {}),
    statusHistory,
    notes: [],
  };
}

async function createFixtures(runId, password) {
  await Promise.all([
    User.init(),
    Site.init(),
    Secteur.init(),
    Intervention.init(),
  ]);

  const passwordHash = await bcrypt.hash(password, 10);
  const email = (role) => `gv41-${runId}-${role}@geoassist.test`;

  const [
    client,
    otherClient,
    geoTechnician,
    deniedTechnician,
    raceTechnicianA,
    raceTechnicianB,
    lifecycleTechnician,
    activeTechnician,
  ] = await User.create([
    {
      name: "GV-41 E2E Client",
      email: email("client"),
      passwordHash,
      role: "CLIENT",
      isActive: true,
    },
    {
      name: "GV-41 E2E Other Client",
      email: email("other-client"),
      passwordHash,
      role: "CLIENT",
      isActive: true,
    },
    {
      name: "GV-41 E2E Geolocation Technician",
      email: email("geo-tech"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
    },
    {
      name: "GV-41 E2E Denied Technician",
      email: email("denied-tech"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
    },
    {
      name: "GV-41 E2E Race Technician A",
      email: email("race-a"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
      location: point(20, 20),
      positionUpdatedAt: new Date(),
    },
    {
      name: "GV-41 E2E Race Technician B",
      email: email("race-b"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
      location: point(20, 20),
      positionUpdatedAt: new Date(),
    },
    {
      name: "GV-41 E2E Lifecycle Technician",
      email: email("lifecycle-tech"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
      location: point(30, 30),
      positionUpdatedAt: new Date(),
    },
    {
      name: "GV-41 E2E Active Technician",
      email: email("active-tech"),
      passwordHash,
      role: "TECHNICIEN",
      isActive: true,
      availability: true,
      location: point(40, 40),
      positionUpdatedAt: new Date(),
    },
  ]);

  const suffix = runId.replace(/[^A-Z0-9]/gi, "").slice(-10);
  const secteur = await Secteur.create({
    code: `GV41${suffix}`,
    label: "GV-41 isolated E2E sector",
    isActive: true,
  });
  const inactiveSecteur = await Secteur.create({
    code: `GV41H${suffix}`,
    label: "GV-41 historical inactive sector",
    isActive: false,
  });

  const [
    clientSite,
    otherClientNearSite,
    otherClientFarSite,
    raceSite,
    lifecycleSite,
    activeSite,
    inactiveClientSite,
  ] = await Site.create([
    {
      name: "E2E Client Site",
      address: "Isolated client test site",
      location: point(50, 50),
      clientId: client._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Nearby Site",
      address: "Isolated nearby test site",
      location: point(0, 0),
      clientId: otherClient._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Far Site",
      address: "Isolated far test site",
      location: point(10, 10),
      clientId: otherClient._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Race Site",
      address: "Isolated race test site",
      location: point(20, 20),
      clientId: otherClient._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Lifecycle Site",
      address: "Isolated lifecycle test site",
      location: point(30, 30),
      clientId: otherClient._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Active Site",
      address: "Isolated active mission test site",
      location: point(40, 40),
      clientId: otherClient._id,
      secteurId: secteur._id,
    },
    {
      name: "E2E Historical Site",
      address: "Isolated historical statistics site",
      location: point(51, 51),
      clientId: client._id,
      secteurId: inactiveSecteur._id,
    },
  ]);

  const fixtureTitles = {
    geoNear: "E2E GEO NEAR",
    geoFar: "E2E GEO FAR",
    geoLifecycle: "E2E GEO LIFECYCLE",
    raceTarget: "E2E RACE TARGET",
    raceSecond: "E2E RACE SECOND",
    lifecycleTarget: "E2E LIFECYCLE TARGET",
    lifecycleNext: "E2E LIFECYCLE NEXT",
    activeTarget: "E2E ACTIVE TARGET",
    closedTarget: "E2E CLOSED TARGET",
    statisticsCompleted30: "E2E STATISTICS COMPLETED 30",
    statisticsCompleted90: "E2E STATISTICS COMPLETED 90",
    statisticsOpen: "E2E STATISTICS OPEN",
    statisticsInactiveOpen: "E2E STATISTICS INACTIVE OPEN",
  };

  await Intervention.create([
    makeIntervention({
      title: fixtureTitles.geoNear,
      clientId: otherClient._id,
      siteId: otherClientNearSite._id,
      secteurId: secteur._id,
      coordinates: [0.01, 0.01],
    }),
    makeIntervention({
      title: fixtureTitles.geoFar,
      clientId: otherClient._id,
      siteId: otherClientFarSite._id,
      secteurId: secteur._id,
      coordinates: [10, 10],
    }),
    makeIntervention({
      title: fixtureTitles.geoLifecycle,
      clientId: otherClient._id,
      siteId: otherClientNearSite._id,
      secteurId: secteur._id,
      coordinates: [0.02, 0.02],
    }),
    makeIntervention({
      title: fixtureTitles.raceTarget,
      clientId: otherClient._id,
      siteId: raceSite._id,
      secteurId: secteur._id,
      coordinates: [20.01, 20.01],
    }),
    makeIntervention({
      title: fixtureTitles.raceSecond,
      clientId: otherClient._id,
      siteId: raceSite._id,
      secteurId: secteur._id,
      coordinates: [20.02, 20.02],
    }),
    makeIntervention({
      title: fixtureTitles.lifecycleTarget,
      clientId: otherClient._id,
      siteId: lifecycleSite._id,
      secteurId: secteur._id,
      coordinates: [30.01, 30.01],
      status: "AFFECTEE",
      technicianId: lifecycleTechnician._id,
    }),
    makeIntervention({
      title: fixtureTitles.lifecycleNext,
      clientId: otherClient._id,
      siteId: lifecycleSite._id,
      secteurId: secteur._id,
      coordinates: [30.02, 30.02],
    }),
    makeIntervention({
      title: fixtureTitles.activeTarget,
      clientId: otherClient._id,
      siteId: activeSite._id,
      secteurId: secteur._id,
      coordinates: [40.01, 40.01],
      status: "AFFECTEE",
      technicianId: activeTechnician._id,
    }),
    makeIntervention({
      title: fixtureTitles.closedTarget,
      clientId: otherClient._id,
      siteId: otherClientNearSite._id,
      secteurId: secteur._id,
      coordinates: [0.03, 0.03],
      status: "TERMINEE",
      technicianId: lifecycleTechnician._id,
    }),
  ]);

  const statisticsFixtures = [
    {
      title: fixtureTitles.statisticsCompleted30,
      siteId: clientSite._id,
      secteurId: secteur._id,
      createdAt: new Date(`${STATISTICS_CURRENT_DATE}T08:00:00.000Z`),
      closedAt: new Date(`${STATISTICS_CURRENT_DATE}T08:30:00.000Z`),
      status: "TERMINEE",
      technicianId: lifecycleTechnician._id,
    },
    {
      title: fixtureTitles.statisticsCompleted90,
      siteId: clientSite._id,
      secteurId: secteur._id,
      createdAt: new Date(`${STATISTICS_CURRENT_DATE}T09:00:00.000Z`),
      closedAt: new Date(`${STATISTICS_CURRENT_DATE}T10:30:00.000Z`),
      status: "TERMINEE",
      technicianId: lifecycleTechnician._id,
    },
    {
      title: fixtureTitles.statisticsOpen,
      siteId: clientSite._id,
      secteurId: secteur._id,
      createdAt: new Date(`${STATISTICS_CURRENT_DATE}T11:00:00.000Z`),
      status: "A_PRENDRE_EN_CHARGE",
    },
    {
      title: fixtureTitles.statisticsInactiveOpen,
      siteId: inactiveClientSite._id,
      secteurId: inactiveSecteur._id,
      createdAt: new Date(`${STATISTICS_HISTORICAL_DATE}T12:00:00.000Z`),
      status: "A_PRENDRE_EN_CHARGE",
    },
  ];
  await Intervention.collection.insertMany(
    [
      ...statisticsFixtures.map((fixture) =>
        makeIntervention({
          ...fixture,
          clientId: client._id,
          coordinates: fixture.secteurId.equals(inactiveSecteur._id)
            ? [51, 51]
            : [50, 50],
        })
      ),
      makeIntervention({
        title: "E2E STATISTICS OTHER CLIENT",
        clientId: otherClient._id,
        siteId: otherClientNearSite._id,
        secteurId: secteur._id,
        coordinates: [0.01, 0.01],
        createdAt: new Date(`${STATISTICS_CURRENT_DATE}T12:00:00.000Z`),
        closedAt: new Date(`${STATISTICS_CURRENT_DATE}T13:00:00.000Z`),
        status: "TERMINEE",
        technicianId: lifecycleTechnician._id,
      }),
    ]
  );

  return {
    clientEmail: client.email,
    otherClientEmail: otherClient.email,
    geoTechnicianEmail: geoTechnician.email,
    deniedTechnicianEmail: deniedTechnician.email,
    raceTechnicianAEmail: raceTechnicianA.email,
    raceTechnicianBEmail: raceTechnicianB.email,
    lifecycleTechnicianEmail: lifecycleTechnician.email,
    activeTechnicianEmail: activeTechnician.email,
    clientSiteLabel: `${clientSite.name} — ${clientSite.address}`,
    statisticsActiveSectorId: secteur._id.toString(),
    statisticsInactiveSectorId: inactiveSecteur._id.toString(),
    fixtureTitles,
  };
}

function startOwnedProcess(label, executable, args, options) {
  const child = spawn(executable, args, {
    ...options,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  child.outputTail = "";
  child.spawnError = null;
  const collect = (chunk) => {
    child.outputTail = `${child.outputTail}${chunk.toString()}`.slice(-8000);
  };

  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  child.once("error", (error) => {
    child.spawnError = error;
  });

  return { label, child };
}

function safeProcessOutput(output) {
  return output
    .replace(/mongodb:\/\/[^\s"'`]+/gi, "mongodb://[redacted]")
    .replace(/(password|token|secret)\s*[:=]\s*\S+/gi, "$1=[redacted]");
}

async function waitForHttp(url, ownedProcess, timeoutMs = 30000) {
  const startedAt = Date.now();
  let lastError;

  while (Date.now() - startedAt < timeoutMs) {
    if (ownedProcess.child.spawnError) {
      throw new Error(`${ownedProcess.label} failed to spawn.`);
    }

    if (ownedProcess.child.exitCode !== null) {
      throw new Error(
        `${ownedProcess.label} exited before readiness (code ${ownedProcess.child.exitCode}).\n` +
          safeProcessOutput(ownedProcess.child.outputTail)
      );
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await delay(250);
  }

  throw new Error(
    `${ownedProcess.label} did not become ready (${lastError?.name || "timeout"}).\n` +
      safeProcessOutput(ownedProcess.child.outputTail)
  );
}

async function runChild(executable, args, options, label) {
  await new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      ...options,
      stdio: "inherit",
      windowsHide: true,
    });

    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${label} failed (exit ${code ?? signal}).`));
    });
  });
}

async function stopOwnedProcess(ownedProcess) {
  if (!ownedProcess || ownedProcess.child.spawnError) return;

  const child = ownedProcess.child;
  const hasExited = () =>
    child.exitCode !== null || child.signalCode !== null;
  if (hasExited()) return;

  const exited = new Promise((resolve) => {
    child.once("exit", resolve);
  });
  child.kill("SIGTERM");

  await Promise.race([exited, delay(5000)]);

  if (!hasExited()) {
    child.kill("SIGKILL");
    await exited;
  }
}

async function verifyAndDropDatabase(databaseName, runId) {
  if (
    !databaseName.startsWith(DATABASE_PREFIX) ||
    databaseName === process.env.MONGO_DATABASE
  ) {
    throw new Error("Refusing cleanup outside the dedicated GV-41 test namespace.");
  }

  const cleanupConnection = await mongoose
    .createConnection(mongoUri(databaseName), {
      serverSelectionTimeoutMS: 8000,
    })
    .asPromise();

  try {
    const marker = await cleanupConnection.db
      .collection(MARKER_COLLECTION)
      .findOne({ _id: runId });

    if (marker?.databaseName !== databaseName || marker?.runId !== runId) {
      throw new Error("Test database ownership marker did not match; cleanup refused.");
    }

    await cleanupConnection.dropDatabase();
  } finally {
    await cleanupConnection.close();
  }

  const adminConnection = await mongoose
    .createConnection(mongoUri("admin"), {
      serverSelectionTimeoutMS: 8000,
    })
    .asPromise();

  try {
    const result = await adminConnection.db
      .admin()
      .listDatabases({ nameOnly: true });

    if (result.databases.some((database) => database.name === databaseName)) {
      throw new Error("Owned GV-41 test database remains after cleanup.");
    }
  } finally {
    await adminConnection.close();
  }

  console.log("Isolated GV-41 database cleanup verified.");
}

async function run() {
  if (!["e2e", "integration", "all"].includes(mode)) {
    throw new Error("Usage: node scripts/run-qa.js [e2e|integration|all]");
  }

  requiredEnvironment();

  const runId = `${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${crypto.randomBytes(4).toString("hex")}`;
  const databaseName = `${DATABASE_PREFIX}${runId}`;
  const password = crypto.randomBytes(24).toString("base64url");
  let databaseOwned = false;
  let apiProcess;
  let frontendProcess;
  let e2ePassed = false;
  const suiteFailures = [];
  let failure;

  try {
    await assertDatabaseAbsent(databaseName);
    await mongoose.connect(mongoUri(databaseName), {
      serverSelectionTimeoutMS: 8000,
    });

    await mongoose.connection.db.collection(MARKER_COLLECTION).insertOne({
      _id: runId,
      runId,
      databaseName,
      createdAt: new Date(),
    });
    databaseOwned = true;

    const fixtures = await createFixtures(runId, password);
    const apiPort = await getFreePort();
    const frontendPort =
      mode === "integration"
        ? null
        : await getFreePort(new Set([apiPort]));
    const apiUrl = `http://127.0.0.1:${apiPort}/api`;
    const frontendUrl = frontendPort
      ? `http://127.0.0.1:${frontendPort}`
      : null;

    apiProcess = startOwnedProcess(
      "Isolated API",
      process.execPath,
      [path.join(BACKEND_ROOT, "src/server.js")],
      {
        cwd: BACKEND_ROOT,
        env: {
          ...process.env,
          MONGO_DATABASE: databaseName,
          PORT: String(apiPort),
          NODE_ENV: "test",
        },
      }
    );
    await waitForHttp(`${apiUrl}/health`, apiProcess);

    if (frontendPort) {
      frontendProcess = startOwnedProcess(
        "Isolated frontend",
        process.execPath,
        [
          path.join(FRONTEND_ROOT, "node_modules/vite/bin/vite.js"),
          "--host",
          "127.0.0.1",
          "--port",
          String(frontendPort),
          "--strictPort",
          "--bypass-lock",
        ],
        {
          cwd: FRONTEND_ROOT,
          env: {
            ...process.env,
            VITE_API_URL: apiUrl,
            GV41_E2E: "1",
          },
        }
      );
      await waitForHttp(frontendUrl, frontendProcess);
    }

    const testEnvironment = {
      ...process.env,
      MONGO_DATABASE: databaseName,
      PORT: String(apiPort),
      QA_RUN_ID: runId,
      QA_PASSWORD: password,
      QA_API_URL: apiUrl,
      QA_FRONTEND_URL: frontendUrl || "",
      QA_CLIENT_EMAIL: fixtures.clientEmail,
      QA_OTHER_CLIENT_EMAIL: fixtures.otherClientEmail,
      QA_GEO_TECH_EMAIL: fixtures.geoTechnicianEmail,
      QA_DENIED_TECH_EMAIL: fixtures.deniedTechnicianEmail,
      QA_RACE_TECH_A_EMAIL: fixtures.raceTechnicianAEmail,
      QA_RACE_TECH_B_EMAIL: fixtures.raceTechnicianBEmail,
      QA_LIFECYCLE_TECH_EMAIL: fixtures.lifecycleTechnicianEmail,
      QA_ACTIVE_TECH_EMAIL: fixtures.activeTechnicianEmail,
      QA_CLIENT_SITE_LABEL: fixtures.clientSiteLabel,
      QA_STATS_CURRENT_DATE: STATISTICS_CURRENT_DATE,
      QA_STATS_HISTORICAL_DATE: STATISTICS_HISTORICAL_DATE,
      QA_STATS_ACTIVE_SECTOR_ID: fixtures.statisticsActiveSectorId,
      QA_STATS_INACTIVE_SECTOR_ID: fixtures.statisticsInactiveSectorId,
      QA_STATS_COMPLETED_30_TITLE:
        fixtures.fixtureTitles.statisticsCompleted30,
      QA_GEO_NEAR_TITLE: fixtures.fixtureTitles.geoNear,
      QA_GEO_FAR_TITLE: fixtures.fixtureTitles.geoFar,
      QA_GEO_LIFECYCLE_TITLE: fixtures.fixtureTitles.geoLifecycle,
      QA_RACE_TARGET_TITLE: fixtures.fixtureTitles.raceTarget,
      QA_RACE_SECOND_TITLE: fixtures.fixtureTitles.raceSecond,
      QA_LIFECYCLE_TARGET_TITLE: fixtures.fixtureTitles.lifecycleTarget,
      QA_LIFECYCLE_NEXT_TITLE: fixtures.fixtureTitles.lifecycleNext,
      QA_ACTIVE_TARGET_TITLE: fixtures.fixtureTitles.activeTarget,
      QA_CLOSED_TARGET_TITLE: fixtures.fixtureTitles.closedTarget,
    };

    if (mode === "e2e" || mode === "all") {
      const playwrightCli = path.join(
        FRONTEND_ROOT,
        "node_modules/@playwright/test/cli.js"
      );
      try {
        await runChild(
          process.execPath,
          [
            playwrightCli,
            "test",
            "--config",
            path.join(FRONTEND_ROOT, "playwright.config.js"),
          ],
          {
            cwd: FRONTEND_ROOT,
            env: testEnvironment,
          },
          "Playwright E2E suite"
        );
        e2ePassed = true;
      } catch (error) {
        suiteFailures.push(error);
      }
    }

    if (mode === "integration" || mode === "all") {
      try {
        await runChild(
          process.execPath,
          [
            "--test",
            path.join(
              BACKEND_ROOT,
              "test/integration/geoassist.integration.test.js"
            ),
          ],
          {
            cwd: BACKEND_ROOT,
            env: testEnvironment,
          },
          "Backend integration suite"
        );
      } catch (error) {
        suiteFailures.push(error);
      }
    }

    if (e2ePassed) {
      const geolocationUser = await User.findOne({
        email: fixtures.geoTechnicianEmail,
      }).select("location positionUpdatedAt");
      const deniedUser = await User.findOne({
        email: fixtures.deniedTechnicianEmail,
      }).select("location positionUpdatedAt");

      const positionWasStored =
        geolocationUser?.location?.type === "Point" &&
        geolocationUser.location.coordinates.length === 2 &&
        geolocationUser.location.coordinates.every(Number.isFinite) &&
        geolocationUser.positionUpdatedAt instanceof Date;
      const deniedPositionWasNotStored =
        !deniedUser?.location && !deniedUser?.positionUpdatedAt;

      if (!positionWasStored || !deniedPositionWasNotStored) {
        throw new Error(
          "Isolated geolocation persistence/denial verification failed."
        );
      }

      console.log(
        "Temporary geolocation state verified; denied account remained unchanged."
      );
    }

    if (suiteFailures.length) {
      throw new Error(suiteFailures.map((error) => error.message).join("\n"));
    }
  } catch (error) {
    failure = error;
  } finally {
    const stopResults = await Promise.allSettled([
      stopOwnedProcess(frontendProcess),
      stopOwnedProcess(apiProcess),
    ]);

    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }

    if (databaseOwned) {
      try {
        await verifyAndDropDatabase(databaseName, runId);
      } catch (cleanupError) {
        failure = failure
          ? new Error(
              `${failure.message}\nAdditionally, isolated database cleanup failed: ${cleanupError.message}`
            )
          : cleanupError;
      }
    }

    const stopFailure = stopResults.find(
      (result) => result.status === "rejected"
    );
    if (stopFailure) {
      failure = failure
        ? new Error(`${failure.message}\nOwned test process cleanup failed.`)
        : stopFailure.reason;
    }
  }

  if (failure) throw failure;
}

run().catch((error) => {
  console.error(`GV-41 test run failed: ${error.message}`);
  process.exitCode = 1;
});
