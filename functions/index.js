const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

const ALLOWED_COUNTRIES = new Set([
  "US", "NI", "JP", "MX", "DE", "BR", "KR", "GB", "CA", "ES", "AR"
]);

const RELAY_TTL_MS = 15 * 60 * 1000;
const RATE_LIMIT_MS = 3000;

exports.sendRelayMessage = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before broadcasting to the relay.");
  }

  const uid = request.auth.uid;
  const rawCountry = String(request.data?.country || "US").trim().toUpperCase();
  const country = ALLOWED_COUNTRIES.has(rawCountry) ? rawCountry : "US";
  const text = String(request.data?.text || "").replace(/\s+/g, " ").trim().slice(0, 220);

  let vaultRef = null;
  if (request.data?.vaultRef && typeof request.data.vaultRef === "object") {
    const refCountry = String(request.data.vaultRef.cCode || "").trim().toUpperCase();
    const refIdx = Number(request.data.vaultRef.idx);
    if (ALLOWED_COUNTRIES.has(refCountry) && Number.isInteger(refIdx) && refIdx >= 0 && refIdx < 1000) {
      vaultRef = { cCode: refCountry, idx: refIdx };
    }
  }

  if (!text && !vaultRef) {
    throw new HttpsError("invalid-argument", "Message or vault reference is required.");
  }

  const now = Date.now();
  const rateRef = db.collection("relay_ratelimits").doc(uid);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rateRef);
    const lastSent = snap.exists ? Number(snap.data()?.lastSent || 0) : 0;
    if (now - lastSent < RATE_LIMIT_MS) {
      throw new HttpsError("resource-exhausted", "Wait 3 seconds between broadcasts.");
    }
    tx.set(rateRef, { lastSent: now }, { merge: true });
  });

  const tokenName = String(request.auth.token?.name || "").trim();
  const emailPrefix = String(request.auth.token?.email || "").split("@")[0].trim();
  const alias = (tokenName || emailPrefix || "HOLDER").replace(/[^a-zA-Z0-9_\- ]/g, "").trim().slice(0, 24) || "HOLDER";

  const payload = {
    uid,
    country,
    alias,
    text: text || "Shared sealed vault coordinates",
    vaultRef,
    createdAt: now,
    expiresAt: now + RELAY_TTL_MS
  };

  const docRef = await db.collection("global_chat").add(payload);
  return { ok: true, id: docRef.id, expiresAt: payload.expiresAt };
});
