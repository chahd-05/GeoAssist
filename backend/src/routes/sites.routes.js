
const express = require("express");
const {
  getMySites,
  createSite,
  updateSite,
} = require("../controllers/sites.controller");
const authenticate = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/authorizeRoles");

const router = express.Router();

router.get("/", authenticate, authorizeRoles("CLIENT"), getMySites);

router.post("/", authenticate, authorizeRoles("CLIENT"), createSite);

router.put("/:id", authenticate, authorizeRoles("CLIENT"), updateSite);

module.exports = router;