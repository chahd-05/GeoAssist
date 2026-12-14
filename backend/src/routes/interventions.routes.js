const express = require("express");

const {
    getMyInterventionStatistics,
    createIntervention,
    getMyInterventions,
    startIntervention,
    completeIntervention,
    addInterventionNote,
} = require("../controllers/interventions.controller");

const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

router.get(
    "/statistics",
    authenticate,
    authorizeRoles("CLIENT"),
    getMyInterventionStatistics
);

router.get(
    "/",
    authenticate,
    authorizeRoles("CLIENT"),
    getMyInterventions
);

router.post(
    "/",
    authenticate,
    authorizeRoles("CLIENT"),
    createIntervention
);

router.patch(
    "/:interventionId/start",
    authenticate,
    authorizeRoles("TECHNICIEN"),
    startIntervention
);

router.patch(
    "/:interventionId/complete",
    authenticate,
    authorizeRoles("TECHNICIEN"),
    completeIntervention
);

router.post(
    "/:interventionId/notes",
    authenticate,
    addInterventionNote
);

module.exports = router;