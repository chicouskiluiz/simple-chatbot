"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_IMAGE_SETTINGS,
  normalizeImageSettings,
  type ImageSettings,
  type LegacyImageSettings,
  type StoredImageSettings,
} from "./imageSettings";
import {
  DEFAULT_SCENE_SETTINGS,
  normalizeSceneSettings,
  type SceneSettings,
} from "./sceneSettings";
import { createStore } from "../storage/store";

export interface Settings {
  baseUrl: string;
  image: ImageSettings;
  scene: SceneSettings;
  defaultModel: string;
  defaultSystemPrompt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "http://192.168.1.4:11434",
  image: DEFAULT_IMAGE_SETTINGS,
  scene: DEFAULT_SCENE_SETTINGS,
  defaultModel: "",
  defaultSystemPrompt: "",
};

type StoredSettings = Partial<Omit<Settings, "image">> &
  LegacyImageSettings & { image?: StoredImageSettings };

export function normalizeSettings(stored: StoredSettings): Settings {
  const { forgeUrl, unloadForgeAfterImage, imageParams, image, ...rest } = stored;
  return {
    ...DEFAULT_SETTINGS,
    ...rest,
    image: normalizeImageSettings(image, { forgeUrl, unloadForgeAfterImage, imageParams }),
    scene: normalizeSceneSettings(stored.scene),
  };
}

const store = createStore<Settings>("simple-chatbot:settings", DEFAULT_SETTINGS, normalizeSettings);

export function useSettings() {
  const settings = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const save = useCallback((changes: Partial<Settings>) => store.set(changes), []);
  return { settings, save };
}
