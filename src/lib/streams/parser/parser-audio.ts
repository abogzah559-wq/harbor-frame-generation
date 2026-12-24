import type { DefaultParserResult } from "parse-torrent-title";
import type { AudioCodec, AudioInfo } from "../types";

const AUDIO_CODEC_RX: Array<[RegExp, AudioCodec]> = [
  [/\bAtmos\b/i, "Atmos"],
  [/\bTrueHD\b/i, "TrueHD"],
  [/\bDTS-HD\.?MA\b|\bDTS\.?HD\.?MA\b/i, "DTS-HD MA"],
  [/\bDTS\b/i, "DTS"],
  [/\bDDPA?(?:\d\.\d)?\b|\bDD\+|\bE-?AC-?3\b/i, "DD+"],
  [/\bAC-?3\b|\bDD(?:\d\.\d)?\b/i, "AC3"],
  [/\bAAC(?:\d\.\d)?\b/i, "AAC"],
  [/\bFLAC(?:\d\.\d)?\b/i, "FLAC"],
  [/\bOpus\b/i, "Opus"],
];

// Also right after the name of the sound: DDP5.1, AAC2.0. Not in a date or a version (2024.5.1),
// unless the digit belongs to a name (AC3.5.1, x265.5.1), and not the size of a file (5.1 GB).
const CHANNELS_RX = /(?<!\d)(?<!(?<!AC-?|[xXhH]\.?26|AV|HDR1)\d\.)(7\.1|5\.1|6\.1|2\.1|2\.0)(?!\d|\.\d|\s*[KMGT]i?B)/;
const BIT_DEPTH_RX = /\b(8|10|12)\s*bit\b/i;

export function parseAudio(text: string, ptt: DefaultParserResult): AudioInfo {
  let codec: AudioCodec = "Other";
  for (const [rx, label] of AUDIO_CODEC_RX) {
    if (rx.test(text)) {
      codec = label;
      break;
    }
  }
  const channelsMatch = text.match(CHANNELS_RX);
  const channels = channelsMatch ? mapChannels(channelsMatch[1]) : ptt.channels ?? 2;
  const bitDepthMatch = text.match(BIT_DEPTH_RX);
  const bitDepth = bitDepthMatch ? Number(bitDepthMatch[1]) : ptt.bitdepth;
  return { codec, channels, bitDepth };
}

function mapChannels(label: string): number {
  if (label === "7.1") return 8;
  if (label === "6.1") return 7;
  if (label === "5.1") return 6;
  if (label === "2.1") return 3;
  return 2;
}
