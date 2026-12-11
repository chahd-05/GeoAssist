const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../../.env"),
});

const User = require("../src/models/User");
const Secteur = require("../src/models/Secteur");
const Site = require("../src/models/Site");
const Intervention = require("../src/models/Intervention");

const QA_PASSWORD = "GeoAssistQA@2026";
const NOW = new Date();

const point = (longitude, latitude) => ({
  type: "Point",
  coordinates: [longitude, latitude],
});

const connect = async () => {
  const uri = `mongodb://${process.env.MONGO_INITDB_ROOT_USERNAME}:${encodeURIComponent(
    process.env.MONGO_INITDB_ROOT_PASSWORD
  )}@localhost:27017/${process.env.MONGO_DATABASE}?authSource=admin`;

  await mongoose.connect(uri);
};

const upsertUser = async (data, passwordHash) => {
  return User.findOneAndUpdate(
    { email: data.email },
    {
      $set: {
        ...data,
        passwordHash,
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );
};

const upsertSite = async (data) => {
  return Site.findOneAndUpdate(
    {
      name: data.name,
      clientId: data.clientId,
    },
    { $set: data },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );
};

const upsertIntervention = async (data) => {
  const { activeTechnicianId, ...fields } = data;

  const update = {
    $set: fields,
    $unset: {},
  };

  if (activeTechnicianId) {
    update.$set.activeTechnicianId = activeTechnicianId;
  } else {
    update.$unset.activeTechnicianId = 1;
  }

  return Intervention.findOneAndUpdate(
    {
      title: data.title,
      clientId: data.clientId,
    },
    update,
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );
};

const createQAData = async () => {
  await connect();
  console.log("MongoDB connected.");

  // Ensure the unique active technician index exists.
  await Intervention.createIndexes();

  const passwordHash = await bcrypt.hash(QA_PASSWORD, 10);

  // 1. QA client
  const client = await upsertUser(
    {
      name: "QA Client GV34",
      email: "qa.client@geoassist.test",
      role: "CLIENT",
      isActive: true,
      availability: false,
    },
    passwordHash
  );

  // 2. Four independent QA technicians
  const technicianDefinitions = [
    {
      name: "QA Technician 1",
      email: "qa.tech1@geoassist.test",
      coordinates: [-1.910, 34.680],
    },
    {
      name: "QA Technician 2",
      email: "qa.tech2@geoassist.test",
      coordinates: [-1.911, 34.681],
    },
    {
      name: "QA Technician 3",
      email: "qa.tech3@geoassist.test",
      coordinates: [-1.909, 34.679],
    },
    {
      name: "QA Technician 4 - Active Mission",
      email: "qa.tech4@geoassist.test",
      coordinates: [-1.912, 34.682],
    },
  ];

  const technicians = {};

  for (const definition of technicianDefinitions) {
    technicians[definition.email] = await upsertUser(
      {
        name: definition.name,
        email: definition.email,
        role: "TECHNICIEN",
        isActive: true,
        availability: true,
        location: point(...definition.coordinates),
        positionUpdatedAt: NOW,
      },
      passwordHash
    );
  }

  // 3. Dedicated QA sector
  const sector = await Secteur.findOneAndUpdate(
    { code: "QA-GV34" },
    {
      $set: {
        code: "QA-GV34",
        label: "QA Assignment Testing",
        isActive: true,
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  // 4. Near and far QA sites
  const nearSite = await upsertSite({
    name: "QA Site GV34 Near",
    address: "QA Location - Oujda Centre",
    location: point(-1.910, 34.680),
    clientId: client._id,
    secteurId: sector._id,
  });

  const farSite = await upsertSite({
    name: "QA Site GV34 Far",
    address: "QA Location - Outside 50 km",
    location: point(-0.900, 34.680),
    clientId: client._id,
    secteurId: sector._id,
  });

  // 5. QA interventions
  const baseHistory = [
    {
      status: "A_PRENDRE_EN_CHARGE",
      actorId: client._id,
      createdAt: NOW,
    },
  ];

  const commonFields = {
    description: "Permanent QA test intervention for GV-34.",
    clientId: client._id,
    secteurId: sector._id,
    status: "A_PRENDRE_EN_CHARGE",
    technicianId: null,
    notes: [],
    statusHistory: baseHistory,
    closedAt: null,
  };

  const qaInterventions = [
    {
      title: "QA GV34 - Technician Race A",
      siteId: nearSite._id,
      location: nearSite.location,
    },
    {
      title: "QA GV34 - Technician Race B",
      siteId: nearSite._id,
      location: nearSite.location,
    },
    {
      title: "QA GV34 - Shared Intervention Race",
      siteId: nearSite._id,
      location: nearSite.location,
    },
    {
      title: "QA GV34 - Outside Radius",
      siteId: farSite._id,
      location: farSite.location,
    },
  ];

  for (const intervention of qaInterventions) {
    await upsertIntervention({
      ...commonFields,
      ...intervention,
    });
  }

  // This one deliberately blocks QA Technician 4.
  const tech4 = technicians["qa.tech4@geoassist.test"];

  await upsertIntervention({
    ...commonFields,
    title: "QA GV34 - Existing Active Mission",
    siteId: nearSite._id,
    location: nearSite.location,
    technicianId: tech4._id,
    activeTechnicianId: tech4._id,
    status: "AFFECTEE",
    statusHistory: [
      ...baseHistory,
      {
        status: "AFFECTEE",
        actorId: tech4._id,
        createdAt: NOW,
      },
    ],
  });

  console.log("\nQA data ready.");
  console.log({
    client: client.email,
    technicians: Object.keys(technicians),
    sector: sector.code,
    sites: 2,
    interventions: 5,
  });

  console.log("\nShared QA password:", QA_PASSWORD);
  console.log(
    "QA interventions have been reset to their initial test states."
  );
};

createQAData()
  .catch((error) => {
    console.error("QA seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });