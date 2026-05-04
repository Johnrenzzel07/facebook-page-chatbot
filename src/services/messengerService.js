// ============================================
// services/messengerService.js — Facebook API
// ============================================
// Handles sending messages back to users via
// the Facebook Graph API Send API.
// Includes retry logic for transient failures.
// ============================================

const axios = require("axios");
const config = require("../config");
const logger = require("../logger");

// Facebook Graph API endpoint for sending messages
const GRAPH_API_URL = "https://graph.facebook.com/v19.0/me/messages";

/**
 * Sends a text message to a Facebook user via the Send API.
 * Facebook has a 2000 character limit per message, so long
 * responses are automatically split into multiple messages.
 *
 * @param {string} senderId - Facebook Page-Scoped User ID
 * @param {string} text - The message text to send
 */
async function sendMessage(senderId, text) {
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 1000;
  const FB_CHAR_LIMIT = 2000;

  // Split long messages into chunks if needed
  const chunks = splitMessage(text, FB_CHAR_LIMIT);

  for (const chunk of chunks) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        // Build the request body per Facebook's Send API spec
        const requestBody = {
          recipient: { id: senderId },
          message: { text: chunk },
        };

        await axios.post(GRAPH_API_URL, requestBody, {
          params: { access_token: config.PAGE_ACCESS_TOKEN },
          timeout: 10000, // 10 second timeout
        });

        logger.info(`Message sent to ${senderId} (${chunk.length} chars)`);
        break; // Success — move to next chunk

      } catch (error) {
        const status = error.response?.status;
        const fbError = error.response?.data?.error?.message || error.message;

        logger.error(
          `Send API attempt ${attempt}/${MAX_RETRIES} failed ` +
          `(status: ${status}): ${fbError}`
        );

        // Don't retry on client errors (invalid token, blocked user, etc.)
        if (status && status >= 400 && status < 500) {
          logger.error("Client error — skipping retries");
          break;
        }

        if (attempt === MAX_RETRIES) {
          logger.error(`Failed to send message to ${senderId} after all retries`);
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
      }
    }
  }
}

/**
 * Sends a "typing on" indicator so the user knows
 * the bot is processing their message.
 *
 * @param {string} senderId - Facebook Page-Scoped User ID
 */
async function sendTypingIndicator(senderId) {
  try {
    await axios.post(GRAPH_API_URL, {
      recipient: { id: senderId },
      sender_action: "typing_on",
    }, {
      params: { access_token: config.PAGE_ACCESS_TOKEN },
      timeout: 5000,
    });
  } catch (error) {
    // Non-critical — don't let this break the flow
    logger.warn(`Typing indicator failed: ${error.message}`);
  }
}

/**
 * Splits a long message into chunks that fit within
 * Facebook's character limit. Tries to split on newlines
 * or spaces for cleaner breaks.
 *
 * @param {string} text - The full message text
 * @param {number} limit - Maximum characters per chunk
 * @returns {string[]} Array of message chunks
 */
function splitMessage(text, limit) {
  if (text.length <= limit) return [text];

  const chunks = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= limit) {
      chunks.push(remaining);
      break;
    }

    // Try to find a good break point (newline or space)
    let breakPoint = remaining.lastIndexOf("\n", limit);
    if (breakPoint === -1 || breakPoint < limit * 0.5) {
      breakPoint = remaining.lastIndexOf(" ", limit);
    }
    if (breakPoint === -1 || breakPoint < limit * 0.5) {
      breakPoint = limit; // Hard break as last resort
    }

    chunks.push(remaining.substring(0, breakPoint));
    remaining = remaining.substring(breakPoint).trimStart();
  }

  return chunks;
}

module.exports = { sendMessage, sendTypingIndicator };
