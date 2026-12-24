/** Why frame generation failed, in words a viewer can act on (keys for t()). */
const REASONS: Array<[RegExp, string]> = [
  [/os error 112|not enough space|no space left/i, "There isn't enough free space on the disk for Boost's files."],
  [/: HTTP \d{3}\b|error sending request|error decoding|response body|empty download/i, "Boost's files could not be downloaded. Check your internet connection, then turn Boost on again."],
  [/out of (device |host )?memory|OUT_OF_(DEVICE|HOST)_MEMORY|allocat|MemoryError/i, "Your graphics card ran out of memory. Close other programs that use it, or limit new frames to 720p."],
  [/no answer from the graphics driver|device lost|DEVICE_LOST|\bTDR\b/i, "The graphics driver stopped answering. Updating it usually helps."],
  [/vulkan|vkCreate|vkAlloc|vkQueue|invalid gpu|gpu device|gpu_id/i, "The graphics driver doesn't support Vulkan properly. Update it, or choose another card in the advanced settings."],
  [/LoadPlugin|librife|No such file|failed to load|could not be loaded|missing|not installed|No entry point/i, "Some Boost files are missing or blocked by an antivirus. Turn Boost off and on to download them again."],
  [/VSScript|vapoursynth.*(init|api)|python/i, "The VapourSynth runtime did not start. Restarting Harbor usually fixes it."],
  [/only have frames starting from|requested frame/i, "This video skipped frames Boost still needed."],
  [/format|subsampling|colorfamily|matrix|dimensions/i, "This video's picture format isn't supported by frame generation."],
];

/** Lines that say that a script failed and where, but not why. */
const AROUND = /^(Script evaluation failed:?|Traceback\b.*|Python exception:?|File ".*|Creating filter 'vapoursynth' failed.*)?$/i;

/** One failure is several log lines, with its cause near the end. */
export function causeOf(lines: string[]): string {
  const all = lines.map((l) => l.trim());
  const why = all.filter((l) => !AROUND.test(l));
  return (why.length > 0 ? why.slice(-4) : all.filter(Boolean)).join(" | ");
}

export function explainFailure(detail: string): string {
  return REASONS.find(([p]) => p.test(detail))?.[1] ?? "Something unexpected happened. The details are in the Boost log.";
}
