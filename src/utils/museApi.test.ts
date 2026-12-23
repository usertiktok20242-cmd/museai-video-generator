import test from "node:test";
import assert from "node:assert/strict";
import {
  toMuseRatio,
  resolveRequestedRatio,
  collectSlotImageDataUrls,
  withReferenceImageTags,
  buildMetaVideoRequest,
  MAX_IMAGES_PER_SLOT,
} from "./museApi";
import { createInitialSlots, getSlotImages, withSlotImages, mergeUploadedSlots } from "./validation";

test("toMuseRatio maps pixel sizes and ratio strings to Muse ratios", () => {
  assert.equal(toMuseRatio("720x1280"), "9:16");
  assert.equal(toMuseRatio("1280x720"), "16:9");
  assert.equal(toMuseRatio("960x960"), "1:1");
  assert.equal(toMuseRatio("720x720"), "1:1");
  assert.equal(toMuseRatio("720×1280"), "9:16");
  assert.equal(toMuseRatio("9:16"), "9:16");
  assert.equal(toMuseRatio(" 16 : 9 "), "16:9");
  assert.equal(toMuseRatio("21:9"), "21:9");
  assert.equal(toMuseRatio("bogus"), "9:16");
  assert.equal(toMuseRatio(undefined), "9:16");
});

test("resolveRequestedRatio reads ratio / aspectRatio / size fields", () => {
  assert.equal(resolveRequestedRatio({}), "9:16");
  assert.equal(resolveRequestedRatio({ aspectRatio: "9:16" }), "9:16");
  assert.equal(resolveRequestedRatio({ ratio: "16:9" }), "16:9");
  assert.equal(resolveRequestedRatio({ size: "1280x720" }), "16:9");
  assert.equal(resolveRequestedRatio({ aspectRatio: "nonsense", size: "720x1280" }), "9:16");
});

test("collectSlotImageDataUrls supports legacy single image and new multi-image payloads", () => {
  assert.deepEqual(collectSlotImageDataUrls({ imageDataUrl: "data:image/jpeg;base64,a" }), [
    "data:image/jpeg;base64,a",
  ]);
  assert.deepEqual(
    collectSlotImageDataUrls({
      imageDataUrl: "data:image/jpeg;base64,a",
      imageDataUrls: ["data:image/jpeg;base64,a", "data:image/png;base64,b", "data:image/webp;base64,c"],
    }),
    ["data:image/jpeg;base64,a", "data:image/png;base64,b", "data:image/webp;base64,c"]
  );
  assert.deepEqual(collectSlotImageDataUrls({ imageDataUrls: [] , imageDataUrl: "data:image/jpeg;base64,a" }), [
    "data:image/jpeg;base64,a",
  ]);
  assert.deepEqual(collectSlotImageDataUrls({}), []);
  assert.equal(MAX_IMAGES_PER_SLOT, 3);
});

test("buildMetaVideoRequest sends ratio + duration and never size/seconds/aspect_ratio", () => {
  const body = buildMetaVideoRequest({
    prompt: "Slow push-in",
    duration: 10,
    ratio: "9:16",
    referenceImages: [{ file_id: "file-1" }],
  });
  assert.deepEqual(body, {
    model: "muse-video-2.0",
    prompt: "Slow push-in",
    reference_images: [{ file_id: "file-1" }],
    duration: 10,
    ratio: "9:16",
  });
  for (const forbidden of ["size", "seconds", "aspect_ratio"]) {
    assert.equal(forbidden in body, false, forbidden + " must not be sent");
  }
});

test("buildMetaVideoRequest converts a legacy size value into ratio and passes up to 3 images", () => {
  const body = buildMetaVideoRequest({
    prompt: "Pan",
    duration: 12,
    ratio: "720x1280",
    referenceImages: [{ file_id: "f1" }, { image_url: "data:image/png;base64,b" }, { file_id: "f3" }],
  });
  assert.equal(body.ratio, "9:16");
  assert.equal((body.reference_images as unknown[]).length, 3);
  assert.match(String(body.prompt), /@Image1, @Image2 and @Image3/);
});

test("withReferenceImageTags only annotates multi-image prompts without existing tags", () => {
  assert.equal(withReferenceImageTags("Hello", 1), "Hello");
  assert.match(withReferenceImageTags("Hello", 2), /@Image1 and @Image2/);
  assert.equal(withReferenceImageTags("Use @Image1 and @Image2", 2), "Use @Image1 and @Image2");
});

test("slot image helpers keep images[] and legacy imageDataUrl in sync, capped at 3", () => {
  const slot = createInitialSlots()[0];
  assert.deepEqual(getSlotImages(slot), []);
  const imgs = [1, 2, 3, 4].map((n) => ({ id: "i" + n, dataUrl: "data:image/jpeg;base64," + n, name: n + ".jpg" }));
  const three = withSlotImages(slot, imgs);
  assert.equal(three.images.length, 3);
  assert.equal(three.imageDataUrl, "data:image/jpeg;base64,1");
  assert.equal(three.imageName, "1.jpg (+2)");
  const none = withSlotImages(three, []);
  assert.equal(none.imageDataUrl, null);
  assert.equal(none.images.length, 0);

  // Legacy slot without images[] falls back to imageDataUrl
  const legacy = { ...slot, imageDataUrl: "data:image/jpeg;base64,x", imageName: "x.jpg", images: [] };
  assert.equal(getSlotImages(legacy).length, 1);

  const merged = mergeUploadedSlots(createInitialSlots(), [
    { imageDataUrl: "data:image/jpeg;base64,one", imageName: "one.jpg" },
  ]);
  assert.equal(merged[0].images.length, 1);
  assert.equal(merged[0].images[0].name, "one.jpg");
});
