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

const results = [];

const record = (name, passed, details = "") => {
    results.push({ name, passed });
    console.log(
        `${passed ? "PASS" : "FAIL"} - ${name}${details ? `: ${details}` : ""}`
    );
};

const connect = async () => {
    const uri = `mongodb://${process.env.MONGO_INITDB_ROOT_USERNAME}:${encodeURIComponent(
        process.env.MONGO_INITDB_ROOT_PASSWORD
    )}@localhost:27017/${process.env.MONGO_DATABASE}?authSource=admin`;

    await mongoose.connect(uri);
};

const request = async (url, options = {}) => {
    const response = await fetch(`${BASE_URL}${url}`, options);

    let body = {};

    try {
        body = await response.json();
    } catch {
        // Keep an empty response body if the server returns no JSON.
    }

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
        throw new Error(`Login failed for ${email}`);
    }

    return response.body.data.token;
};

const lifecycleRequest = (token, interventionId, action) => {
    return request(`/interventions/${interventionId}/${action}`, {
        method: "PATCH",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
    });
};

const assign = (token, interventionId) => {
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

const runTests = async () => {
    await connect();
    console.log("MongoDB connected.");

    const tech1 = await User.findOne({
        email: "qa.tech1@geoassist.test",
    });

    const tech4 = await User.findOne({
        email: "qa.tech4@geoassist.test",
    });

    const tech1Token = await login("qa.tech1@geoassist.test");
    const tech4Token = await login("qa.tech4@geoassist.test");
    const clientToken = await login("qa.client@geoassist.test");

    if (!tech1 || !tech4) {
        throw new Error("QA technician accounts are missing.");
    }

    // Find the intervention assigned to technician 1 by GV-34 tests.
    const target = await Intervention.findOne({
        title: {
            $in: [
                "QA GV34 - Technician Race A",
                "QA GV34 - Technician Race B",
            ],
        },
        technicianId: tech1._id,
        status: "AFFECTEE",
    });

    if (!target) {
        throw new Error(
            "No AFFECTEE intervention found for QA Technician 1. Run the GV-34 seed and assignment tests first."
        );
    }

    console.log("\nTARGET:", target.title);

    // 1. Only technicians may access lifecycle routes.
    const clientAttempt = await lifecycleRequest(
        clientToken,
        target._id,
        "start"
    );

    record(
        "Client cannot start an intervention",
        clientAttempt.status === 403,
        `HTTP ${clientAttempt.status}`
    );

    // 2. Only the assigned technician may act.
    const otherTechAttempt = await lifecycleRequest(
        tech4Token,
        target._id,
        "start"
    );

    record(
        "Another technician cannot start the intervention",
        otherTechAttempt.status === 403,
        `HTTP ${otherTechAttempt.status}`
    );

    // 3. Direct closure from AFFECTEE is forbidden.
    const directCompletion = await lifecycleRequest(
        tech1Token,
        target._id,
        "complete"
    );

    record(
        "Cannot complete directly from AFFECTEE",
        directCompletion.status === 409,
        `HTTP ${directCompletion.status}`
    );

    // 4. Validate malformed and unknown IDs.
    const malformed = await lifecycleRequest(
        tech1Token,
        "invalid-id",
        "start"
    );

    record(
        "Malformed intervention ID returns 400",
        malformed.status === 400,
        `HTTP ${malformed.status}`
    );

    const missing = await lifecycleRequest(
        tech1Token,
        "000000000000000000000000",
        "start"
    );

    record(
        "Unknown intervention returns 404",
        missing.status === 404,
        `HTTP ${missing.status}`
    );

    // 5. Two simultaneous start requests: only one may succeed.
    console.log("\nTEST - Concurrent start requests");

    const startResults = await Promise.all([
        lifecycleRequest(tech1Token, target._id, "start"),
        lifecycleRequest(tech1Token, target._id, "start"),
    ]);

    const startStatuses = startResults
        .map((item) => item.status)
        .sort();

    record(
        "Only one concurrent start request succeeds",
        startStatuses[0] === 200 && startStatuses[1] === 409,
        `HTTP ${startResults.map((item) => item.status).join(" / ")}`
    );

    const started = await Intervention.findById(target._id);

    const startEvent = started.statusHistory[
        started.statusHistory.length - 1
    ];

    record(
        "Start records EN_COURS, actor and server date",
        started.status === "EN_COURS" &&
            startEvent.status === "EN_COURS" &&
            startEvent.actorId.toString() === tech1._id.toString() &&
            startEvent.createdAt instanceof Date
    );

    // 6. Starting again is forbidden.
    const repeatedStart = await lifecycleRequest(
        tech1Token,
        target._id,
        "start"
    );

    record(
        "Repeated start returns 409",
        repeatedStart.status === 409,
        `HTTP ${repeatedStart.status}`
    );

    // 7. Two simultaneous completion requests: only one may succeed.
    console.log("\nTEST - Concurrent completion requests");

    const completionResults = await Promise.all([
        lifecycleRequest(tech1Token, target._id, "complete"),
        lifecycleRequest(tech1Token, target._id, "complete"),
    ]);

    const completionStatuses = completionResults
        .map((item) => item.status)
        .sort();

    record(
        "Only one concurrent completion request succeeds",
        completionStatuses[0] === 200 &&
            completionStatuses[1] === 409,
        `HTTP ${completionResults
            .map((item) => item.status)
            .join(" / ")}`
    );

    // 8. Verify final database state.
    const completed = await Intervention.findById(target._id);

    const completionEvent = completed.statusHistory[
        completed.statusHistory.length - 1
    ];

    record(
        "Completion stores TERMINEE, closedAt and history",
        completed.status === "TERMINEE" &&
            completed.closedAt instanceof Date &&
            completionEvent.status === "TERMINEE" &&
            completionEvent.actorId.toString() === tech1._id.toString() &&
            completionEvent.createdAt instanceof Date
    );

    record(
        "Completion releases activeTechnicianId but retains technicianId",
        !completed.activeTechnicianId &&
            completed.technicianId.toString() === tech1._id.toString()
    );

    // 9. A completed intervention cannot be completed again.
    const repeatedCompletion = await lifecycleRequest(
        tech1Token,
        target._id,
        "complete"
    );

    record(
        "Repeated completion returns 409",
        repeatedCompletion.status === 409,
        `HTTP ${repeatedCompletion.status}`
    );

    // 10. The technician can now receive another mission.
    const nextIntervention = await Intervention.findOne({
        title: {
            $in: [
                "QA GV34 - Technician Race A",
                "QA GV34 - Technician Race B",
            ],
        },
        _id: { $ne: target._id },
        status: "A_PRENDRE_EN_CHARGE",
        technicianId: null,
    });

    if (!nextIntervention) {
        throw new Error("No remaining open nearby QA intervention found.");
    }

    const nextAssignment = await assign(
        tech1Token,
        nextIntervention._id
    );

    const reassigned = await Intervention.findById(
        nextIntervention._id
    );

    record(
        "Technician can take another mission after completion",
        nextAssignment.status === 200 &&
            reassigned.status === "AFFECTEE" &&
            reassigned.technicianId.toString() === tech1._id.toString(),
        `HTTP ${nextAssignment.status}`
    );

    console.log("\n========== GV-36 QA SUMMARY ==========");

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
        console.error("\nGV-36 QA runner failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });