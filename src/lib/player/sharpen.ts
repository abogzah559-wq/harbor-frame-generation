import { invoke } from "@tauri-apps/api/core";
import { isWindowsDesktop } from "@/lib/platform";

/** mpv's own unsharp mask. Its `sharpen` option exists only in the older
 *  picture output; on Windows Harbor draws with gpu-next, which needs a shader. */
export const sharpenShader = (strength: number) => `//!HOOK MAIN
//!BIND HOOKED
//!DESC sharpen (Harbor)
vec4 hook() {
  vec4 c = HOOKED_tex(HOOKED_pos);
  vec4 corners = HOOKED_texOff(vec2(1.2, 1.2)) + HOOKED_texOff(vec2(1.2, -1.2))
               + HOOKED_texOff(vec2(-1.2, 1.2)) + HOOKED_texOff(vec2(-1.2, -1.2));
  vec4 sides = HOOKED_texOff(vec2(1.5, 0.0)) + HOOKED_texOff(vec2(-1.5, 0.0))
             + HOOKED_texOff(vec2(0.0, 1.5)) + HOOKED_texOff(vec2(0.0, -1.5));
  vec4 detail = c * 0.859375 - sides * 0.1171875 - corners * 0.09765625;
  return c + detail * ${strength.toFixed(2)};
}
`;

async function shaderFile(strength: number): Promise<string> {
  const [{ appLocalDataDir, join }, { mkdir, writeTextFile }] = await Promise.all([
    import("@tauri-apps/api/path"),
    import("@tauri-apps/plugin-fs"),
  ]);
  const dir = await join(await appLocalDataDir(), "shaders");
  await mkdir(dir, { recursive: true });
  const file = await join(dir, `sharpen-${strength.toFixed(2)}.glsl`);
  await writeTextFile(file, sharpenShader(strength));
  return file;
}

let applied: string | null = null;
let wanted = 0;
let turn: Promise<void> = Promise.resolve();

const change = (op: "append" | "remove", file: string) =>
  invoke("mpv_command", { cmd: ["change-list", "glsl-shaders", op, file] });

/** The Sharpen dial, 0 to 2. Each change waits for the one before it. */
export function applySharpen(strength: number): Promise<void> {
  if (!isWindowsDesktop()) return turn;
  wanted = strength;
  turn = turn
    .then(async () => {
      if (strength !== wanted) return; // the dial has moved on
      const file = strength > 0 ? await shaderFile(strength) : null;
      if (applied) await change("remove", applied).catch(() => {});
      applied = null;
      if (file) await change("append", file);
      applied = file;
    })
    .catch((e) => console.warn("[sharpen]", e));
  return turn;
}

/** Anime4K replaces the whole list of shaders: ours goes back on the end. */
export const withSharpen = (shaders: string[]) => (applied ? [...shaders, applied] : shaders);
