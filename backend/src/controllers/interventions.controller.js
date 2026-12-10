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

module.exports = {
    createIntervention,
    getMyInterventions,
};
