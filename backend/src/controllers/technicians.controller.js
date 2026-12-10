const Intervention = require("../models/Intervention");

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

const updateMyPosition = async (req, res, next) => {
    try {
        const body = req.body || {};

        if (
            Object.keys(body).length !== 1 ||
            !Object.prototype.hasOwnProperty.call(body, "location") ||
            !isValidGeoPoint(body.location)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid GeoJSON Point location is required.",
            });
        }

        req.user.location = {
            type: "Point",
            coordinates: [...body.location.coordinates],
        };

        req.user.positionUpdatedAt = new Date();

        await req.user.save();

        return res.status(200).json({
            success: true,
            message: "Technician position updated successfully.",
            data: {
                location: req.user.location,
                positionUpdatedAt: req.user.positionUpdatedAt,
            },
        });
    } catch (error) {
        next(error);
    }
};

const updateMyAvailability = async (req, res, next) => {
    try {
        const body = req.body || {};

        if (
            Object.keys(body).length !== 1 ||
            typeof body.availability !== "boolean"
        ) {
            return res.status(400).json({
                success: false,
                message: "Availability must be a boolean.",
            });
        }

        req.user.availability = body.availability;

        await req.user.save();

        return res.status(200).json({
            success: true,
            message: "Technician availability updated successfully.",
            data: {
                availability: req.user.availability,
            },
        });
    } catch (error) {
        next(error);
    }
};

const getNearbyInterventions = async (req, res, next) => {
    try {
        const { radiusKm } = req.query;

        if (
            typeof radiusKm !== "string" ||
            radiusKm.trim() === "" ||
            !Number.isFinite(Number(radiusKm)) ||
            Number(radiusKm) < 0.1 ||
            Number(radiusKm) > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "radiusKm must be a number between 0.1 and 50.",
            });
        }

        if (req.user.availability !== true) {
            return res.status(409).json({
                success: false,
                message: "You must be available to search for interventions.",
            });
        }

        if (
            !isValidGeoPoint(req.user.location) ||
            !req.user.positionUpdatedAt
        ) {
            return res.status(409).json({
                success: false,
                message: "Update your position before searching for interventions.",
            });
        }

        const activeMission = await Intervention.exists({
            technicianId: req.user._id,
            status: { $in: ["AFFECTEE", "EN_COURS"] },
        });

        if (activeMission) {
            return res.status(409).json({
                success: false,
                message: "You already have an active mission.",
            });
        }

        const maxDistanceMeters = Number(radiusKm) * 1000;

        const interventions = await Intervention.aggregate([
            {
                $geoNear: {
                    near: req.user.location,
                    key: "location",
                    distanceField: "distanceMeters",
                    maxDistance: maxDistanceMeters,
                    spherical: true,
                    query: {
                        status: "A_PRENDRE_EN_CHARGE",
                    },
                },
            },
            { $limit: 5 },
            {
                $project: {
                    title: 1,
                    description: 1,
                    location: 1,
                    status: 1,
                    createdAt: 1,
                    distanceKm: {
                        $divide: ["$distanceMeters", 1000],
                    },
                },
            },
        ]);

        return res.status(200).json({
            success: true,
            results: interventions.length,
            data: { interventions },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    updateMyPosition,
    updateMyAvailability,
    getNearbyInterventions,
};