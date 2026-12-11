"use client";

import { useEffect, useState } from "react";
import { ChatConfigFields } from "./ChatConfigFields";
import { useDescribeError } from "@/lib/i18n/errors";
import { LOCALES, useLocale, useT, type Locale } from "@/lib/i18n/translate";
import { IMAGE_PARAM_LIMITS, listCheckpoints, normalizeImageParams } from "@/lib/forge/client";
import { getVersion, type OllamaModel } from "@/lib/ollama/client";
import {
  DEFAULT_SCENE_SETTINGS,
  TRANSCRIPT_CHARS_LIMITS,
  clampTranscriptChars,
  normalizeSceneSettings,
  type SceneSettings,
} from "@/lib/settings/sceneSettings";
import type { Settings } from "@/lib/settings/appSettings";

interface SettingsDialogProps {
  settings: Settings;
  models: OllamaModel[];
  onSave: (changes: Partial<Settings>) => void;
  onClose: () => void;
}

const FIELD_CLASS =
  "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500";

const TEST_BUTTON_CLASS =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50";

const SECTION_TITLE_CLASS = "text-base font-semibold text-zinc-100";

type TestState = { state: "idle" | "testing" | "ok" | "fail"; msg: string };

export function SettingsDialog({ settings, models, onSave, onClose }: SettingsDialogProps) {
  const t = useT();
  const describeError = useDescribeError();
  const { locale, setLocale } = useLocale();

  const [draftLocale, setDraftLocale] = useState<Locale>(locale);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [defaultModel, setDefaultModel] = useState(settings.defaultModel);
  const [defaultSystemPrompt, setDefaultSystemPrompt] = useState(settings.defaultSystemPrompt);
  const [test, setTest] = useState<TestState>({ state: "idle", msg: "" });

  const [forgeUrl, setForgeUrl] = useState(settings.forgeUrl);
  const [forgeTest, setForgeTest] = useState<TestState>({ state: "idle", msg: "" });
  const [unloadForge, setUnloadForge] = useState(settings.unloadForgeAfterImage);
  const [imageWidth, setImageWidth] = useState(String(settings.imageParams.width));
  const [imageHeight, setImageHeight] = useState(String(settings.imageParams.height));
  const [imageSteps, setImageSteps] = useState(String(settings.imageParams.steps));
  const [imageCfg, setImageCfg] = useState(String(settings.imageParams.cfgScale));
  const [imageComplement, setImageComplement] = useState(settings.imageParams.complementaryPrompt);
  const [imageNegative, setImageNegative] = useState(settings.imageParams.negativePrompt);

  const [scene, setScene] = useState<SceneSettings>(settings.scene);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const testConnection = async () => {
    setTest({ state: "testing", msg: "" });
    try {
      const version = await getVersion(baseUrl);
      setTest({ state: "ok", msg: t("settings.connected", { version }) });
    } catch (error) {
      setTest({ state: "fail", msg: describeError(error) });
    }
  };

  const testForge = async () => {
    setForgeTest({ state: "testing", msg: "" });
    try {
      const checkpoints = await listCheckpoints(forgeUrl);
      setForgeTest({
        state: "ok",
        msg: t("settings.forgeConnected", { count: checkpoints.length }),
      });
    } catch (error) {
      setForgeTest({ state: "fail", msg: describeError(error) });
    }
  };

  const handleSave = () => {
    setLocale(draftLocale);
    onSave({
      baseUrl: baseUrl.trim(),
      defaultModel,
      defaultSystemPrompt,
      forgeUrl: forgeUrl.trim(),
      unloadForgeAfterImage: unloadForge,
      imageParams: normalizeImageParams({
        width: Number(imageWidth),
        height: Number(imageHeight),
        steps: Number(imageSteps),
        cfgScale: Number(imageCfg),
        complementaryPrompt: imageComplement,
        negativePrompt: imageNegative,
      }),
      scene: normalizeSceneSettings(scene),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h1 className="px-5 pt-5 text-lg font-semibold">{t("settings.title")}</h1>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section className="space-y-5">
            <h2 className={SECTION_TITLE_CLASS}>{t("settings.sectionChat")}</h2>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">
                {t("settings.language")}
              </label>
              <select
                value={draftLocale}
                onChange={(e) => setDraftLocale(e.target.value as Locale)}
                className={FIELD_CLASS}
              >
                {Object.entries(LOCALES).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">{t("settings.baseUrl")}</label>
              <div className="flex gap-2">
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://192.168.1.4:11434"
                  className={`flex-1 ${FIELD_CLASS}`}
                />
                <button
                  onClick={testConnection}
                  disabled={test.state === "testing"}
                  className={TEST_BUTTON_CLASS}
                >
                  {test.state === "testing" ? "..." : t("settings.test")}
                </button>
              </div>
              {(test.state === "ok" || test.state === "fail") && (
                <p
                  className={`mt-1.5 text-xs ${
                    test.state === "ok" ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {test.msg}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">
                {t("settings.defaultModel")}
              </label>
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className={FIELD_CLASS}
              >
                {models.length === 0 && <option value="">{t("settings.noModels")}</option>}
                {models.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-zinc-500">{t("settings.defaultModelHint")}</p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">
                {t("settings.defaultSystemPrompt")}
              </label>
              <textarea
                value={defaultSystemPrompt}
                onChange={(e) => setDefaultSystemPrompt(e.target.value)}
                rows={4}
                placeholder={t("prompt.default")}
                className={`${FIELD_CLASS} resize-y`}
              />
            </div>
          </section>

          <hr className="border-zinc-800" />

          <section className="space-y-5">
            <h2 className={SECTION_TITLE_CLASS}>{t("settings.sectionImage")}</h2>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">{t("settings.forgeUrl")}</label>
              <div className="flex gap-2">
                <input
                  value={forgeUrl}
                  onChange={(e) => setForgeUrl(e.target.value)}
                  placeholder="http://127.0.0.1:7860"
                  className={`flex-1 ${FIELD_CLASS}`}
                />
                <button
                  onClick={testForge}
                  disabled={forgeTest.state === "testing"}
                  className={TEST_BUTTON_CLASS}
                >
                  {forgeTest.state === "testing" ? "..." : t("settings.test")}
                </button>
              </div>
              {(forgeTest.state === "ok" || forgeTest.state === "fail") && (
                <p
                  className={`mt-1.5 text-xs ${
                    forgeTest.state === "ok" ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {forgeTest.msg}
                </p>
              )}
              <p className="mt-1.5 text-xs text-zinc-500">{t("settings.forgeHint")}</p>
            </div>

            <label className="flex items-start gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={unloadForge}
                onChange={(e) => setUnloadForge(e.target.checked)}
                className="mt-0.5 accent-zinc-300"
              />
              <span>
                {t("settings.forgeUnload")}
                <span className="mt-0.5 block text-xs text-zinc-500">
                  {t("settings.forgeUnloadHint")}
                </span>
              </span>
            </label>

            <div>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["settings.imageWidth", imageWidth, setImageWidth, IMAGE_PARAM_LIMITS.size.multiple],
                    ["settings.imageHeight", imageHeight, setImageHeight, IMAGE_PARAM_LIMITS.size.multiple],
                    ["settings.imageSteps", imageSteps, setImageSteps, 1],
                    ["settings.imageCfg", imageCfg, setImageCfg, 0.1],
                  ] as const
                ).map(([label, value, setValue, step]) => (
                  <label key={label} className="block text-xs text-zinc-400">
                    {t(label)}
                    <input
                      type="number"
                      step={step}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className={`mt-1 tabular-nums ${FIELD_CLASS}`}
                    />
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-zinc-500">{t("settings.imageHint")}</p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">
                {t("settings.imageComplement")}
              </label>
              <textarea
                value={imageComplement}
                onChange={(e) => setImageComplement(e.target.value)}
                rows={4}
                className={`${FIELD_CLASS} resize-y`}
              />
              <p className="mt-1.5 text-xs text-zinc-500">{t("settings.imageComplementHint")}</p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">
                {t("settings.imageNegative")}
              </label>
              <textarea
                value={imageNegative}
                onChange={(e) => setImageNegative(e.target.value)}
                rows={4}
                className={`${FIELD_CLASS} resize-y`}
              />
              <p className="mt-1.5 text-xs text-zinc-500">{t("settings.imageNegativeHint")}</p>
            </div>
          </section>

          <hr className="border-zinc-800" />

          <section className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className={SECTION_TITLE_CLASS}>{t("settings.sectionScene")}</h2>
                <p className="mt-1 text-xs text-zinc-500">{t("settings.sceneHint")}</p>
              </div>
              <button
                type="button"
                onClick={() => setScene(DEFAULT_SCENE_SETTINGS)}
                className="shrink-0 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-800"
              >
                {t("scene.reset")}
              </button>
            </div>

            <ChatConfigFields
              config={{
                model: scene.model,
                systemPrompt: scene.systemPrompt,
                options: scene.options,
              }}
              models={models}
              scope="scene"
              onChange={(config) => setScene({ ...scene, ...config })}
            />

            <label className="flex items-start gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={scene.includeChatInstructions}
                onChange={(e) => setScene({ ...scene, includeChatInstructions: e.target.checked })}
                className="mt-0.5 accent-zinc-300"
              />
              <span>
                {t("scene.includeChatInstructions")}
                <span className="mt-0.5 block text-xs text-zinc-500">
                  {t("scene.includeChatInstructionsHint")}
                </span>
              </span>
            </label>

            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">{t("scene.maxChars")}</label>
              <input
                type="number"
                min={TRANSCRIPT_CHARS_LIMITS.min}
                max={TRANSCRIPT_CHARS_LIMITS.max}
                value={scene.maxTranscriptChars}
                onChange={(e) => setScene({ ...scene, maxTranscriptChars: Number(e.target.value) })}
                onBlur={(e) =>
                  setScene({
                    ...scene,
                    maxTranscriptChars: clampTranscriptChars(Number(e.target.value)),
                  })
                }
                className={`${FIELD_CLASS} tabular-nums`}
              />
              <p className="mt-1 text-xs text-zinc-500">
                {t("scene.maxCharsHint", {
                  min: TRANSCRIPT_CHARS_LIMITS.min,
                  max: TRANSCRIPT_CHARS_LIMITS.max,
                })}
              </p>
            </div>
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-800 px-5 py-4">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={handleSave}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
          >
            {t("common.save")}
          </button>
        </div>
      </div>
    </div>
  );
}
