// The library category's own page (/c/<slug>/<id>, its default list) opens
// /viewer instead: the drawings page is that category's Instagram-style
// page, so the 资源 entry anywhere on the site leads there whatever theme is
// in use. Other lists of the category (hot, top, new, unread, subcategories
// /none), editing it and a ?list=1 link keep Discourse's own page.

const LIST_ROUTES = new Set(["discovery.category", "discovery.latestCategory"]);

// The category id at the end of the route's slug path ("resources/9",
// "parent/child/12"), or 0.
export function categoryIdFromPath(path) {
  const match = /(?:^|\/)(\d+)$/.exec(String(path ?? ""));
  return match ? Number(match[1]) : 0;
}

// Whether a transition to `to` (an Ember RouteInfo-like object: name,
// params, queryParams) should open /viewer instead.
export function opensViewer(to, categoryId) {
  if (!to || !categoryId || !LIST_ROUTES.has(to.name)) return false;
  if (to.queryParams?.list) return false;
  return categoryIdFromPath(to.params?.category_slug_path_with_id) === categoryId;
}

export default function installCategoryRedirect(api, categoryId) {
  if (!categoryId) return;
  const router = api.container.lookup("service:router");
  if (!router?.on) return;
  router.on("routeWillChange", (transition) => {
    if (transition.isAborted || !opensViewer(transition.to, categoryId)) return;
    transition.abort();
    router.replaceWith("/viewer");
  });
  // the first page of a hard load can be routed before the listener above
  api.onPageChange(() => {
    if (opensViewer(router.currentRoute, categoryId)) router.replaceWith("/viewer");
  });
}
