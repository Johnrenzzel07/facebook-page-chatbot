// ============================================
// get-permanent-page-token.js
// ============================================
// Exchanges a short-lived USER access token for a
// long-lived user token, then fetches never-expiring
// page access tokens from /me/accounts.
//
// Usage:
//   1. Set FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, and
//      SHORT_LIVED_USER_TOKEN in .env (see .env.example)
//   2. npm run get-page-token
//
// How to get SHORT_LIVED_USER_TOKEN:
//   https://developers.facebook.com/tools/explorer/
//   Select your app → Get User Access Token → permissions:
//   pages_show_list, pages_messaging, pages_manage_metadata
// ============================================

require("dotenv").config();
const axios = require("axios");

const GRAPH_API = "https://graph.facebook.com/v19.0";

const APP_ID = process.env.FACEBOOK_APP_ID;
const APP_SECRET = process.env.FACEBOOK_APP_SECRET;
const SHORT_LIVED_USER_TOKEN = process.env.SHORT_LIVED_USER_TOKEN;

function fail(message) {
  console.error(`\n[ERROR] ${message}\n`);
  process.exit(1);
}

async function exchangeForLongLivedUserToken(shortLivedToken) {
  const { data } = await axios.get(`${GRAPH_API}/oauth/access_token`, {
    params: {
      grant_type: "fb_exchange_token",
      client_id: APP_ID,
      client_secret: APP_SECRET,
      fb_exchange_token: shortLivedToken,
    },
  });
  return data.access_token;
}

async function getPageAccounts(longLivedUserToken) {
  const { data } = await axios.get(`${GRAPH_API}/me/accounts`, {
    params: { access_token: longLivedUserToken },
  });
  return data.data || [];
}

async function debugToken(token) {
  const appToken = `${APP_ID}|${APP_SECRET}`;
  const { data } = await axios.get(`${GRAPH_API}/debug_token`, {
    params: { input_token: token, access_token: appToken },
  });
  return data.data;
}

async function main() {
  if (!APP_ID || !APP_SECRET) {
    fail(
      "Missing FACEBOOK_APP_ID or FACEBOOK_APP_SECRET in .env\n" +
        "Find these at: Facebook Developer Portal → Your App → App Settings → Basic"
    );
  }

  if (!SHORT_LIVED_USER_TOKEN) {
    fail(
      "Missing SHORT_LIVED_USER_TOKEN in .env\n" +
        "Get one from Graph API Explorer:\n" +
        "  https://developers.facebook.com/tools/explorer/\n" +
        "Permissions needed: pages_show_list, pages_messaging, pages_manage_metadata"
    );
  }

  console.log("Exchanging short-lived user token for long-lived token...");
  const longLivedUserToken = await exchangeForLongLivedUserToken(SHORT_LIVED_USER_TOKEN);

  console.log("Fetching page accounts...");
  const pages = await getPageAccounts(longLivedUserToken);

  if (pages.length === 0) {
    fail(
      "No pages found for this user token.\n" +
        "Make sure you granted pages_show_list and selected the correct Facebook account."
    );
  }

  console.log("\n========================================");
  console.log("Permanent page access tokens");
  console.log("(do not expire unless permissions are revoked)");
  console.log("========================================\n");

  for (const page of pages) {
    const info = await debugToken(page.access_token);
    const expires = info.expires_at === 0 ? "never" : new Date(info.expires_at * 1000).toISOString();

    console.log(`Page: ${page.name} (ID: ${page.id})`);
    console.log(`Expires: ${expires}`);
    console.log(`Token:\n${page.access_token}\n`);
  }

  if (pages.length === 1) {
    console.log("----------------------------------------");
    console.log("Copy the token above into your .env file:");
    console.log(`PAGE_ACCESS_TOKEN=${pages[0].access_token}`);
    console.log("----------------------------------------\n");
  } else {
    console.log("Copy the token for your page into PAGE_ACCESS_TOKEN in .env\n");
  }
}

main().catch((err) => {
  const fbMsg = err.response?.data?.error?.message;
  fail(fbMsg || err.message);
});
