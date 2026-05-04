// ============================================
// server.js — Main Entry Point
// ============================================
// Boots the Express server, connects to MongoDB,
// mounts the webhook routes, and starts listening.
// ============================================

const express = require("express");
const config = require("./config");
const logger = require("./logger");
const { connectDB } = require("./database");
const webhookRoutes = require("./routes/webhook");

const app = express();

// ============================================
// Middleware
// ============================================

// Parse incoming JSON bodies (Facebook sends JSON webhooks)
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// ============================================
// Routes
// ============================================

// Health check endpoint — useful for monitoring and deployment platforms
app.get("/", (req, res) => {
  res.json({
    status: "running",
    bot: "AnjoWorld AI Chatbot",
    timestamp: new Date().toISOString(),
  });
});

// Facebook Messenger webhook
app.use("/webhook", webhookRoutes);

// ============================================
// Start Server
// ============================================

async function startServer() {
  // Step 1: Connect to MongoDB (non-blocking — bot works without DB)
  await connectDB();

  // Step 2: Start Express server
  app.listen(config.PORT, () => {
    logger.info(`Server running on port ${config.PORT}`);
    logger.info(`Webhook URL: http://localhost:${config.PORT}/webhook`);
    logger.info(`Health check: http://localhost:${config.PORT}/`);
    logger.info("Bot is ready to receive messages");
  });
}

startServer().catch((error) => {
  logger.error(`Failed to start server: ${error.message}`);
  process.exit(1);
});

module.exports = app; // Export for testing
