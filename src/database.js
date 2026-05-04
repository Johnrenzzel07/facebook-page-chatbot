// ============================================
// database.js — MongoDB connection via Mongoose
// ============================================
// Handles connecting to MongoDB with retry logic.
// Exports the connect function so the server
// can call it once at startup.
// ============================================

const mongoose = require("mongoose");
const config = require("./config");
const logger = require("./logger");

/**
 * Connect to MongoDB with automatic retry.
 * If the first attempt fails, it retries up to 5 times
 * with a 5-second delay between attempts.
 */
async function connectDB() {
  const MAX_RETRIES = 5;
  const RETRY_DELAY_MS = 5000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await mongoose.connect(config.MONGODB_URI);
      logger.info("MongoDB connected successfully");
      return;
    } catch (error) {
      logger.error(`MongoDB connection attempt ${attempt}/${MAX_RETRIES} failed: ${error.message}`);

      if (attempt === MAX_RETRIES) {
        logger.error("All MongoDB connection attempts failed. Chat history will NOT be saved.");
        // We don't crash — the bot still works, just without persistence.
        return;
      }

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

module.exports = { connectDB };
