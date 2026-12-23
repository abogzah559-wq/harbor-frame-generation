import { invoke } from "@tauri-apps/api/core";
import { isWindowsDesktop } from "@/lib/platform";

/** With names of their own, so that turning RTX on or off leaves the filters
 *  of Boost and of the user's mpv.conf where they are. */
const FILTERS = [
  ["@harborrtx", "d3d11vpp=format=x2bgr10:nvidia-true-hdr"],
  ["@harborrtxfmt", "format=x2bgr10"],
];

export async function applyRtxHdr(on: boolean): Promise<void> {
  if (!isWindowsDesktop()) return;
  for (const [name, filter] of FILTERS) {
    const cmd = on ? ["vf", "add", `${name}:${filter}`] : ["vf", "remove", name];
    await invoke("mpv_command", { cmd }).catch(() => {});
  }
}
