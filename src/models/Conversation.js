// ============================================
// models/Conversation.js — Chat history schema
// ============================================
// Stores every message exchange (user + bot)
// in MongoDB, keyed by the sender's Facebook
// PSID (Page-Scoped ID).
// ============================================

const mongoose = require("mongoose");

// A single message in the conversation
const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false } // No need for individual message IDs
);

// One document per Facebook user (identified by PSID)
const conversationSchema = new mongoose.Schema(
  {
    senderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    messages: [messageSchema],
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
  }
);

module.exports = mongoose.model("Conversation", conversationSchema);
