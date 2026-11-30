import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_DELETION_GRACE_DAYS, isDeletionExpired } from "./account.ts";
import { createSessionToken, SESSION_MAX_AGE_S, verifySessionToken } from "./auth.ts";

test("session tokens are user-bound, signed, and expire", () => {
  const previousSecret = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "test-session-secret-with-enough-length";
  try {
    const userId = "8f13c22c-3ddb-4c45-8b64-87e516b1ba30";
    const token = createSessionToken(userId, 1_000);
    assert.equal(verifySessionToken(token, 1_001), userId);

    const [, expiresAt, signature] = token.split(".");
    assert.equal(verifySessionToken(`${userId}.${expiresAt}.${signature}x`, 1_001), null);
    assert.equal(verifySessionToken(`1a7ecf6c-fb8b-43f9-ae52-f82ef5302e6a.${expiresAt}.${signature}`, 1_001), null);
    assert.equal(verifySessionToken(token, 1_000 + SESSION_MAX_AGE_S * 1_000 + 1), null);
    assert.equal(verifySessionToken(undefined), null);
  } finally {
    if (previousSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSecret;
  }
});

test("account deletion expires at the end of its grace period", () => {
  const requestedAt = "2026-01-01T00:00:00.000Z";
  const expiresAt = Date.parse(requestedAt) + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000;
  assert.equal(isDeletionExpired(null, expiresAt), false);
  assert.equal(isDeletionExpired(requestedAt, expiresAt - 1), false);
  assert.equal(isDeletionExpired(requestedAt, expiresAt), true);
});
