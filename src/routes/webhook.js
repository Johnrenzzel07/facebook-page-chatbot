// ============================================
// routes/webhook.js — Facebook Webhook Routes
// ============================================
// Two endpoints:
//   GET  /webhook  — Verification (Facebook pings this once)
//   POST /webhook  — Receives incoming messages
// ============================================

const express = require("express");
const router = express.Router();
const config = require("../config");
const logger = require("../logger");
const { getAIResponse } = require("../services/groqService");
const { sendMessage, sendTypingIndicator } = require("../services/messengerService");

// ============================================
// GET /webhook — Webhook Verification
// ============================================
// Facebook sends a GET request with a challenge
// when you first register your webhook URL.
// You must verify the token and echo back the
// challenge to prove you own the endpoint.
// ============================================

router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  // Check that all required params are present
  if (!mode || !token) {
    logger.warn("Webhook verification missing parameters");
    return res.sendStatus(400);
  }

  // Verify the mode and token match what we set
  if (mode === "subscribe" && token === config.VERIFY_TOKEN) {
    logger.info("Webhook verified successfully");
    return res.status(200).send(challenge);
  }

  // Token mismatch
  logger.warn("Webhook verification failed — token mismatch");
  return res.sendStatus(403);
});

// ============================================
// POST /webhook — Receive Incoming Messages
// ============================================
// Facebook sends message events here as JSON.
// We extract the sender ID and message text,
// generate an AI reply, and send it back.
// ============================================

router.post("/", async (req, res) => {
  const body = req.body;

  // Verify this is a page subscription event
  if (body.object !== "page") {
    logger.warn(`Received non-page event: ${body.object}`);
    return res.sendStatus(404);
  }

  // IMPORTANT: Respond to Facebook with 200 immediately.
  // Facebook will retry the webhook if you don't respond
  // within 20 seconds, which can cause duplicate messages.
  res.sendStatus(200);

  // Process each entry (usually just one)
  for (const entry of body.entry) {
    // Get the messaging events (may contain multiple)
    const events = entry.messaging;
    if (!events) continue;

    for (const event of events) {
      // Only process text messages (skip postbacks, reactions, etc.)
      if (!event.message || !event.message.text) {
        logger.info("Skipping non-text event (postback, attachment, etc.)");
        continue;
      }

      // Skip echo messages (messages sent BY the page)
      if (event.message.is_echo) {
        logger.info("Skipping echo message");
        continue;
      }

      const senderId = event.sender.id;
      const messageText = event.message.text;

      logger.info(`Message from ${senderId}: "${messageText}"`);

      // Process the message asynchronously
      handleMessage(senderId, messageText);
    }
  }
});

/**
 * Handles an individual message:
 * 1. Show typing indicator
 * 2. Get AI response from Groq
 * 3. Send the response back to the user
 *
 * @param {string} senderId - Facebook PSID
 * @param {string} messageText - The user's message
 */
async function handleMessage(senderId, messageText) {
  try {
    // Step 1: Show typing indicator so the user knows we're working
    await sendTypingIndicator(senderId);

    // Step 2: Get AI response from Groq LLaMA 3
    const aiResponse = await getAIResponse(senderId, messageText);

    // Step 3: Send the response back to the user via Messenger
    await sendMessage(senderId, aiResponse);

    logger.info(`Reply sent to ${senderId}: "${aiResponse.substring(0, 100)}..."`);
  } catch (error) {
    logger.error(`Error handling message from ${senderId}: ${error.message}`);

    // Send a friendly error message to the user
    try {
      await sendMessage(
        senderId,
        "Sorry, something went wrong on our end. Please try again later."
      );
    } catch (sendError) {
      logger.error(`Failed to send error message: ${sendError.message}`);
    }
  }
}

module.exports = router;
