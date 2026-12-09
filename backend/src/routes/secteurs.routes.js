const express = require("express");
const { getSecteurs } = require("../controllers/secteurs.controller");
const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

router.get("/", authenticate, authorizeRoles("CLIENT"), getSecteurs);

module.exports = router;