import test from "node:test";
import assert from "node:assert/strict";
import {
  NOVAI_BASE_URL,
  NOVAI_DEFAULT_MODEL,
  NOVAI_SIGNUP_URL,
  buildNovaiVideoRequest,
  clampNovaiDuration,
  extractNovaiRawStatus,
  extractNovaiVideoUrl,
  isSafePublicHttpsUrl,
  mapRemoteStatus,
  resolveNovaiPoll,
  validateUserEmailHeader,
} from "./novaiApi";
import {
  DAILY_QUOTAS,
  createFreshCreditState,
  ensureTodayLedger,
  getMytDateKey,
  getRemainingCredits,
  isValidEmail,
  normalizeEmail,
  recordCreditUsage,
} from "./credits";
import {
  MODEL_GROUPS,
  VIDEO_MODELS,
  buildHubPromptText,
  getVideoModel,
} from "./models";

test("NovAI request builder produces cogvideox-flash payload with valid ratio and 5-6s duration", () => {
  assert.equal(NOVAI_BASE_URL, "https://aiapi-pro.com/v1");
  assert.equal(NOVAI_SIGNUP_URL, "https://aiapi-pro.com/register");
  assert.equal(clampNovaiDuration(10), 6);
  assert.equal(clampNovaiDuration(5), 5);
  assert.equal(clampNovaiDuration(Number.NaN), 5);

  const req = buildNovaiVideoRequest({
    prompt: "  A lantern floating over calm water at dusk  ",
    duration: 10,
    ratio: "9:16",
  });
  assert.equal(req.model, NOVAI_DEFAULT_MODEL);
  assert.equal(req.prompt, "A lantern floating over calm water at dusk");
  assert.equal(req.duration, 6);
  assert.equal(req.ratio, "9:16");
});

test("extractNovaiVideoUrl extracts MP4 URL from NovAI response shapes and blocks unsafe URLs", () => {
  assert.equal(
    extractNovaiVideoUrl({ video_url: "https://cdn.aiapi-pro.com/out.mp4" }),
    "https://cdn.aiapi-pro.com/out.mp4"
  );
  assert.equal(
    extractNovaiVideoUrl({ video_result: [{ url: "https://cdn.zhipuai.cn/clip.mp4" }] }),
    "https://cdn.zhipuai.cn/clip.mp4"
  );
  assert.equal(
    extractNovaiVideoUrl({ data: [{ url: "https://storage.example.com/v.mp4" }] }),
    "https://storage.example.com/v.mp4"
  );
  assert.equal(extractNovaiVideoUrl({}), null);

  assert.equal(isSafePublicHttpsUrl("https://cdn.aiapi-pro.com/video.mp4"), true);
  assert.equal(isSafePublicHttpsUrl("http://cdn.aiapi-pro.com/video.mp4"), false);
  assert.equal(isSafePublicHttpsUrl("https://localhost/video.mp4"), false);
  assert.equal(isSafePublicHttpsUrl("https://127.0.0.1/video.mp4"), false);
  assert.equal(isSafePublicHttpsUrl("https://10.0.0.5/video.mp4"), false);
  assert.equal(isSafePublicHttpsUrl("https://192.168.1.2/video.mp4"), false);
  assert.equal(isSafePublicHttpsUrl("https://169.254.169.254/latest/meta-data"), false);
});

test("email validation and x-user-email header guard work strictly", () => {
  assert.equal(normalizeEmail("  User@Example.COM  "), "user@example.com");
  assert.equal(isValidEmail("user@gmail.com"), true);
  assert.equal(isValidEmail("bad-email"), false);
  assert.equal(isValidEmail("a@b"), false);
  assert.equal(validateUserEmailHeader("  Test@Gmail.com "), "test@gmail.com");
  assert.equal(validateUserEmailHeader(""), null);
  assert.equal(validateUserEmailHeader(undefined), null);
});

test("MYT daily credit tracker deducts credits and auto-resets at 00:00 MYT", () => {
  // 2026-12-23 15:59 UTC == 2026-12-23 23:59 MYT
  const beforeMidnightMyt = Date.UTC(2026, 11, 23, 15, 59, 0);
  // 2026-12-23 16:01 UTC == 2026-12-24 00:01 MYT
  const afterMidnightMyt = Date.UTC(2026, 11, 23, 16, 1, 0);

  assert.equal(getMytDateKey(beforeMidnightMyt), "2026-12-23");
  assert.equal(getMytDateKey(afterMidnightMyt), "2026-12-24");

  let ledger = createFreshCreditState(beforeMidnightMyt);
  assert.equal(getRemainingCredits(ledger, "novai", beforeMidnightMyt), 10);
  assert.equal(getRemainingCredits(ledger, "google_flow", beforeMidnightMyt), 50);

  ledger = recordCreditUsage(ledger, "novai", 1, beforeMidnightMyt);
  ledger = recordCreditUsage(ledger, "google_flow", 10, beforeMidnightMyt);
  ledger = recordCreditUsage(ledger, "adobe_firefly", 1, beforeMidnightMyt);

  assert.equal(getRemainingCredits(ledger, "novai", beforeMidnightMyt), 9);
  assert.equal(getRemainingCredits(ledger, "google_flow", beforeMidnightMyt), 40);
  assert.equal(getRemainingCredits(ledger, "adobe_firefly", beforeMidnightMyt), null);
  assert.equal(ledger.used.adobe_firefly, 1);

  // After MYT midnight, ensureTodayLedger resets automatically
  const nextDay = ensureTodayLedger(ledger, afterMidnightMyt);
  assert.equal(nextDay.dateKey, "2026-12-24");
  assert.equal(getRemainingCredits(nextDay, "novai", afterMidnightMyt), 10);
  assert.equal(getRemainingCredits(nextDay, "google_flow", afterMidnightMyt), 50);
  assert.equal(nextDay.used.adobe_firefly, 0);
  assert.equal(DAILY_QUOTAS.length, 6);
});

