import type { Settings } from "./settings";

const KEYS = {
  anilist: "useAnilistAvatar",
  trakt: "useTraktAvatar",
  simkl: "useSimklAvatar",
  mal: "useMalAvatar",
} as const;

export type AvatarAccount = keyof typeof KEYS;

type AvatarSettings = Pick<Settings, (typeof KEYS)[AvatarAccount]>;

/** The picture comes from one account at most: turning one on turns the others
 *  off, and a picture of your own turns off all of them. */
export function avatarFrom(account: AvatarAccount | null): AvatarSettings {
  return {
    useAnilistAvatar: account === "anilist",
    useTraktAvatar: account === "trakt",
    useSimklAvatar: account === "simkl",
    useMalAvatar: account === "mal",
  };
}

/** For settings saved before that rule: the first one that is on stays. */
export function oneAvatar(s: AvatarSettings): AvatarSettings {
  const first = (Object.keys(KEYS) as AvatarAccount[]).find((a) => s[KEYS[a]]);
  return avatarFrom(first ?? null);
}
