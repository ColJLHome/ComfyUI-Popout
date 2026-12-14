// ComfyPopOut: frontend extension.
// Adds a "Pop out" button, command (Alt+P) and View-menu entry that open a small
// viewer showing the most recent generated image, and relays this tab's results
// and live sampling previews to it.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const CHANNEL = "comfy-popout";
const COMMAND_ID = "ComfyPopOut.Open";
const NODE_TYPE = "PopOutImage"; // must match NODE_CLASS_MAPPINGS in __init__.py
const MODE_SETTING = "ComfyPopOut.Mode";
const VIEWER_URL = new URL("./viewer.html", import.meta.url).href;

const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;

let lastResult = null; // most recent {type:"images", ...} message from this tab
let lastViewerHello = 0; // when a viewer last said it was open
let popupWin = null;
let pipWin = null;

// ---------------------------------------------------------------- relay

// If a prompt contains Pop Out Image nodes, only their images go to the viewer.
// The prompt's graph is looked up once per prompt id (from the queue, or from
// history if it already finished) and cached.
const popOutNodeCache = new Map(); // prompt_id -> Promise<Set<node id> | null>

async function lookUpPopOutNodes(promptId) {
  const collect = (graph) =>
    graph
      ? new Set(Object.keys(graph).filter((id) => graph[id]?.class_type === NODE_TYPE))
      : null;
  try {
    const queue = await (await api.fetchApi("/queue")).json();
    for (const item of [...(queue.queue_running ?? []), ...(queue.queue_pending ?? [])]) {
      if (item?.[1] === promptId) return collect(item[2]);
    }
    const history = await (await api.fetchApi(`/history/${encodeURIComponent(promptId)}`)).json();
    return collect(history?.[promptId]?.prompt?.[2]);
  } catch {
    return null; // unknown: relay everything rather than nothing
  }
}

function popOutNodesFor(promptId) {
  if (!promptId) return Promise.resolve(null);
  if (!popOutNodeCache.has(promptId)) {
    popOutNodeCache.set(promptId, lookUpPopOutNodes(promptId));
    if (popOutNodeCache.size > 32) popOutNodeCache.delete(popOutNodeCache.keys().next().value);
  }
  return popOutNodeCache.get(promptId);
}

api.addEventListener("executed", async ({ detail }) => {
  const images = (detail?.output?.images ?? []).filter((im) => im && im.filename);
  if (!images.length) return;
  const ts = Date.now();
  const promptId = detail.prompt_id ?? null;
  const popOutNodes = await popOutNodesFor(promptId);
  if (popOutNodes?.size) {
    const ids = [detail.node, detail.display_node].filter((v) => v != null).map(String);
    if (!ids.some((id) => popOutNodes.has(id))) return;
  }
  lastResult = { type: "images", images, prompt_id: promptId, ts };
  channel?.postMessage(lastResult);
});

// Live sampling previews: only forwarded while a viewer is actually open.
api.addEventListener("b_preview", ({ detail }) => {
  if (!channel || Date.now() - lastViewerHello > 15000) return;
  if (detail instanceof Blob) channel.postMessage({ type: "preview", blob: detail });
});

if (channel) {
  channel.onmessage = ({ data }) => {
    if (data?.type !== "hello") return;
    lastViewerHello = Date.now();
    if (data.first && lastResult) channel.postMessage(lastResult);
  };
}

// ---------------------------------------------------------------- helpers

