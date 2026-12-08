const path = require("path");
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const { log } = require("console");

require("dotenv").config({
    path: path.resolve(__dirname, "../../.env"),
});

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "GeoAssist API is running",
    });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`server is running on port ${PORT}`)
    });
};

startServer();



