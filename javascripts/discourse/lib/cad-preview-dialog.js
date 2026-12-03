// The resources page's "Online preview" pop-up: one drop zone that takes a
// file dragged in or picked with the system dialog, then hands it to the
// viewer (openFile). Nothing is uploaded here: the viewer opens the file in
// the browser, and sharing it is a separate step there.
import { canPreview, dragHasFiles, nativeFilePicker, pickPreviewFile } from "./cad-formats";
import { el, icon } from "./cad-resources-dom";

// Format chips: the common ones by name, the rest folded into "+N" (its title
// lists them). 3DM is left out: it cannot open under the site's CSP.
const SHOWN = ["STEP", "IGES", "DXF", "DWG", "GLB", "STL", "OBJ", "FBX", "3MF", "PLY", "USDZ"];
const MORE = ["GLTF", "DAE", "3DS", "IFC", "VOX", "G-code"];
// The formats a person can open, each once (GLTF counts with GLB): the
// resources page header lists and counts these.
export const PREVIEW_FORMATS = [...SHOWN, ...MORE.filter((name) => name !== "GLTF")];

export default function createPreviewDialog({ t, filePicker, openFile }) {
  let root = null;
  let zone = null;
  let title = null;
  let hint = null;
  let returnFocus = null;
  let depth = 0; // dragenter / dragleave pairs, so child elements do not flicker the state

  const setDragging = (dragging) => {
    zone?.classList.toggle("is-dragging", dragging);
    if (title) { title.textContent = dragging ? t("dropToOpen", "Release to open") : t("dropHere", "Drag a drawing or model here"); }
  };

  const showError = (message) => {
    if (!hint) { return; }
    hint.textContent = message;
    hint.hidden = !message;
  };

  function take(file) {
    if (!file) { return; }
    if (!canPreview(file)) {
      setDragging(false);
      showError(t("unsupportedFile", "This file type cannot be previewed."));
      return;
    }
    close({ restoreFocus: false });
    openFile(file);
  }

  function onKey(event) {
    if (event.key === "Escape") { event.preventDefault(); close(); }
  }

  function build() {
    const picker = filePicker();
    // The picker opens the viewer itself; the pop-up only has to go away.
    // A file it cannot preview stays here with a message instead: the
    // desktop client's macOS file panel ignores the input's accept list, so
    // any file can be picked there.
    picker.addEventListener("change", (event) => {
      const file = picker.files?.[0];
      if (file && !canPreview(file)) {
        event.stopImmediatePropagation();
        picker.value = "";
        showError(t("unsupportedFile", "This file type cannot be previewed."));
        return;
      }
      close({ restoreFocus: false });
    }, { capture: true });
    title = el("strong", { class: "mlcv-pd__title" });
    hint = el("p", { class: "mlcv-pd__error", role: "alert", hidden: true });
    const chips = [...SHOWN.map((name) => el("span", { class: "mlcv-pd__chip", text: name })),
      el("span", { class: "mlcv-pd__chip", text: `+${MORE.length}`, title: MORE.join(" / ") })];
    zone = el("label", {
      class: "mlcv-pd__zone",
      // in the desktop client, its own panel (it filters by format)
      onclick: (event) => {
        if (!nativeFilePicker()) { return; }
        event.preventDefault();
        showError("");
        pickPreviewFile(t).then(take, () => showError(t("unsupportedFile", "This file type cannot be previewed.")));
      },
    }, [
      el("span", { class: "mlcv-pd__zone-icon", "aria-hidden": "true" }, [icon("upload")]),
      title,
      el("span", { class: "mlcv-pd__choose", text: t("chooseFromComputer", "Choose from computer") }),
      el("span", { class: "mlcv-pd__chips", "aria-label": t("supportedFormats", "Supported formats") }, chips),
      picker,
    ]);
    const dialog = el("section", {
      class: "mlcv-pd__dialog",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "mlcv-pd-heading",
      tabindex: "-1",
    }, [
      el("header", { class: "mlcv-pd__head" }, [
        el("h2", { id: "mlcv-pd-heading", text: t("onlinePreview", "Online preview") }),
        el("button", { type: "button", class: "mlcv-pd__close", "aria-label": t("close", "Close"), onclick: () => close() }, [icon("close")]),
      ]),
      el("div", { class: "mlcv-pd__body" }, [
        zone,
        hint,
        el("p", { class: "mlcv-pd__note" }, [icon("lock"), el("span", { text: t("previewLocalNote", "Files open in your browser and are not uploaded. To show everyone, open it and choose Share in a post.") })]),
      ]),
    ]);
    const overlay = el("div", {
      class: "mlcv-pd",
      onclick: (event) => { if (event.target === overlay) { close(); } },
      ondragenter: (event) => {
        if (!dragHasFiles(event)) { return; }
        event.preventDefault();
        depth += 1;
        showError("");
        setDragging(true);
      },
      ondragover: (event) => {
        if (!dragHasFiles(event)) { return; }
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      },
      ondragleave: () => {
        depth = Math.max(0, depth - 1);
        if (!depth) { setDragging(false); }
      },
      ondrop: (event) => {
        if (!dragHasFiles(event)) { return; }
        event.preventDefault();
        depth = 0;
        take(event.dataTransfer.files?.[0]);
      },
    }, [dialog]);
    return overlay;
  }

  function open({ dragging = false } = {}) {
    if (!root) {
      returnFocus = document.activeElement;
      root = build();
      document.body.append(root);
      document.documentElement.classList.add("mlcv-pd-open");
      document.addEventListener("keydown", onKey);
      root.querySelector(".mlcv-pd__dialog")?.focus({ preventScroll: true });
    }
    depth = dragging ? 1 : 0;
    showError("");
    setDragging(dragging);
  }

  function close({ restoreFocus = true } = {}) {
    if (!root) { return; }
    root.remove();
    root = null;
    zone = title = hint = null;
    depth = 0;
    document.documentElement.classList.remove("mlcv-pd-open");
    document.removeEventListener("keydown", onKey);
    if (restoreFocus && returnFocus?.isConnected) { returnFocus.focus({ preventScroll: true }); }
    returnFocus = null;
  }

  return { open, close, isOpen: () => Boolean(root) };
}
