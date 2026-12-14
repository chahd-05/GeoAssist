const mongoose = require("mongoose");
const geoPointSchema = require("./schemas/geoPoint.schema");

const siteSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    secteurId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Secteur",
      required: true,
    },
  },
  { timestamps: true }
);

siteSchema.index({ clientId: 1 });
siteSchema.index({ secteurId: 1 });

module.exports = mongoose.model("Site", siteSchema);
