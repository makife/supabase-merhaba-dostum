import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NATIVE_AUTH_REDIRECT, parseNativeOAuthCallback } from "./nativeOAuth";

test("Android callback scheme exactly matches the lowercase OAuth redirect", () => {
  const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
  const scheme = manifest.match(/android:scheme="([^"]+)"/)?.[1];
  assert.equal(`${scheme}://auth/callback`, NATIVE_AUTH_REDIRECT);
  assert.match(manifest, /android:launchMode="singleTask"/);
});

test("Google and Apple PKCE callbacks accept cold and warm URLs", () => {
  assert.deepEqual(parseNativeOAuthCallback(`${NATIVE_AUTH_REDIRECT}?code=test-code`), { kind: "code", code: "test-code" });
  assert.deepEqual(parseNativeOAuthCallback("Kelimele://auth/callback?code=test-code"), { kind: "code", code: "test-code" });
});

test("implicit callbacks require both session tokens", () => {
  assert.deepEqual(parseNativeOAuthCallback(`${NATIVE_AUTH_REDIRECT}#access_token=test-access&refresh_token=test-refresh`), {
    kind: "tokens", accessToken: "test-access", refreshToken: "test-refresh",
  });
  assert.equal(parseNativeOAuthCallback(`${NATIVE_AUTH_REDIRECT}#access_token=test-access`)?.kind, "error");
});

test("provider errors are handled without accepting unrelated deep links", () => {
  assert.deepEqual(parseNativeOAuthCallback(`${NATIVE_AUTH_REDIRECT}#error_description=Access+denied`), { kind: "error", message: "Access denied" });
  assert.equal(parseNativeOAuthCallback("https://example.com/kelimele://auth/callback?code=other"), null);
  assert.equal(parseNativeOAuthCallback("kelimele://auth/callback-other?code=other"), null);
});

test("Android consumes OAuth return before its long-background restart path", () => {
  const activity = readFileSync("android/app/src/main/java/com/ergan/kelimele/MainActivity.java", "utf8");
  const resume = activity.slice(activity.indexOf("public void onResume()"), activity.indexOf("private void clearPauseTime()"));
  const oauthBranch = resume.indexOf("if (returningFromOAuth)");
  assert.ok(oauthBranch >= 0 && oauthBranch < resume.indexOf("restartActivity(true)"));
  assert.match(resume.slice(oauthBranch, resume.indexOf("// BU BİR RESTART")), /returningFromOAuth = false;[\s\S]*clearPauseTime\(\);[\s\S]*dispatchForegroundEvent\(\);[\s\S]*return;/);
  assert.match(activity, /super\.onNewIntent\(intent\)/);
});