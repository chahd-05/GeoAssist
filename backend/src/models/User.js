const mongoose = require("mongoose");
const geoPointSchema = require("./schemas/geoPoint.schema");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["CLIENT", "TECHNICIEN"],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    availability: {
      type: Boolean,
      default: false,
    },
    location: {
      type: geoPointSchema,
      default: undefined,
    },
    positionUpdatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
