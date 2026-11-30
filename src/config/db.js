const mongoose = require("mongoose");
const { syncAndBackfillUserIds } = require("../utils/userId");

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ MongoDB Connected");
    await syncAndBackfillUserIds();
  } catch (error) {
    console.error("❌ MongoDB Error:", error);
    process.exit(1);
  }
};

module.exports = connectDB;
