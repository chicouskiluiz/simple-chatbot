import type { Chat, Profile } from "../db/database";

export interface ChatGroup {
  key: string;
  profile: Profile | null;
  chats: Chat[];
}

export const NO_PROFILE_KEY = "none";

export function groupChatsByProfile(chats: Chat[], profiles: Profile[]): ChatGroup[] {
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const groups = new Map<string, ChatGroup>();
  const orphans: Chat[] = [];

  for (const chat of chats) {
    const profile = chat.profileId ? byId.get(chat.profileId) : undefined;
    if (!profile) {
      orphans.push(chat);
      continue;
    }
    const group = groups.get(profile.id) ?? { key: profile.id, profile, chats: [] };
    group.chats.push(chat);
    groups.set(profile.id, group);
  }

  const result = [...groups.values()];
  if (orphans.length > 0) result.push({ key: NO_PROFILE_KEY, profile: null, chats: orphans });
  return result;
}
