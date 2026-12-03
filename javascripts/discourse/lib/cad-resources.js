// The resources page: /viewer without parameters shown as an Instagram
// profile of the library category (resources_page setting). It replaces the
// plugin's drawing list on screen when there is one (the list stays in the
// DOM, hidden by the body class), and shows on its own when the plugin
// renders no list. It reads only public Discourse JSON:
//   /c/<id>/show.json             name, description, about topic
//   /c/<slug>/<id>/l/latest.json  the topics, every page
//   /moaclab-cad/drawings.json    which topics carry a model, and its format
//
// Speed: the skeleton (header, buttons, tabs, grey tiles) is drawn at once;
// the last result is kept in localStorage and drawn straight away on the next
// visit; the category, the first topic page and the model list are fetched
// together, tiles appear with the first page, later pages and the model
// formats fill in after.
import { getJSON, loadModelTopics } from "./cad-library-source";
import { setOpenedFromList } from "./cad-library-actions";
import { rememberPreview } from "./cad-library-navigation";
import { dragHasFiles } from "./cad-formats";
import createPreviewDialog, { PREVIEW_FORMATS } from "./cad-preview-dialog";
import createResourceDetail from "./cad-resources-detail";
import { el, icon } from "./cad-resources-dom";
import {
  applyModels, filterResources, formatKind, listsToResources, popularResources, readState, resourceStats, writeState,
} from "./cad-resources-data";

const BODY_CLASS = "mlcv-resources-on";
const LIST_PAGES = 10;
const FRESH_MS = 60 * 1000;
const STORE_MS = 24 * 60 * 60 * 1000;
const STORE_KEY = "moaclab-cad-resources-v2";
const SCROLL_KEY = "moaclab-cad-resources-scroll-v1";
const SKELETON_TILES = 8;

function readStore(categoryId) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved?.categoryId !== categoryId || Date.now() - saved.at > STORE_MS) { return null; }
    return saved;
  } catch { return null; }
}

function writeStore(categoryId, data) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ categoryId, at: Date.now(), category: data.category, items: data.items }));
  } catch { /* storage full or disabled: the page still works, just without the head start */ }
}