test("multi-model registry covers NovAI, all 5 web platforms (incl. Google Flow Veo & Omni Flash), and Meta Muse", () => {
  const ids = VIDEO_MODELS.map((m) => m.id);
  assert.ok(ids.includes("novai-cogvideox"));
  assert.ok(ids.includes("google-flow-veo"));
  assert.ok(ids.includes("google-flow-omni"));
  assert.ok(ids.includes("dreamina"));
  assert.ok(ids.includes("pixverse"));
  assert.ok(ids.includes("leonardo"));
  assert.ok(ids.includes("adobe-firefly"));
  assert.ok(ids.includes("meta-muse"));
  assert.equal(MODEL_GROUPS.length, 3);

  const flowOmni = getVideoModel("google-flow-omni");
  assert.equal(flowOmni.mode, "hub");
  assert.equal(flowOmni.hubUrl, "https://labs.google/fx/tools/flow");

  const copied = buildHubPromptText({
    prompt: "Cinematic slow zoom on tropical coffee cup",
    model: flowOmni,
    duration: 10,
    aspectRatio: "9:16",
    imageCount: 2,
  });
  assert.ok(copied.includes("Aspect ratio 9:16"));
  assert.ok(copied.includes("10s"));
  assert.ok(copied.includes("2 reference images"));
});

test("NovAI status mapping recognises SUCCESS / finished / fail / timeout / submitted variants", () => {
  for (const v of ["SUCCESS", "success", "finished", "FINISH", "completed", "succeeded"]) {
    assert.equal(mapRemoteStatus(v), "completed", v);
  }
  for (const v of ["FAIL", "failure", "TIMEOUT", "rejected", "failed", "error"]) {
    assert.equal(mapRemoteStatus(v), "failed", v);
  }
  for (const v of ["submitted", "PENDING", "waiting", "queued", "", "something_new"]) {
    assert.equal(mapRemoteStatus(v), "queued", v);
  }
  assert.equal(mapRemoteStatus("IN_PROGRESS"), "processing");
});

test("NovAI poll: task_status SUCCESS and data object with url resolve to completed", () => {
  const a = resolveNovaiPoll({ id: "t1", task_status: "SUCCESS", video_result: [{ url: "https://cdn.example.com/a.mp4" }] });
  assert.equal(a.rawStatus, "SUCCESS");
  assert.equal(a.mappedStatus, "completed");
  assert.equal(a.videoUrl, "https://cdn.example.com/a.mp4");

  const b = resolveNovaiPoll({ data: { status: "SUCCESS", url: "https://cdn.example.com/b.mp4" } });
  assert.equal(b.rawStatus, "SUCCESS");
  assert.equal(b.mappedStatus, "completed");
  assert.equal(b.videoUrl, "https://cdn.example.com/b.mp4");
  assert.equal(b.hasVideoUrl, true);

  const c = resolveNovaiPoll({ status: "queued", data: { task_status: "PROCESSING" } });
  // top-level status wins when present
  assert.equal(c.mappedStatus, "queued");
  assert.equal(extractNovaiRawStatus({ data: { task_status: "PROCESSING" } }), "PROCESSING");
});

test("NovAI poll: FAIL maps to failed even if a url is present", () => {
  const f = resolveNovaiPoll({ task_status: "FAIL", result_url: "https://cdn.example.com/x.mp4" });
  assert.equal(f.mappedStatus, "failed");
});

test("NovAI poll: a safe HTTPS video url implies completed even with unknown status; unsafe urls do not", () => {
  const u = resolveNovaiPoll({ status: "weird_state", result_url: "https://cdn.example.com/done.mp4" });
  assert.equal(u.mappedStatus, "completed");
  assert.equal(u.videoUrl, "https://cdn.example.com/done.mp4");

  const d = resolveNovaiPoll({ data: { result_url: "https://cdn.example.com/obj.mp4" } });
  assert.equal(d.mappedStatus, "completed");

  const unsafe = resolveNovaiPoll({ status: "processing", video_url: "http://localhost/v.mp4" });
  assert.equal(unsafe.mappedStatus, "processing");
  assert.equal(unsafe.hasVideoUrl, false);
});
