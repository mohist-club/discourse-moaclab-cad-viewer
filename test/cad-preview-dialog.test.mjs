import assert from "node:assert/strict";
import test from "node:test";
import { canPreview, dragHasFiles } from "../javascripts/discourse/lib/cad-formats.js";

test("the online preview takes viewable files only", () => {
  assert.ok(canPreview({ name: "case.STEP" }));
  assert.ok(canPreview({ name: "plate.dxf" }));
  assert.ok(canPreview({ name: "cap.3mf" }));
  assert.ok(!canPreview({ name: "notes.pdf" }));
  assert.ok(!canPreview({ name: "model.3dm" }));
  assert.ok(!canPreview(null));
});

test("only drags that carry files open the drop zone", () => {
  assert.ok(dragHasFiles({ dataTransfer: { types: ["Files"] } }));
  assert.ok(!dragHasFiles({ dataTransfer: { types: ["text/plain"] } }));
  assert.ok(!dragHasFiles({}));
});