export default function installResourcePage(api, { t, categoryId, filePicker, openFile }) {
  let root = null;
  let state = readState("");
  let data = null; // { category, items, complete }
  let loading = null; // { at, promise }
  let failed = false;
  let restoreScroll = true;
  const detail = createResourceDetail({ t });
  const dialog = createPreviewDialog({ t, filePicker, openFile });
  // files dragged onto the page open the preview pop-up, already in its
  // "release to open" state
  const onPageDrag = (event) => {
    if (!root?.isConnected || dialog.isOpen() || !dragHasFiles(event)) { return; }
    event.preventDefault();
    dialog.open({ dragging: true });
  };
  const wide = () => window.matchMedia?.("(min-width: 768px)").matches ?? true;

  // ---- data -----------------------------------------------------------------
  // Category, first topic page and model list in parallel; the first page is
  // drawn as soon as it lands, the other pages and the model formats follow.
  function load() {
    if (loading && Date.now() - loading.at < FRESH_MS) { return loading.promise; }
    const promise = (async () => {
      // The list URL needs the category slug: known from the last visit, the
      // first page is fetched together with the category; on a first visit
      // it waits for the category.
      const storedSlug = readStore(categoryId)?.category?.slug;
      const listUrl = (slug, page) => `/c/${slug}/${categoryId}/l/latest.json?page=${page}`;
      const showPromise = getJSON(`/c/${categoryId}/show.json`);
      const modelsPromise = loadModelTopics().catch(() => new Map());
      const firstPromise = storedSlug
        ? getJSON(listUrl(storedSlug, 0))
        : showPromise.then((show) => getJSON(listUrl(show.category?.slug || "c", 0)));
      const [show, first] = await Promise.all([showPromise, firstPromise]);

      const raw = show.category || {};
      const category = {
        name: raw.name || t("resources", "Resources"),
        description: raw.description_text || "",
        aboutUrl: raw.topic_url || "",
        slug: raw.slug || "",
      };
      const aboutTopicId = Number(String(raw.topic_url || "").split("/").pop()) || null;
      const pages = [first];
      let models = new Map();
      const build = (complete) => ({
        category,
        items: applyModels(listsToResources(pages, { aboutTopicId, categoryId, models }), models),
        complete,
      });

      show_(build(false));
      modelsPromise.then((found) => { models = found; show_(build(false)); });

      for (let page = 1; page < LIST_PAGES && pages[pages.length - 1].topic_list?.more_topics_url; page++) {
        pages.push(await getJSON(listUrl(category.slug || storedSlug || "c", page)));
        show_(build(false));
      }
      models = await modelsPromise;
      const done = build(true);
      show_(done);
      writeStore(categoryId, done);
      return done;
    })();
    loading = { at: Date.now(), promise };
    promise.catch(() => { loading = null; });
    return promise;
  }

  // New data for the page (fresh or partial); ignored once the page is gone.
  function show_(next) {
    data = next;
    failed = false;
    if (root?.isConnected) { render(); }
  }

  function start() {
    const stored = readStore(categoryId);
    if (stored && !data) { data = { category: stored.category, items: stored.items, complete: false }; }
    render();
    load().catch((error) => {
      console.error("Moaclab CAD resources page failed to load", error);
      if (!data?.items?.length) { failed = true; }
      if (root?.isConnected) { render(); }
    });
  }

  // ---- state ----------------------------------------------------------------
  function setTab(tab) {
    state = { ...state, tab };
    try { history.replaceState(history.state, "", `${location.pathname}${writeState(state)}${location.hash}`); } catch { /* ignore */ }
    render();
  }

  // ---- rendering --------------------------------------------------------------
  function render() {
    if (!root) { return; }
    renderHeader();
    renderTabs();
    renderGrid();
  }

  function renderHeader() {
    const head = root.querySelector(".mlcv-res__info");
    const name = data?.category?.name || t("resources", "Resources");
    if (!data) {
      head.replaceChildren(
        el("h1", { text: name }),
        el("div", { class: "mlcv-res__skeleton-line", style: "width: 420px" }),
        el("div", { class: "mlcv-res__skeleton-line", style: "width: 240px" }),
      );
      return;
    }
    const stats = resourceStats(data.items);
    const stat = (value, label) => el("li", {}, [el("b", { text: String(value) }), el("span", { text: label })]);
    renderFeatured();
    head.replaceChildren(
      el("span", { class: "mlcv-res__kicker", text: t("popularDrawings", "Popular drawings") }),
      el("h1", { text: name }),
      data.category.description ? el("p", { class: "mlcv-res__desc", text: data.category.description }) : null,
      el("ul", { class: "mlcv-res__stats" }, [
        stat(stats.resources, t("statResources", "resources")),
        stat(PREVIEW_FORMATS.length, t("statFormats", "formats")),
        stat(stats.contributors, t("statContributors", "contributors")),
      ]),
    );
  }

  // Three most liked drawings (ones with a picture first) as cards in the band.
  function renderFeatured() {
    const box = root.querySelector(".mlcv-res__featured");
    if (!box) { return; }
    const picks = popularResources(data.items, 3);
    box.hidden = !picks.length;
    box.replaceChildren(...picks.map((item) => {
      const kind = formatKind(item.format);
      return el("a", {
        class: "mlcv-res__feat",
        href: item.url,
        onclick: (event) => {
          if (wide() && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            detail.open(item, event.currentTarget);
            return;
          }
          rememberScroll();
        },
      }, [
        el("span", { class: `mlcv-res__feat-thumb${item.image ? "" : ` is-${kind}`}` }, [
          item.image
            ? el("img", { src: item.image, alt: "", loading: "lazy", decoding: "async" })
            : icon("cube3d", "mlcv-res__feat-icon"),
          item.format ? el("span", { class: `mlcv-res__fmt is-${kind}`, text: item.format }) : null,
        ]),
        el("span", { class: "mlcv-res__feat-title", text: item.title }),
        el("span", { class: "mlcv-res__feat-meta", text: [item.username, item.likes ? `♥ ${item.likes}` : ""].filter(Boolean).join(" · ") }),
      ]);
    }));
  }

  function formatStrip() {
    const chips = PREVIEW_FORMATS.map((name) => el("span", { class: `mlcv-res__fmt is-${formatKind(name)}`, text: name }));
    const legend = [["cad", t("formatKindCad", "3D CAD")], ["drawing", t("formatKindDrawing", "2D drawings")], ["mesh", t("formatKindMesh", "Meshes")], ["cnc", t("formatKindCnc", "Toolpaths")]]
      .map(([kind, label]) => el("span", { class: `is-${kind}` }, [el("i", { "aria-hidden": "true" }), el("span", { text: label })]));
    return el("div", { class: "mlcv-res__formats" }, [
      el("div", { class: "mlcv-res__formats-list", "aria-label": t("supportedFormats", "Supported formats") }, chips),
      el("div", { class: "mlcv-res__formats-legend" }, legend),
    ]);
  }

  function renderTabs() {
    root.querySelectorAll(".mlcv-res__tab").forEach((tab) => {
      const selected = tab.dataset.tab === state.tab;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", selected ? "true" : "false");
    });
  }

  // One resource as a card: the picture (or the file type) with its format
  // and a 3D mark, the title, then author, likes and replies. The picture and
  // title open the post (desktop: the post pop-up); "Online preview" on hover
  // opens the model in the viewer.
  function card(item) {
    const label = [item.title, item.format, item.username && `@${item.username}`].filter(Boolean).join(" · ");
    const openPost = (event) => {
      // desktop: Instagram's post pop-up; modified clicks and phones open the topic
      if (wide() && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        detail.open(item, event.currentTarget);
        return;
      }
      rememberScroll();
    };
    const thumb = el("a", { class: "mlcv-res__thumb", href: item.url, "aria-label": label, onclick: openPost },
      item.image
        ? [el("img", { src: item.image, alt: "", loading: "lazy", decoding: "async" })]
        : [el("span", { class: "mlcv-res__file", "aria-hidden": "true" }, [
          icon("file", "mlcv-res__file-icon"),
          el("span", { class: item.format ? "mlcv-res__file-format" : "mlcv-res__file-title", text: item.format || item.title }),
        ])]);
    const marks = el("span", { class: "mlcv-res__marks", "aria-hidden": "true" }, [
      item.pinned ? el("span", { class: "mlcv-res__mark" }, [icon("pin")]) : null,
      item.format ? el("span", { class: "mlcv-res__mark mlcv-res__mark--format", text: item.format }) : null,
    ]);
    const cube = item.previewUrl ? el("span", { class: "mlcv-res__mark mlcv-res__mark--3d", title: t("preview3d", "3D preview"), "aria-hidden": "true" }, [icon("cube3d")]) : null;
    const preview = item.previewUrl ? el("a", {
      class: "mlcv-res__preview",
      href: item.previewUrl,
      "aria-label": `${t("onlinePreview", "Online preview")}: ${item.title}`,
      onclick: () => {
        rememberScroll();
        setOpenedFromList(true);
        rememberPreview({ href: new URL(item.previewUrl, location.origin).href, topic_url: item.url, title: item.title, username: item.username });
      },
    }, [icon("cube3d"), el("span", { text: t("onlinePreview", "Online preview") })]) : null;
    const count = (name, value, text) => el("span", { class: "mlcv-res__count", title: text }, [icon(name), el("span", { text: String(value) })]);
    return el("article", { class: "mlcv-res__card", "data-topic-id": item.id }, [
      el("div", { class: "mlcv-res__media" }, [thumb, marks, cube, preview]),
      el("a", { class: "mlcv-res__title", href: item.url, tabindex: "-1", onclick: openPost, text: item.title }),
      el("div", { class: "mlcv-res__meta" }, [
        item.avatar
          ? el("img", { class: "mlcv-res__face", src: item.avatar, alt: "", loading: "lazy" })
          : el("span", { class: "mlcv-res__face", "aria-hidden": "true", text: (item.username || "?").charAt(0).toUpperCase() }),
        el("span", { class: "mlcv-res__author", text: item.username || "" }),
        count("heartLine", item.likes, t("likes", "Likes")),
        count("replyLine", item.replies, t("replies", "Replies")),
      ]),
    ]);
  }

  function renderGrid() {
    const grid = root.querySelector(".mlcv-res__grid");
    const status = root.querySelector(".mlcv-res__status");
    if (failed) {
      grid.replaceChildren();
      grid.setAttribute("aria-busy", "false");
      status.replaceChildren(
        el("span", { text: t("resourcesFailed", "Resources could not be loaded.") }),
        el("button", { type: "button", class: "mlcv-res__btn", text: t("retry", "Retry"), onclick: () => { loading = null; failed = false; start(); } }),
      );
      return;
    }
    if (!data) {
      grid.setAttribute("aria-busy", "true");
      grid.replaceChildren(...Array.from({ length: SKELETON_TILES }, () => el("span", { class: "mlcv-res__card mlcv-res__card--skeleton", "aria-hidden": "true" }, [
        el("span", { class: "mlcv-res__thumb" }),
        el("span", { class: "mlcv-res__skeleton-line", style: "width: 70%" }),
        el("span", { class: "mlcv-res__skeleton-line", style: "width: 45%" }),
      ])));
      status.replaceChildren();
      return;
    }
    const items = filterResources(data.items, state);
    grid.replaceChildren(...items.map(card));
    grid.setAttribute("aria-busy", data.complete ? "false" : "true");
    status.replaceChildren(items.length || !data.complete ? "" : el("span", { text: t("resourcesEmpty", "Nothing here yet.") }));
    if (restoreScroll && items.length) {
      restoreScroll = false;
      try {
        const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || "null");
        sessionStorage.removeItem(SCROLL_KEY);
        if (saved && saved.search === location.search) { requestAnimationFrame(() => window.scrollTo(0, Number(saved.scroll) || 0)); }
      } catch { /* ignore */ }
    }
  }

  function rememberScroll() {
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ search: location.search, scroll: window.scrollY })); } catch { /* ignore */ }
  }

  // ---- skeleton ---------------------------------------------------------------
  function build() {
    const tabs = [
      ["all", t("tabAll", "All")],
      ["share", t("tabShare", "Shared")],
      ["download", t("tabDownload", "Downloads")],
    ];
    return el("section", { class: "mlcv-res", "aria-label": t("resources", "Resources") }, [
      // A gradient band: introduction, numbers and the two buttons on the
      // left, the most liked drawings as three cards on the right; the
      // formats the viewer opens, coloured by kind, underneath.
      el("header", { class: "mlcv-res__head" }, [
        el("div", { class: "mlcv-res__intro" }, [
          el("div", { class: "mlcv-res__info" }),
          el("div", { class: "mlcv-res__actions" }, [
            el("button", { type: "button", class: "mlcv-res__btn mlcv-res__btn--primary", onclick: () => dialog.open() }, [
              icon("cube3d"), el("span", { text: t("onlinePreview", "Online preview") }),
            ]),
            el("a", { class: "mlcv-res__btn", href: `/new-topic?category_id=${categoryId}` }, [
              icon("share"), el("span", { text: t("shareInPost", "Share in a post") }),
            ]),
          ]),
        ]),
        el("div", { class: "mlcv-res__featured", "aria-label": t("popularDrawings", "Popular drawings") }),
      ]),
      formatStrip(),
      el("div", { class: "mlcv-res__tabs", role: "tablist", "aria-label": t("resourceTypes", "Resource types") },
        tabs.map(([id, label]) => el("button", {
          type: "button", role: "tab", class: "mlcv-res__tab", "data-tab": id,
          onclick: () => setTab(id),
          text: label,
        }))),
      el("div", { class: "mlcv-res__grid", "aria-live": "polite", "aria-busy": "true" }),
      el("div", { class: "mlcv-res__status", role: "status" }),
    ]);
  }

  // ---- placement ----------------------------------------------------------------
  // Right before the plugin's list when the plugin renders one (the list is
  // then hidden), otherwise inside #main-outlet straight away; if the list
  // shows up later the page moves in front of it without being rebuilt.
  function mount() {
    if (!categoryId || location.pathname !== "/viewer") { return; }
    const library = document.querySelector(".moaclab-cad-library");
    const outlet = document.querySelector("#main-outlet");
    if (!library && !outlet) { return; }
    if (root?.isConnected) {
      if (library && root.nextElementSibling !== library) { library.before(root); }
      return;
    }
    state = readState(location.search);
    restoreScroll = true;
    root = build();
    if (library) { library.before(root); } else { outlet.append(root); }
    document.body.classList.add(BODY_CLASS);
    document.addEventListener("dragenter", onPageDrag);
    start();
  }

  function unmount() {
    detail.close();
    dialog.close({ restoreFocus: false });
    document.removeEventListener("dragenter", onPageDrag);
    root?.remove();
    root = null;
    document.body.classList.remove(BODY_CLASS);
  }

  return { mount, unmount };
}
