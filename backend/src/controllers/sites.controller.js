const Site = require("../models/Site");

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

module.exports = { getMySites };