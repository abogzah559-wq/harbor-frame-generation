import { describe, expect, it } from "vitest";
import { redact } from "./redact";

describe("redact", () => {
  it.each([
    ["load https://user:pw@srv.example.com:8080/a/TOKEN123/file.mkv?key=abc now", "load https://srv.example.com/… now"],
    ['{"url":"http://127.0.0.1:11470/0123456789abcdef0123456789abcdef01234567/2"}', '{"url":"http://127.0.0.1/…"}'],
    ["https://addon.example/", "https://addon.example"],
    ["magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Some.Film", "magnet:…"],
    ["hash 0123456789ABCDEF0123456789abcdef01234567 end", "hash … end"],
    ["Authorization: Bearer abc.def.ghi", "Authorization: …"],
    ["api_key=12345 token: xyz", "api_key=… token: …"],
    ["key AIzaSyA1234567890abcdefghijk", "key …"],
    ["from me.name+x@mail.example.com", "from …@…"],
    ['{"authToken":"abc123","x":1}', '{"authToken":"…","x":1}'],
    // Boost's own files keep their name, every other path goes.
    [
      "Failed to load C:\\Users\\Some One\\AppData\\Local\\app.harbor\\boost\\rife\\librife.dll: error 126",
      "Failed to load %BOOST%\\rife\\librife.dll: error 126",
    ],
    ["at C:\\Users\\Some One\\AppData\\Local\\x.vpy", "at <path>"],
    ['{"p":"C:\\\\Users\\\\Some One\\\\It\'s [a] film","n":2}', '{"p":"<path>","n":2}'],
    ['{"id":"local:D:\\\\أفلام\\\\فيلم العائلة.mpg","n":2}', '{"id":"local:…","n":2}'],
    ["id local:Family trip 2019 end", "id local:…"],
    ["open \\\\nas\\Films\\My film.", "open <path>"],
    ['{"p":"\\\\\\\\nas\\\\Films\\\\x","n":2}', '{"p":"<path>","n":2}'],
    ["open file:///D:/My films/a.mp4", "open file:///<path>"],
    ['{"e":"line one\\nD:\\\\My films\\\\a"}', '{"e":"line one\\n<path>"}'],
    ["Opening Some.Show.S01E02.1080p.WEB.mkv", "….mkv"],
    ["mpv: [Group] فيلم العائلة - 01 (1080p) [AB12].mkv done", "mpv:….mkv done"],
    ['{"name":"My film (2019).mpg","n":2}', '{"name":"….mpg","n":2}'],
  ])("%s", (line, want) => expect(redact(line)).toBe(want));

  it("leaves what a diagnosis needs", () => {
    const line = '[boost] apply {"model":"4.25-lite","plan":"1080p@48","gpu":"NVIDIA GeForce RTX 4070 SUPER 32.0.15.6094","avsync":0.003}';
    expect(redact(line)).toBe(line);
    expect(redact('Python exception:\\nvapoursynth.Error: no, {"id":"\\\\.\\DISPLAY1"}')).toBe(
      'Python exception:\\nvapoursynth.Error: no, {"id":"\\\\.\\DISPLAY1"}',
    );
    expect(redact("Creating filter 'vapoursynth' failed: vkCreateDevice -3")).toBe("Creating filter 'vapoursynth' failed: vkCreateDevice -3");
  });

  it("stays fast on long lines", () => {
    const t = performance.now();
    redact("word.word-word_word ".repeat(400));
    redact("a".repeat(20_000));
    redact("a.b".repeat(3_000));
    redact("C:\\Users\\".repeat(500));
    redact("a.ts ".repeat(800));
    expect(performance.now() - t).toBeLessThan(200);
  });
});
