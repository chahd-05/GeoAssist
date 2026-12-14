const Secteur = require("../models/Secteur");

const getSecteurs = async (req, res, next) => {
  try {
    const secteurs = await Secteur.find()
      .select("code label isActive")
      .sort({ code: 1 });

    return res.status(200).json({
      success: true,
      results: secteurs.length,
      data: { secteurs },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getSecteurs };