function getSetting(id, fallback) {
  try {
    const v = app.extensionManager?.setting?.get(id) ?? app.ui?.settings?.getSettingValue?.(id);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function toast(severity, summary, detail) {
  const t = app.extensionManager?.toast;
  if (t?.add) t.add({ severity, summary, detail, life: 6000 });
  else console[severity === "error" ? "error" : "warn"](`[ComfyPopOut] ${summary}: ${detail}`);
}

function savedSize() {
  try {
    const s = JSON.parse(localStorage.getItem("comfy-popout:size"));
    if (s && s.w >= 120 && s.h >= 120) return { w: Math.round(s.w), h: Math.round(s.h) };
  } catch {}
  return { w: 420, h: 420 };
}

function viewerUrl(host) {
  const u = new URL(VIEWER_URL);
  u.searchParams.set("host", host);
  return u.href;
}

// ---------------------------------------------------------------- opening

async function openDocumentPip() {
  const { w, h } = savedSize();
  pipWin = await window.documentPictureInPicture.requestWindow({ width: w, height: h });
  const doc = pipWin.document;
  doc.title = "Latest image";
  const style = doc.createElement("style");
  style.textContent =
    "html,body{margin:0;height:100%;background:#111;overflow:hidden}" +
    "iframe{border:0;width:100%;height:100%;display:block}";
  doc.head.append(style);
  const frame = doc.createElement("iframe");
  frame.src = viewerUrl("pip");
  frame.allow = "fullscreen";
  doc.body.append(frame);
  pipWin.addEventListener("pagehide", () => {
    pipWin = null;
  });
}

function openWindow() {
  const { w, h } = savedSize();
  const sx = screen.availLeft ?? 0;
  const sy = screen.availTop ?? 0;
  const left = Math.max(sx, sx + screen.availWidth - w - 32);
  const top = Math.max(sy, sy + 64);
  popupWin = window.open(
    viewerUrl("window"),
    "comfy-popout",
    `popup=yes,width=${w},height=${h},left=${left},top=${top}`
  );
  if (!popupWin) {
    const direct = VIEWER_URL.split("/extensions/")[0] + "/popout";
    toast(
      "warn",
      "Pop-out blocked",
      `Your browser blocked the pop-up. Allow pop-ups for this site, or open ${direct} directly.`
    );
    return;
  }
  popupWin.focus?.();
}

async function openPopOut() {
  if (pipWin && !pipWin.closed) {
    pipWin.focus?.();
    return;
  }
  if (popupWin && !popupWin.closed) {
    popupWin.focus();
    return;
  }
  const mode = getSetting(MODE_SETTING, "auto");
  if (mode !== "window" && "documentPictureInPicture" in window) {
    try {
      await openDocumentPip();
      return;
    } catch (err) {
      console.warn("[ComfyPopOut] Always-on-top window unavailable, using a normal window.", err);
    }
  }
  openWindow();
}

// Old (pre-1.x) frontends have no action bar or command system: add a menu button.
function addLegacyButton() {
  const menu = app.ui?.menuContainer;
  if (!menu || menu.querySelector("#comfy-popout-btn")) return;
  const btn = document.createElement("button");
  btn.id = "comfy-popout-btn";
  btn.textContent = "Pop out latest image";
  btn.onclick = openPopOut;
  menu.append(btn);
}

app.registerExtension({
  name: "ComfyPopOut",
  settings: [
    {
      id: MODE_SETTING,
      category: ["ComfyPopOut", "Pop out", "Window type"],
      name: "Pop-out window type",
      tooltip:
        "Auto uses an always-on-top window where the browser supports it (Chrome, Edge, Opera) and a normal pop-up window elsewhere. In the normal window, the pin button keeps the image on top via video picture-in-picture.",
      type: "combo",
      options: [
        { text: "Auto (always on top where supported)", value: "auto" },
        { text: "Normal browser window", value: "window" },
      ],
      defaultValue: "auto",
    },
  ],
  commands: [
    {
      id: COMMAND_ID,
      label: "Pop out latest image",
      icon: "pi pi-external-link",
      function: openPopOut,
    },
  ],
  keybindings: [{ combo: { key: "p", alt: true }, commandId: COMMAND_ID }],
  menuCommands: [{ path: ["View"], commands: [COMMAND_ID] }],
  actionBarButtons: [
    {
      icon: "icon-[lucide--picture-in-picture-2]",
      label: "Pop out",
      tooltip: "Pop out latest image (Alt+P)",
      onClick: openPopOut,
    },
  ],
  setup() {
    if (!app.extensionManager) addLegacyButton();
  },
  // Give the Pop Out Image node an "Open pop-out" button.
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE_TYPE) return;
    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const result = onNodeCreated?.apply(this, arguments);
      const button = this.addWidget("button", "Open pop-out", null, () => openPopOut(), {
        serialize: false,
      });
      if (button) button.serialize = false;
      return result;
    };
  },
});
