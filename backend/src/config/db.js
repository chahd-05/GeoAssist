const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const connection = await mongoose.connect(
      `mongodb://${process.env.MONGO_INITDB_ROOT_USERNAME}:${encodeURIComponent(
        process.env.MONGO_INITDB_ROOT_PASSWORD
      )}@localhost:27017/${process.env.MONGO_DATABASE}?authSource=admin`
    );

    console.log(`MongoDB connected: ${connection.connection.host}`);
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;