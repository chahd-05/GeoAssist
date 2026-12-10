const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");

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

const isValidGeoPoint = (location) => {
    if (
        !location ||
        typeof location !== "object" ||
        Array.isArray(location) ||
        location.type !== "Point"
    ) {
        return false;
    }

    const coordinates = location.coordinates;

    if (
        !Array.isArray(coordinates) ||
        coordinates.length !== 2 ||
        typeof coordinates[0] !== "number" ||
        typeof coordinates[1] !== "number"
    ) {
        return false;
    }

    const [longitude, latitude] = coordinates;

    return (
        Number.isFinite(longitude) &&
        Number.isFinite(latitude) &&
        longitude >= -180 &&
        longitude <= 180 &&
        latitude >= -90 &&
        latitude <= 90
    );
};

const hasSameLocation = (current, incoming) => {
    return (
        current?.type === incoming.type &&
        current?.coordinates?.[0] === incoming.coordinates[0] &&
        current?.coordinates?.[1] === incoming.coordinates[1]
    );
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

        if (!isValidGeoPoint(location)) {
            return res.status(400).json({
                success: false,
                message: "A valid GeoJSON Point location is required.",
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
                coordinates: location.coordinates,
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

const updateSite = async (req, res, next) => {
    try {
        const allowedFields = ["name", "address", "location", "secteurId"];
        const body = req.body || {};
        const receivedFields = Object.keys(body);

        if (
            receivedFields.length === 0 ||
            receivedFields.some((field) => !allowedFields.includes(field))
        ) {
            return res.status(400).json({
                success: false,
                message: "Provide valid site fields to update.",
            });
        }

        if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid site ID.",
            });
        }

        const site = await Site.findOne({
            _id: req.params.id,
            clientId: req.user._id,
        });

        if (!site) {
            return res.status(404).json({
                success: false,
                message: "Site not found.",
            });
        }

        const hasLocation = Object.prototype.hasOwnProperty.call(
            body,
            "location"
        );

        const hasSector = Object.prototype.hasOwnProperty.call(
            body,
            "secteurId"
        );

        const locationChanged =
            hasLocation &&
            (!isValidGeoPoint(body.location) ||
                !hasSameLocation(site.location, body.location));

        if (hasLocation && !isValidGeoPoint(body.location)) {
            return res.status(400).json({
                success: false,
                message: "A valid GeoJSON Point location is required.",
            });
        }

        if (
            hasSector &&
            (typeof body.secteurId !== "string" ||
                !/^[0-9a-fA-F]{24}$/.test(body.secteurId))
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid secteurId is required.",
            });
        }

        const sectorChanged =
            hasSector && site.secteurId.toString() !== body.secteurId;

        const hasInterventions = await Intervention.exists({
            siteId: site._id,
        });

        if (hasInterventions && (locationChanged || sectorChanged)) {
            return res.status(409).json({
                success: false,
                message:
                    "Site location and sector cannot be changed after the first intervention.",
            });
        }

        if (hasSector && sectorChanged) {
            const secteur = await Secteur.findById(body.secteurId).select(
                "_id isActive"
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
                    message: "Cannot move a site to an inactive sector.",
                });
            }

            site.secteurId = secteur._id;
        }

        if (hasLocation) {
            site.location = {
                type: "Point",
                coordinates: body.location.coordinates,
            };
        }

        if (Object.prototype.hasOwnProperty.call(body, "name")) {
            if (typeof body.name !== "string" || !body.name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Name must be a non-empty string.",
                });
            }

            site.name = body.name.trim();
        }

        if (Object.prototype.hasOwnProperty.call(body, "address")) {
            if (typeof body.address !== "string" || !body.address.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Address must be a non-empty string.",
                });
            }

            site.address = body.address.trim();
        }

        await site.save();
        await site.populate("secteurId", "code label isActive");

        return res.status(200).json({
            success: true,
            message: "Site updated successfully.",
            data: { site },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getMySites,
    createSite,
    updateSite,
};
