// ============================================
// services/groqService.js — Groq LLaMA 3 API
// ============================================
// Handles sending messages to the Groq API
// and receiving AI-generated responses.
// Includes retry logic for transient failures.
// ============================================

const Groq = require("groq-sdk");
const config = require("../config");
const logger = require("../logger");
const Conversation = require("../models/Conversation");

// Initialize the Groq client with the API key
const groq = new Groq({ apiKey: config.GROQ_API_KEY });

/**
 * Fetches the recent conversation history for a user from MongoDB.
 * Returns the last 10 messages to provide context to the AI
 * without exceeding token limits.
 *
 * @param {string} senderId - Facebook Page-Scoped User ID
 * @returns {Array} Array of {role, content} objects
 */
async function getConversationHistory(senderId) {
  try {
    const conversation = await Conversation.findOne({ senderId });
    if (!conversation || !conversation.messages.length) {
      return [];
    }

    // Return only the last 10 messages to keep context manageable
    return conversation.messages.slice(-10).map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));
  } catch (error) {
    logger.error(`Failed to fetch conversation history: ${error.message}`);
    return []; // Return empty if DB fails — the bot still works
  }
}

/**
 * Saves a user message and the AI response to MongoDB.
 *
 * @param {string} senderId - Facebook Page-Scoped User ID
 * @param {string} userMessage - The message the user sent
 * @param {string} aiResponse - The AI's reply
 */
async function saveConversation(senderId, userMessage, aiResponse) {
  try {
    await Conversation.findOneAndUpdate(
      { senderId },
      {
        $push: {
          messages: {
            $each: [
              { role: "user", content: userMessage },
              { role: "assistant", content: aiResponse },
            ],
          },
        },
      },
      { upsert: true, new: true } // Create document if it doesn't exist
    );
    logger.info(`Conversation saved for sender: ${senderId}`);
  } catch (error) {
    logger.error(`Failed to save conversation: ${error.message}`);
    // Non-fatal — don't crash the bot
  }
}

/**
 * Sends a message to Groq LLaMA 3 and returns the AI response.
 * Includes conversation history for context and retry logic
 * for transient API failures (rate limits, server errors).
 *
 * @param {string} senderId - Facebook PSID (for history lookup)
 * @param {string} userMessage - The user's message text
 * @returns {string} The AI-generated response text
 */
async function getAIResponse(senderId, userMessage) {
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 2000;

  // Step 1: Get conversation history from MongoDB
  const history = await getConversationHistory(senderId);

  // Step 2: Build the messages array for Groq
  // System prompt first, then conversation history, then the new message
  const messages = [
    { role: "system", content: config.SYSTEM_PROMPT },
    ...history,
    { role: "user", content: userMessage },
  ];

  // Step 3: Call Groq API with retry logic
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      logger.info(`Groq API call attempt ${attempt} for sender: ${senderId}`);

      const chatCompletion = await groq.chat.completions.create({
        messages,
        model: config.GROQ_MODEL,
        temperature: 0.7,      // Balanced creativity
        max_tokens: 800,        // Enough room for styled responses
        top_p: 0.9,
        stream: false,
      });

      const aiResponse = chatCompletion.choices[0]?.message?.content;

      if (!aiResponse) {
        throw new Error("Empty response from Groq API");
      }

      logger.info(`Groq API response received for sender: ${senderId}`);

      // Step 4: Save conversation to MongoDB
      await saveConversation(senderId, userMessage, aiResponse);

      return aiResponse;
    } catch (error) {
      logger.error(`Groq API attempt ${attempt}/${MAX_RETRIES} failed: ${error.message}`);

      // If this was the last attempt, return a fallback message
      if (attempt === MAX_RETRIES) {
        logger.error("All Groq API retries exhausted");
        return "I'm sorry, I'm having trouble processing your request right now. Please try again in a moment.";
      }

      // Wait before retrying (exponential backoff)
      const delay = RETRY_DELAY_MS * attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

module.exports = { getAIResponse };
