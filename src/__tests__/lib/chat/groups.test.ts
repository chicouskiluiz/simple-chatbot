import { describe, expect, it } from "vitest";
import { groupChatsByProfile, NO_PROFILE_KEY } from "@/lib/chat/groups";
import type { Chat, Profile } from "@/lib/db/database";

function chat(id: string, profileId?: string): Chat {
  return { id, title: id, systemPrompt: "", model: "m", profileId, createdAt: 0, updatedAt: 0 };
}

function profile(id: string, name = id): Profile {
  return { id, name, systemPrompt: "", model: "m", createdAt: 0, updatedAt: 0 };
}

describe("groupChatsByProfile", () => {
  it("keeps the incoming order inside each group", () => {
    const groups = groupChatsByProfile(
      [chat("1", "a"), chat("2", "b"), chat("3", "a")],
      [profile("a"), profile("b")],
    );

    expect(groups.map((g) => g.chats.map((c) => c.id))).toEqual([["1", "3"], ["2"]]);
  });

  it("orders groups by their most recent chat, not by profile order", () => {
    const groups = groupChatsByProfile(
      [chat("1", "b"), chat("2", "a")],
      [profile("a"), profile("b")],
    );

    expect(groups.map((g) => g.key)).toEqual(["b", "a"]);
  });

  it("puts chats without a profile last, however recent they are", () => {
    const groups = groupChatsByProfile([chat("1"), chat("2", "a")], [profile("a")]);

    expect(groups.map((g) => g.key)).toEqual(["a", NO_PROFILE_KEY]);
    expect(groups[1].profile).toBeNull();
  });

  it("treats a deleted profile as no profile without touching the chat", () => {
    const orphan = chat("1", "gone");
    const groups = groupChatsByProfile([orphan], []);

    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe(NO_PROFILE_KEY);
    expect(orphan.profileId).toBe("gone");
  });

  it("omits profiles that have no chats", () => {
    expect(groupChatsByProfile([], [profile("a")])).toEqual([]);
  });
});
