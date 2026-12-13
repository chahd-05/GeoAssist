const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");

const createIntervention = async (req, res, next) => {
    try {
        const { title, description, siteId } = req.body || {};

        if (
            typeof title !== "string" ||
            !title.trim() ||
            typeof description !== "string" ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Title and description are required.",
            });
        }

        if (
            typeof siteId !== "string" ||
            !/^[0-9a-fA-F]{24}$/.test(siteId)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid siteId is required.",
            });
        }

        const site = await Site.findOne({
            _id: siteId,
            clientId: req.user._id,
        });

        if (!site) {
            return res.status(404).json({
                success: false,
                message: "Site not found.",
            });
        }

        const secteur = await Secteur.findById(site.secteurId);

        if (!secteur) {
            return res.status(404).json({
                success: false,
                message: "Site sector not found.",
            });
        }

        if (!secteur.isActive) {
            return res.status(409).json({
                success: false,
                message: "Cannot create an intervention in an inactive sector.",
            });
        }

        const intervention = await Intervention.create({
            title: title.trim(),
            description: description.trim(),
            clientId: req.user._id,
            siteId: site._id,
            secteurId: site.secteurId,
            location: {
                type: site.location.type,
                coordinates: [...site.location.coordinates],
            },
            status: "A_PRENDRE_EN_CHARGE",
            statusHistory: [
                {
                    status: "A_PRENDRE_EN_CHARGE",
                    actorId: req.user._id,
                    createdAt: new Date(),
                },
            ],
        });

        await intervention.populate([
            { path: "siteId", select: "name address" },
            { path: "secteurId", select: "code label isActive" },
        ]);

        return res.status(201).json({
            success: true,
            message: "Intervention created successfully.",
            data: { intervention },
        });
    } catch (error) {
        next(error);
    }
};

const getMyInterventions = async (req, res, next) => {
    try {
        const interventions = await Intervention.find({
            clientId: req.user._id,
        })
            .populate("siteId", "name address")
            .populate("secteurId", "code label isActive")
            .populate("technicianId", "name")
            .populate("notes.authorId", "name role")
            .populate("statusHistory.actorId", "name role")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            results: interventions.length,
            data: { interventions },
        });
    } catch (error) {
        next(error);
    }
};

const transitionIntervention = async (
    req,
    res,
    next,
    expectedStatus,
    nextStatus,
    isCompletion = false
) => {
    try {
        const { interventionId } = req.params;

        if (!/^[0-9a-fA-F]{24}$/.test(interventionId || "")) {
            return res.status(400).json({
                success: false,
                message: "A valid interventionId is required.",
            });
        }

        const existing = await Intervention.findById(interventionId)
            .select("technicianId status");

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Intervention not found.",
            });
        }

        if (
            !existing.technicianId ||
            existing.technicianId.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "You are not assigned to this intervention.",
            });
        }

        if (existing.status !== expectedStatus) {
            return res.status(409).json({
                success: false,
                message: `Invalid transition from ${existing.status} to ${nextStatus}.`,
            });
        }

        const now = new Date();

        const update = {
            $set: { status: nextStatus },
            $push: {
                statusHistory: {
                    status: nextStatus,
                    actorId: req.user._id,
                    createdAt: now,
                },
            },
        };

        if (isCompletion) {
            update.$set.closedAt = now;
            update.$unset = { activeTechnicianId: 1 };
        }

        const intervention = await Intervention.findOneAndUpdate(
            {
                _id: interventionId,
                technicianId: req.user._id,
                status: expectedStatus,
            },
            update,
            {
                new: true,
                runValidators: true,
            }
        );

        if (!intervention) {
            return res.status(409).json({
                success: false,
                message: "Intervention status changed. Please refresh and try again.",
            });
        }

        return res.status(200).json({
            success: true,
            message: `Intervention ${nextStatus.toLowerCase()} successfully.`,
            data: { intervention },
        });
    } catch (error) {
        next(error);
    }
};

const startIntervention = (req, res, next) =>
    transitionIntervention(
        req,
        res,
        next,
        "AFFECTEE",
        "EN_COURS"
    );

const completeIntervention = (req, res, next) =>
    transitionIntervention(
        req,
        res,
        next,
        "EN_COURS",
        "TERMINEE",
        true
    );

const addInterventionNote = async (req, res, next) => {
    try {
        const { interventionId } = req.params;
        const { text } = req.body || {};

        if (!/^[0-9a-fA-F]{24}$/.test(interventionId || "")) {
            return res.status(400).json({
                success: false,
                message: "A valid interventionId is required.",
            });
        }

        if (
            typeof text !== "string" ||
            !text.trim() ||
            text.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Note must contain between 1 and 1000 characters.",
            });
        }

        const ownershipField = {
            CLIENT: "clientId",
            TECHNICIEN: "technicianId",
        }[req.user.role];

        if (!ownershipField) {
            return res.status(403).json({
                success: false,
                message: "You are not allowed to add notes.",
            });
        }

        const intervention = await Intervention.findOneAndUpdate(
            {
                _id: interventionId,
                [ownershipField]: req.user._id,
                status: { $ne: "TERMINEE" },
                $or: [
                    { closedAt: null },
                    { closedAt: { $exists: false } },
                ],
            },
            {
                $push: {
                    notes: {
                        text: text.trim(),
                        authorId: req.user._id,
                        createdAt: new Date(),
                    },
                },
            },
            {
                new: true,
                runValidators: true,
            }
        ).populate("notes.authorId", "name role");

        if (!intervention) {
            const existing = await Intervention.findById(interventionId)
                .select("clientId technicianId status closedAt");

            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: "Intervention not found.",
                });
            }

            const isOwner =
                existing[ownershipField]?.toString() ===
                req.user._id.toString();

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "You are not allowed to add notes to this intervention.",
                });
            }

            return res.status(409).json({
                success: false,
                message: "Cannot add notes to a closed intervention.",
            });
        }

        return res.status(201).json({
            success: true,
            message: "Note added successfully.",
            data: { intervention },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createIntervention,
    getMyInterventions,
    startIntervention,
    completeIntervention,
    addInterventionNote,
};