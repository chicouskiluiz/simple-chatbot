"use client";

import { withOptions } from "@/lib/chat/chatOptions";
import type { Profile } from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import { shouldWarnMissingModel } from "@/lib/profiles/profileConfig";

interface ProfileSummaryProps {
  profile: Profile;
  available: string[];
}

export function ProfileSummary({ profile, available }: ProfileSummaryProps) {
  const t = useT();
  const options = withOptions(profile.options);

  if (!profile.model) {
    return <span className="text-xs text-zinc-500">{t("chat.noModel")}</span>;
  }

  const unavailable = shouldWarnMissingModel(profile.model, available);

  return (
    <span className={`text-xs ${unavailable ? "text-amber-500/90" : "text-zinc-500"}`}>
      {t("profile.summary", {
        model: profile.model,
        temperature: options.temperature,
        numCtx: options.numCtx,
      })}
      {unavailable && ` · ${t("profile.modelUnavailable")}`}
    </span>
  );
}
