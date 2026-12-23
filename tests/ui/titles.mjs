// More of the small internet in fake-network.mjs: ratings from every service and
// a handful of streams, always the same, for tests that look at badges and rows.
//
//   const net = fakeNetwork();
//   net.extra = titles;
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
const hash = (n) => String(n).repeat(40).slice(0, 40);

export const film = { id: "tmdb:movie:1001", type: "movie", name: "فيلم رقم 1", poster: "https://image.tmdb.org/t/p/w342/p1001.png", background: "https://image.tmdb.org/t/p/original/b1001.png", description: "قصة الفيلم رقم 1." };
export const show = { ...film, id: "tmdb:tv:2001", type: "series", name: "مسلسل رقم 1", poster: "https://image.tmdb.org/t/p/w342/p2001.png" };

const MDBLIST = {
  score: 77,
  ratings: [
    { source: "imdb", value: 7.9 }, { source: "metacritic", value: 71 }, { source: "tomatoes", value: 91 }, { source: "tomatoesaudience", value: 83 },
    { source: "letterboxd", value: 3.9 }, { source: "trakt", value: 82 }, { source: "simkl", value: 8 },
  ],
};
export const STREAMS = [
  { name: "Torrentio\n4k", title: "Movie.1.2024.2160p.WEB-DL.DV.HDR.TrueHD.Atmos.7.1.x265-GRP\n👤 120 💾 18.2 GB ⚙️ TorrentGalaxy", infoHash: hash(1), fileIdx: 0 },
  { name: "Torrentio\n1080p", title: "Movie.1.2024.1080p.BluRay.x264.DTS-GRP\n👤 320 💾 9.1 GB ⚙️ RARBG", infoHash: hash(2), fileIdx: 0 },
  { name: "Torrentio\n1080p", title: "Movie.1.2024.1080p.WEBRip.x265.Arabic-GRP\n👤 48 💾 2.3 GB ⚙️ RARBG\n🇸🇦", infoHash: hash(3), fileIdx: 0 },
  { name: "Torrentio\n720p", title: "Movie.1.2024.720p.WEB.x264-GRP\n👤 75 💾 1.1 GB ⚙️ YTS", infoHash: hash(4), fileIdx: 0 },
  { name: "Torrentio\nCAM", title: "Movie.1.2024.HDCAM.x264-GRP\n👤 900 💾 1.4 GB ⚙️ TorrentGalaxy", infoHash: hash(5), fileIdx: 0 },
];

export function titles(url, req) {
  if (url.includes("www.omdbapi.com")) {
    if (url.includes("Season=")) return json({ Response: "True", Episodes: Array.from({ length: 10 }, (_, i) => ({ Episode: String(i + 1), imdbRating: "8.8", imdbID: `tt99000${i}` })) });
    return json({ Response: "True", imdbRating: "7.9", imdbVotes: "120,000", Metascore: "71", Ratings: [{ Source: "Rotten Tomatoes", Value: "91%" }, { Source: "Metacritic", Value: "71/100" }] });
  }
  if (/api\.mdblist\.com\/imdb\/\w+\/\?/.test(url)) {
    return json(JSON.parse(req.body ?? "{}").ids.map((imdb_id) => ({ imdb_id, ...MDBLIST })));
  }
  if (url.includes("mdblist.com")) return json(MDBLIST);
  if (/torrentio\.strem\.fun\/.*stream\//.test(url)) return json({ streams: STREAMS });
  return null;
}
