const express = require("express");

const {
    updateMyPosition,
    updateMyAvailability,
    getNearbyInterventions,
} = require("../controllers/technicians.controller");

const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

router.get(
    "/me/nearby-interventions",
    authenticate,
    authorizeRoles("TECHNICIEN"),
    getNearbyInterventions
);

router.patch(
    "/me/position",
    authenticate,
    authorizeRoles("TECHNICIEN"),
    updateMyPosition
);

router.patch(
    "/me/availability",
    authenticate,
    authorizeRoles("TECHNICIEN"),
    updateMyAvailability
);

module.exports = router;