/** Asks again when a host is busy or cannot be reached: a build is not given up for that. */
export async function patientFetch(url, times = 5) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { redirect: "follow" }).catch((e) => ({ ok: false, status: 0, statusText: e.message }));
    const passing = res.status === 0 || res.status === 429 || res.status >= 500;
    if (res.ok || !passing || i === times) return res;
    console.log(`  ${res.status} ${res.statusText}: again in ${i * 4} s`);
    await new Promise((go) => setTimeout(go, i * 4000));
  }
}
