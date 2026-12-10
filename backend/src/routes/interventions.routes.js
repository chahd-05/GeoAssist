const express = require("express");

const {
    createIntervention,
    getMyInterventions,
} = require("../controllers/interventions.controller");

const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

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

module.exports = router;
