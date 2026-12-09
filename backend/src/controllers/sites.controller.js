const Site = require("../models/Site");
const Secteur = require("../models/Secteur");

const getMySites = async (req, res, next) => {
  try {
    const sites = await Site.find({
      clientId: req.user._id,
    })
      .select("name address location secteurId createdAt updatedAt")
      .populate("secteurId", "code label isActive")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      results: sites.length,
      data: { sites },
    });
  } catch (error) {
    next(error);
  }
};

const createSite = async (req, res, next) => {
  try {
    const { name, address, location, secteurId } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof address !== "string" ||
      !address.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Name and address are required.",
      });
    }

    if (
      !location ||
      typeof location !== "object" ||
      Array.isArray(location) ||
      location.type !== "Point"
    ) {
      return res.status(400).json({
        success: false,
        message: 'Location must be a GeoJSON object with type "Point".',
      });
    }

    const coordinates = location.coordinates;

    if (
      !Array.isArray(coordinates) ||
      coordinates.length !== 2 ||
      typeof coordinates[0] !== "number" ||
      typeof coordinates[1] !== "number"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Coordinates must contain exactly two numbers: [longitude, latitude].",
      });
    }

    const [longitude, latitude] = coordinates;

    if (
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      longitude < -180 ||
      longitude > 180 ||
      latitude < -90 ||
      latitude > 90
    ) {
      return res.status(400).json({
        success: false,
        message: "Coordinates are outside valid longitude/latitude bounds.",
      });
    }

    if (
      typeof secteurId !== "string" ||
      !/^[0-9a-fA-F]{24}$/.test(secteurId)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid secteurId is required.",
      });
    }

    const secteur = await Secteur.findById(secteurId).select(
      "_id code label isActive"
    );

    if (!secteur) {
      return res.status(404).json({
        success: false,
        message: "Sector not found.",
      });
    }

    if (!secteur.isActive) {
      return res.status(409).json({
        success: false,
        message: "Cannot create a site in an inactive sector.",
      });
    }

    const site = await Site.create({
      name: name.trim(),
      address: address.trim(),
      location: {
        type: "Point",
        coordinates: [longitude, latitude],
      },
      clientId: req.user._id,
      secteurId: secteur._id,
    });

    await site.populate("secteurId", "code label isActive");

    return res.status(201).json({
      success: true,
      message: "Site created successfully.",
      data: { site },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMySites,
  createSite,
};