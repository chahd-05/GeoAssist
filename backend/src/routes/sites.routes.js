const express = require("express");
const { getMySites } = require("../controllers/sites.controller");
const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

router.get("/", authenticate, authorizeRoles("CLIENT"), getMySites);

module.exports = router;