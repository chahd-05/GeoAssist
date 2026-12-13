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

const assignIntervention = async (req, res, next) => {
    try {
        const { interventionId } = req.params;
        const { radiusKm } = req.body || {};

        if (!/^[0-9a-fA-F]{24}$/.test(interventionId || "")) {
            return res.status(400).json({
                success: false,
                message: "A valid interventionId is required.",
            });
        }

        if (
            typeof radiusKm !== "number" ||
            !Number.isFinite(radiusKm) ||
            radiusKm < 0.1 ||
            radiusKm > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "radiusKm must be a number between 0.1 and 50.",
            });
        }

        // Revalidate technician account and role.
        if (
            req.user.isActive !== true ||
            req.user.role !== "TECHNICIEN"
        ) {
            return res.status(403).json({
                success: false,
                message: "Only active technicians can accept interventions.",
            });
        }

        // Revalidate availability and position.
        if (req.user.availability !== true) {
            return res.status(409).json({
                success: false,
                message: "You must be available to accept an intervention.",
            });
        }

        if (
            !isValidGeoPoint(req.user.location) ||
            !req.user.positionUpdatedAt ||
            !Number.isFinite(new Date(req.user.positionUpdatedAt).getTime())
        ) {
            return res.status(409).json({
                success: false,
                message: "Update your position before accepting an intervention.",
            });
        }

        // Check whether the technician already has an active mission.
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

        // Atomically claim an open intervention within the requested radius.
        const intervention = await Intervention.findOneAndUpdate(
            {
                _id: interventionId,
                status: "A_PRENDRE_EN_CHARGE",
                location: {
                    $near: {
                        $geometry: req.user.location,
                        $maxDistance: radiusKm * 1000,
                    },
                },
            },
            {
                $set: {
                    technicianId: req.user._id,
                    activeTechnicianId: req.user._id,
                    status: "AFFECTEE",
                },
                $push: {
                    statusHistory: {
                        status: "AFFECTEE",
                        actorId: req.user._id,
                        createdAt: new Date(),
                    },
                },
            },
            {
                new: true,
                runValidators: true,
            }
        );

        if (!intervention) {
            const exists = await Intervention.exists({
                _id: interventionId,
            });

            if (!exists) {
                return res.status(404).json({
                    success: false,
                    message: "Intervention not found.",
                });
            }

            return res.status(409).json({
                success: false,
                message: "Intervention is no longer available or is outside your radius.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Intervention assigned successfully.",
            data: { intervention },
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You already have an active mission.",
            });
        }

        next(error);
    }
};


const getMyInterventions = async (req, res, next) => {
  try {
    const interventions = await Intervention.find({
      technicianId: req.user._id,
    })
      .populate("clientId", "name")
      .populate("siteId", "name address")
      .populate("secteurId", "code label")
      .populate("notes.authorId", "name role")
      .populate("statusHistory.actorId", "name role")
      .sort({ updatedAt: -1 });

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
    assignIntervention,
    getMyInterventions,
};