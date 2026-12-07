import assert from "node:assert/strict";
import test from "node:test";
import { categoryIdFromPath, opensViewer } from "../javascripts/discourse/lib/cad-category-redirect.js";

test("category id from the slug path", () => {
  assert.equal(categoryIdFromPath("resources/9"), 9);
  assert.equal(categoryIdFromPath("keyboards/singakbd/7"), 7);
  assert.equal(categoryIdFromPath("9"), 9);
  assert.equal(categoryIdFromPath("resources"), 0);
  assert.equal(categoryIdFromPath(undefined), 0);
});

test("only the library category's default list opens /viewer", () => {
  const to = (name, path, queryParams = {}) => ({ name, params: { category_slug_path_with_id: path }, queryParams });
  assert.ok(opensViewer(to("discovery.category", "resources/9"), 9));
  assert.ok(opensViewer(to("discovery.latestCategory", "resources/9"), 9));
  assert.ok(!opensViewer(to("discovery.topCategory", "resources/9"), 9));
  assert.ok(!opensViewer(to("discovery.category", "resources/19"), 9));
  assert.ok(!opensViewer(to("discovery.category", "event/5"), 9));
  assert.ok(!opensViewer(to("discovery.category", "resources/9", { list: "1" }), 9));
  assert.ok(!opensViewer(to("editCategory.tabs", "resources/9"), 9));
  assert.ok(!opensViewer(to("discovery.category", "resources/9"), 0));
  assert.ok(!opensViewer(null, 9));
});
