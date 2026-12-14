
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

const DEMO_PASSWORD = "GeoAssist@2026";

const point = (longitude, latitude) => ({
    type: "Point",
    coordinates: [longitude, latitude],
});

const usersData = [
    {
        name: "Client Demo 1",
        email: "client1@geoassist.test",
        role: "CLIENT",
    },
    {
        name: "Client Demo 2",
        email: "client2@geoassist.test",
        role: "CLIENT",
    },
    {
        name: "Technicien Demo 1",
        email: "tech1@geoassist.test",
        role: "TECHNICIEN",
        availability: true,
        location: point(-1.910, 34.680),
    },
    {
        name: "Technicien Demo 2",
        email: "tech2@geoassist.test",
        role: "TECHNICIEN",
        availability: true,
        location: point(-1.925, 34.685),
    },
];

const sectorsData = [
    { code: "OUJ-CENTRE", label: "Oujda Centre" },
    { code: "OUJ-EST", label: "Oujda Est" },
    { code: "OUJ-OUEST", label: "Oujda Ouest" },
];

const createSeed = async () => {
    await mongoose.connect(
        `mongodb://${process.env.MONGO_INITDB_ROOT_USERNAME}:${encodeURIComponent(
            process.env.MONGO_INITDB_ROOT_PASSWORD
        )}@localhost:27017/${process.env.MONGO_DATABASE}?authSource=admin`
    );

    console.log("MongoDB connected for seeding.");

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const users = {};

    for (const data of usersData) {
        const user = await User.findOneAndUpdate(
            { email: data.email },
            {
                $setOnInsert: {
                    ...data,
                    passwordHash,
                    isActive: true,
                    positionUpdatedAt: data.location ? new Date() : null,
                },
            },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );

        users[data.email] = user;
    }

    console.log("Users ready.");

    const sectors = {};

    for (const data of sectorsData) {
        const sector = await Secteur.findOneAndUpdate(
            { code: data.code },
            { $setOnInsert: data },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );

        sectors[data.code] = sector;
    }

    console.log("Sectors ready.");

    const sitesData = [
        {
            name: "Site Demo 1",
            address: "Oujda Centre",
            client: "client1@geoassist.test",
            sector: "OUJ-CENTRE",
            location: point(-1.910, 34.680),
        },
        {
            name: "Site Demo 2",
            address: "Oujda Centre",
            client: "client1@geoassist.test",
            sector: "OUJ-CENTRE",
            location: point(-1.915, 34.682),
        },
        {
            name: "Site Demo 3",
            address: "Oujda Est",
            client: "client1@geoassist.test",
            sector: "OUJ-EST",
            location: point(-1.895, 34.681),
        },
        {
            name: "Site Demo 4",
            address: "Oujda Est",
            client: "client2@geoassist.test",
            sector: "OUJ-EST",
            location: point(-1.890, 34.686),
        },
        {
            name: "Site Demo 5",
            address: "Oujda Ouest",
            client: "client2@geoassist.test",
            sector: "OUJ-OUEST",
            location: point(-1.930, 34.678),
        },
        {
            name: "Site Demo 6",
            address: "Oujda Ouest",
            client: "client2@geoassist.test",
            sector: "OUJ-OUEST",
            location: point(-1.935, 34.684),
        },
    ];

    const sites = [];

    for (const data of sitesData) {
        const site = await Site.findOneAndUpdate(
            {
                name: data.name,
                clientId: users[data.client]._id,
            },
            {
                $setOnInsert: {
                    name: data.name,
                    address: data.address,
                    location: data.location,
                    clientId: users[data.client]._id,
                    secteurId: sectors[data.sector]._id,
                },
            },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );

        sites.push(site);
    }

    console.log("Sites ready.");

    const interventionData = [
        { title: "Panne électrique 1", site: 0, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Fuite d'eau 2", site: 1, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Climatisation 3", site: 2, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Panne réseau 4", site: 3, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Maintenance 5", site: 4, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Panne électrique 6", site: 5, status: "A_PRENDRE_EN_CHARGE" },
        { title: "Fuite d'eau 7", site: 0, status: "AFFECTEE", tech: 0 },
        { title: "Panne climatisation 8", site: 3, status: "EN_COURS", tech: 1 },
        { title: "Réparation 9", site: 1, status: "TERMINEE", tech: 0 },
        { title: "Maintenance 10", site: 4, status: "TERMINEE", tech: 1 },
    ];

    const technicians = [
        users["tech1@geoassist.test"],
        users["tech2@geoassist.test"],
    ];

    for (const data of interventionData) {
        const site = sites[data.site];
        const clientId = site.clientId;
        const technicianId =
            data.tech !== undefined ? technicians[data.tech]._id : null;

        const history = [
            {
                status: "A_PRENDRE_EN_CHARGE",
                actorId: clientId,
                createdAt: new Date(),
            },
        ];

        if (["AFFECTEE", "EN_COURS", "TERMINEE"].includes(data.status)) {
            history.push({
                status: "AFFECTEE",
                actorId: technicianId,
                createdAt: new Date(),
            });
        }

        if (["EN_COURS", "TERMINEE"].includes(data.status)) {
            history.push({
                status: "EN_COURS",
                actorId: technicianId,
                createdAt: new Date(),
            });
        }

        if (data.status === "TERMINEE") {
            history.push({
                status: "TERMINEE",
                actorId: technicianId,
                createdAt: new Date(),
            });
        }

        await Intervention.findOneAndUpdate(
            {
                title: data.title,
                siteId: site._id,
                clientId,
            },
            {
                $setOnInsert: {
                    title: data.title,
                    description: `Description de démonstration : ${data.title}`,
                    clientId,
                    siteId: site._id,
                    secteurId: site.secteurId,
                    technicianId,
                    location: site.location,
                    status: data.status,
                    statusHistory: history,
                    notes: [],
                    closedAt:
                        data.status === "TERMINEE" ? new Date() : null,
                },
            },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );
    }

    console.log("Interventions ready.");

    const counts = await Promise.all([
        User.countDocuments(),
        Secteur.countDocuments(),
        Site.countDocuments(),
        Intervention.countDocuments(),
    ]);

    console.log("\nSeed completed.");
    console.log({
        users: counts[0],
        sectors: counts[1],
        sites: counts[2],
        interventions: counts[3],
    });
};

createSeed()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
