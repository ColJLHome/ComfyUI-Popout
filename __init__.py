"""ComfyPopOut: a small pop-out window that always shows the most recent generated image.

Ships a frontend extension (``web/``), one optional node (Pop Out Image) and one
convenience route, ``/popout``, which opens the standalone viewer in any browser
(even on another device on your network).
"""

import os

from aiohttp import web
from nodes import PreviewImage
from server import PromptServer

WEB_DIRECTORY = "./web"


class PopOutImage(PreviewImage):
    """Sends its images to the pop-out viewer.

    When a workflow contains this node, the viewer shows only this node's images and
    ignores every other image output in that workflow. The viewer recognises it by its
    class name, so keep NODE_CLASS_MAPPINGS key, web/popout.js and web/viewer.html in step.
    """

    CATEGORY = "image"
    DESCRIPTION = (
        "Shows these images in the pop-out viewer. While a workflow contains this node, "
        "the pop-out ignores every other image output. Images are passed through unchanged."
    )
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("images",)
    FUNCTION = "pop_out"
    OUTPUT_NODE = True

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {"images": ("IMAGE", {"tooltip": "Images to show in the pop-out viewer."})},
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    def pop_out(self, images, prompt=None, extra_pnginfo=None):
        # PreviewImage writes fast, temporary PNGs to ComfyUI's temp folder.
        result = self.save_images(images, prompt=prompt, extra_pnginfo=extra_pnginfo)
        return {"ui": result["ui"], "result": (images,)}


NODE_CLASS_MAPPINGS = {"PopOutImage": PopOutImage}
NODE_DISPLAY_NAME_MAPPINGS = {"PopOutImage": "Pop Out Image"}

# ComfyUI serves WEB_DIRECTORY at /extensions/<folder name>/, so follow the
# folder's actual name in case it was cloned or linked under a different one.
_EXTENSION_NAME = os.path.basename(os.path.dirname(os.path.abspath(__file__)))


@PromptServer.instance.routes.get("/popout")
async def _popout(request):
    # A relative redirect keeps working behind reverse proxies and sub-paths.
    # ComfyUI also mirrors this route at /api/popout, which needs one more "../".
    up = "../" if request.path.rstrip("/").endswith("/api/popout") else ""
    raise web.HTTPFound(f"{up}extensions/{_EXTENSION_NAME}/viewer.html")


__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
