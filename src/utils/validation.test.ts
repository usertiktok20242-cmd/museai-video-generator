import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CONCURRENT_SLOTS,
  MIN_DURATION_SEC,
  MAX_DURATION_SEC,
  clampDuration,
  formatElapsed,
  validateImageFile,
  validateSlotForGeneration,
  parseApiStatus,
  getReadySlotIds,
  countActiveSlots,
  buildMusePayload,
  createInitialSlots,
  mergeUploadedSlots,
} from "./validation";

test("clampDuration restricts values strictly to 8–15 seconds", () => {
  assert.equal(clampDuration(3), MIN_DURATION_SEC);
  assert.equal(clampDuration(8), 8);
  assert.equal(clampDuration(11.6), 12);
  assert.equal(clampDuration(15), 15);
  assert.equal(clampDuration(30), MAX_DURATION_SEC);
  assert.equal(clampDuration(Number.NaN), 10);
});

test("formatElapsed formats seconds into mm:ss", () => {
  assert.equal(formatElapsed(0), "00:00");
  assert.equal(formatElapsed(9), "00:09");
  assert.equal(formatElapsed(75), "01:15");
  assert.equal(formatElapsed(-5), "00:00");
});

test("validateImageFile accepts valid JPG/PNG/WEBP under 8MB and rejects others", () => {
  assert.equal(validateImageFile({ type: "image/jpeg", size: 500_000 }).valid, true);
  assert.equal(validateImageFile({ type: "image/png", size: 1_200_000 }).valid, true);
  assert.equal(validateImageFile({ type: "image/webp", size: 2_000_000 }).valid, true);
  assert.equal(validateImageFile({ type: "image/gif", size: 100_000 }).valid, false);
  assert.equal(validateImageFile({ type: "image/jpeg", size: 0 }).valid, false);
  assert.equal(validateImageFile({ type: "image/jpeg", size: 9 * 1024 * 1024 }).valid, false);
});

test("createInitialSlots creates exactly 4 vertical video slots", () => {
  const slots = createInitialSlots();
  assert.equal(slots.length, MAX_CONCURRENT_SLOTS);
  assert.equal(slots[0].slotNumber, 1);
  assert.equal(slots[3].slotNumber, 4);
  assert.ok(slots.every((s) => s.status === "empty" && s.duration === 10));
});

test("validateSlotForGeneration enforces image, prompt, and duration range", () => {
  const [slot] = createInitialSlots();
  assert.equal(validateSlotForGeneration(slot).valid, false);

  slot.imageDataUrl = "data:image/jpeg;base64,/9j/4AAQ";
  assert.equal(validateSlotForGeneration(slot).valid, false);

  slot.prompt = "hi";
  assert.equal(validateSlotForGeneration(slot).valid, false);

  slot.prompt = "Slow camera push-in with warm sunlight.";
  assert.equal(validateSlotForGeneration(slot).valid, true);

  slot.duration = 20;
  assert.equal(validateSlotForGeneration(slot).valid, false);
});

test("parseApiStatus maps upstream job states cleanly", () => {
  assert.equal(parseApiStatus("pending"), "queued");
  assert.equal(parseApiStatus("in_progress"), "processing");
  assert.equal(parseApiStatus("processing"), "processing");
  assert.equal(parseApiStatus("completed"), "completed");
  assert.equal(parseApiStatus("succeeded"), "completed");
  assert.equal(parseApiStatus("failed"), "failed");
  assert.equal(parseApiStatus("expired"), "failed");
});

test("getReadySlotIds and countActiveSlots respect 4-slot concurrency", () => {
  const slots = createInitialSlots();
  slots[0].imageDataUrl = "data:image/jpeg;base64,abc";
  slots[0].status = "ready";
  slots[1].imageDataUrl = "data:image/jpeg;base64,def";
  slots[1].status = "processing";
  slots[2].imageDataUrl = "data:image/jpeg;base64,ghi";
  slots[2].status = "failed";
  slots[3].imageDataUrl = "data:image/jpeg;base64,jkl";
  slots[3].status = "completed";

  assert.deepEqual(getReadySlotIds(slots), ["slot-1", "slot-3"]);
  assert.equal(countActiveSlots(slots), 1);
});

test("buildMusePayload produces 720p 9:16 payloads for Meta and OpenRouter", () => {
  const metaPayload = buildMusePayload("meta", {
    prompt: "Camera glides forward gently",
    duration: 12,
    imageDataUrl: "data:image/jpeg;base64,abc",
  });
  assert.equal(metaPayload.model, "muse-video-2.0");
  assert.equal(metaPayload.ratio, "9:16");
  assert.equal(metaPayload.duration, 12);
  assert.equal("size" in metaPayload, false);
  assert.equal("seconds" in metaPayload, false);
  assert.equal("aspect_ratio" in metaPayload, false);

  const orPayload = buildMusePayload("openrouter", {
    prompt: "Camera glides forward gently",
    duration: 20,
    imageDataUrl: "data:image/jpeg;base64,abc",
  });
  assert.equal(orPayload.model, "meta/muse-video-2");
  assert.equal(orPayload.resolution, "720p");
  assert.equal(orPayload.aspect_ratio, "9:16");
  assert.equal(orPayload.duration, 15);
});

test("mergeUploadedSlots fills empty slots first without touching active slots", () => {
  const slots = createInitialSlots();
  slots[0].status = "processing";
  slots[0].imageName = "active.jpg";
  slots[0].imageDataUrl = "data:image/jpeg;base64,active";

  const updated = mergeUploadedSlots(slots, [
    { imageDataUrl: "data:image/jpeg;base64,one", imageName: "one.jpg" },
    { imageDataUrl: "data:image/jpeg;base64,two", imageName: "two.jpg" },
  ]);

  assert.equal(updated[0].imageName, "active.jpg");
  assert.equal(updated[0].status, "processing");
  assert.equal(updated[1].imageName, "one.jpg");
  assert.equal(updated[1].status, "ready");
  assert.equal(updated[2].imageName, "two.jpg");
  assert.equal(updated[2].status, "ready");
  assert.equal(updated[3].status, "empty");
});
