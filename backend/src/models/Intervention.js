const mongoose = require("mongoose");
const geoPointSchema = require("./schemas/geoPoint.schema");


const noteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  }
);

const statusEventSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: [
        "A_PRENDRE_EN_CHARGE",
        "AFFECTEE",
        "EN_COURS",
        "TERMINEE",
      ],
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  }
);

const interventionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Site",
      required: true,
    },
    secteurId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Secteur",
      required: true,
    },
    technicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    activeTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },
    status: {
      type: String,
      enum: [
        "A_PRENDRE_EN_CHARGE",
        "AFFECTEE",
        "EN_COURS",
        "TERMINEE",
      ],
      default: "A_PRENDRE_EN_CHARGE",
      required: true,
    },
    notes: {
      type: [noteSchema],
      default: [],
    },
    statusHistory: {
      type: [statusEventSchema],
      default: [],
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

interventionSchema.index({ location: "2dsphere" });

interventionSchema.index({ clientId: 1, createdAt: -1 });
interventionSchema.index({ technicianId: 1, status: 1 });
interventionSchema.index({ secteurId: 1, createdAt: -1 });

interventionSchema.index(
    { activeTechnicianId: 1 },
    {
        unique: true,
        sparse: true,
        name: "unique_active_technician",
    }
);

module.exports = mongoose.model("Intervention", interventionSchema);