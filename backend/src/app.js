const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/auth.routes")
const secteurRoutes = require("./routes/secteurs.routes");
const sitesRoutes = require("./routes/sites.routes");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/secteurs", secteurRoutes)
app.use("/api/sites", sitesRoutes)

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "GeoAssist API is running",
    });
});

module.exports = app;