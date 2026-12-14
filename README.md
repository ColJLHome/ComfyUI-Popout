# ComfyUI-Popout

A small pop-out window for [ComfyUI](https://github.com/comfyanonymous/ComfyUI) that always shows your most recent generated image, with live sampling previews as it generates. Keep it in a corner of your screen, or on a second monitor, while you work in other apps.

- **One click to open.** Use the **Pop out** button in the top bar, **Alt+P**, or **View → Pop out latest image**.
- **Always on top where the browser allows.** Chrome, Edge, Opera and Brave open it as an always-on-top window. Firefox and Safari can keep it on top with the built-in pin button.
- **Live previews.** You see the image form during sampling, then the final result.
- **Batches.** Step through every image in a batch with the arrow keys or by swiping.
- **Works from any device.** Open `http://<your-comfyui-address>/popout` on a phone, tablet or second PC to follow generations there.
- **Optional node.** The **Pop Out Image** node lets you choose exactly which image appears.
- **No extra Python packages, no workflow changes.**

## Where to find it

After installing, the **Pop out** button appears in ComfyUI's top action bar, to the left of the **Run** button:

![The Pop out button in ComfyUI's top action bar, to the left of the Run button](docs/button-location.png)

In a narrow window, only the icon (a rectangle with a smaller rectangle in its corner) is shown. You can also press **Alt+P** or use **View → Pop out latest image**.

## Installation

### With ComfyUI-Manager

1. Open **Manager → Install via Git URL**.
2. Paste `https://github.com/ColJLHome/ComfyUI-Popout`.
3. Restart ComfyUI.
4. Hard-refresh the browser tab (Ctrl+Shift+R, or Cmd+Shift+R on macOS).

### Manually

```sh
cd ComfyUI/custom_nodes
git clone https://github.com/ColJLHome/ComfyUI-Popout
```

Then restart ComfyUI and hard-refresh the browser tab.

To update later, run `git pull` in that folder, or use **Update** in ComfyUI-Manager.

### Requirements

- A recent ComfyUI with the new frontend (1.x). The top-bar button, menu entry and shortcut need it.
- The standalone `/popout` viewer works with any ComfyUI version.

## Using it

Click **Pop out**. A small window opens showing the latest image and updates on its own whenever a new image is generated. Move the mouse over it (or tap it on a touch screen) to show the controls.

| Key | Action |
|---|---|
| ← / → (or swipe) | Step through a batch |
| L | Turn live sampling previews on or off |
| P | Keep on top (picture-in-picture) |
| O | Open the full-size image in a new tab |
| F, or double-click | Fullscreen |

The viewer remembers its size and your live-preview setting.

### The Pop Out Image node (optional)

You don't need a node: by default, the pop-out shows the latest image from *any* node that outputs images, such as Save Image or Preview Image.

Add **Pop Out Image** (in the *image* category) when you want to choose exactly which image appears, for example the final upscale rather than an intermediate preview.

- **While a workflow contains a Pop Out Image node, the pop-out shows only that node's images.**
- The node previews on the canvas like Preview Image. Its images go to ComfyUI's temp folder, not your output folder.
- It passes its images straight through, so you can place it inline before a Save Image or an upscaler.
- Its **Open pop-out** button opens the viewer.

### Keeping it on top in each browser

| Browser | What Pop out opens | How to keep it on top |
|---|---|---|
| Chrome, Edge, Opera, Brave (desktop, version 116 and later) | An always-on-top window | Already on top |
| Firefox (Windows, macOS, Linux) | A small pop-up window | Click the pin button, then Firefox's own Picture-in-Picture button on the image (or right-click it → *Watch in Picture-in-Picture*) |
| Safari (macOS) | A small pop-up window | Click the pin button |
| Mobile browsers | A new tab | The pin button, where the browser supports picture-in-picture |

The pin button streams the image into the browser's picture-in-picture player. That player floats above all other windows, and new images and live previews keep updating in it. Firefox doesn't let web pages start picture-in-picture themselves, so it needs the one extra click.

If you'd rather always get a normal window, choose **Settings → ComfyPopOut → Pop-out window type → Normal browser window**. You can then pin it with an OS tool:

- Windows: PowerToys *Always on Top*, Win+Ctrl+T
- macOS: an app such as Floaty or Helium
- Linux: most window managers have *Always on top* in the window menu

### Viewing from another device

Open `http://<your-comfyui-address>:8188/popout` in any browser. ComfyUI must be started with `--listen` for other devices to reach it.

This viewer works without a ComfyUI tab open. It picks up every finished generation, including ones queued from other tabs or through the API.

One limitation: **live sampling previews** only appear in a viewer opened from a ComfyUI tab in the same browser. ComfyUI only sends previews to the tab that queued the prompt, and the extension relays them from there.

## Troubleshooting

- **No Pop out button:** restart ComfyUI after installing, then hard-refresh the tab (Ctrl+Shift+R). Check that the button isn't just showing as an icon in a narrow window.
- **Nothing happens when you click:** your browser may have blocked the pop-up. Allow pop-ups for your ComfyUI address, or open `/popout` directly.
- **The viewer says "Reconnecting…":** it can't reach the ComfyUI server. It reconnects by itself when the server is back.

## How it works

| File | Role |
|---|---|
| `web/popout.js` | The ComfyUI frontend extension. It adds the button, menu entry, Alt+P shortcut and the node's button. It relays `executed` and live-preview (`b_preview`) events from the ComfyUI tab to the viewer over a `BroadcastChannel`. It opens the viewer with the Document Picture-in-Picture API where available, or as a pop-up window otherwise. |
| `web/viewer.html` | The viewer page, one self-contained file. Besides the relay, it connects to ComfyUI's `/ws` websocket and reads `/history?max_items=1` whenever the queue changes. That's how it catches results from other clients and keeps working without a ComfyUI tab. |
| `__init__.py` | Registers the frontend files, the **Pop Out Image** node and the `/popout` shortcut route. |

The viewer's script is inline in `viewer.html` on purpose: ComfyUI loads every `.js` file under `web/` into the main page as an extension.

## License

[MIT](LICENSE)
