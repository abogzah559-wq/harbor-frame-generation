/** The Rust side of the player for tests: as much of mpv as the interface uses. */
export type FakeTrack = {
  id: number;
  type: "audio" | "sub";
  lang?: string;
  title?: string;
  codec?: string;
  default?: boolean;
  selected?: boolean;
  external?: boolean;
  "external-filename"?: string;
};
type Args = Record<string, unknown>;

export function fakeMpv() {
  const heard = new Map<string, Set<(e: { payload: unknown }) => void>>();
  const mpv = {
    /** The tracks inside the file at each address. */
    files: {} as Record<string, FakeTrack[]>,
    tracks: [] as FakeTrack[],
    calls: [] as { cmd: string; args: Args }[],
    answers: {} as Record<string, (args: Args) => unknown>,
    /** Written files by name. */
    written: new Map<string, string>(),
    called: (cmd: string) => mpv.calls.filter((c) => c.cmd === cmd).map((c) => c.args),
    set: (name: string) => mpv.called("mpv_set_property").filter((a) => a.name === name).map((a) => a.value),
    subs: () => mpv.tracks.filter((t) => t.type === "sub"),
    selected: () => mpv.subs().find((t) => t.selected) ?? null,
    emit: (event: string, payload: unknown) => heard.get(event)?.forEach((cb) => cb({ payload })),
    property: (name: string, data: unknown) => mpv.emit("mpv://event", { event: "property-change", name, data }),
    select(id: unknown) {
      mpv.tracks = mpv.tracks.map((t) => (t.type === "sub" ? { ...t, selected: t.id === Number(id) } : t));
      mpv.property("track-list", mpv.tracks);
    },
    async listen(event: string, cb: (e: { payload: unknown }) => void) {
      heard.set(event, (heard.get(event) ?? new Set()).add(cb));
      return () => void heard.get(event)?.delete(cb);
    },
    async invoke(cmd: string, args: Args = {}): Promise<unknown> {
      mpv.calls.push({ cmd, args });
      return cmd in mpv.answers ? mpv.answers[cmd](args) : (own[cmd]?.(args) ?? null);
    },
  };
  const open = (url: string) => {
    const first = (mpv.files[url] ?? []).find((t) => t.type === "sub" && t.default);
    mpv.tracks = (mpv.files[url] ?? []).map((t) => ({ ...t, selected: t.type === "audio" || t === first }));
    mpv.property("track-list", mpv.tracks);
    mpv.property("duration", 5400);
    mpv.property("pause", false);
  };
  const own: Record<string, (args: Args) => unknown> = {
    mpv_start: (a) => open((a.args as { url: string }).url),
    mpv_command(a) {
      const [name, value] = a.cmd as [string, unknown];
      if (name === "loadfile") open(String(value));
      if (name === "stop" || name === "sub-remove") {
        mpv.tracks = name === "stop" ? [] : mpv.tracks.filter((t) => t.type !== "sub" || t.id !== Number(value));
        mpv.property("track-list", mpv.tracks);
      }
    },
    mpv_set_property(a) {
      if (a.name === "sid") mpv.select(a.value);
    },
    mpv_sub_add(a) {
      const id = Math.max(0, ...mpv.subs().map((t) => t.id)) + 1;
      mpv.tracks = [...mpv.tracks, { id, type: "sub", lang: (a.lang as string) ?? undefined, title: (a.title as string) ?? undefined, external: true, "external-filename": String(a.url) }];
      if (a.select === false) mpv.property("track-list", mpv.tracks);
      else mpv.select(id);
    },
    sub_download: (a) => `C:\\temp\\harbor-subs\\${String(a.url).split("/").pop()}`,
    subtitle_cache_read: (a) => mpv.written.get(String(a.name)) ?? null,
    subtitle_cache_write(a) {
      mpv.written.set(String(a.name), String(a.contents));
      return `C:\\cache\\ai-subs\\${a.name}`;
    },
  };
  return mpv;
}
