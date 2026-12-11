"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_IMAGE_PARAMS, normalizeImageParams, type ImageParams } from "../forge/client";
import {
  DEFAULT_SCENE_SETTINGS,
  normalizeSceneSettings,
  type SceneSettings,
} from "./sceneSettings";
import { createStore } from "../storage/store";

export interface Settings {
  baseUrl: string;
  forgeUrl: string;
  unloadForgeAfterImage: boolean;
  imageParams: ImageParams;
  scene: SceneSettings;
  defaultModel: string;
  defaultSystemPrompt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "http://192.168.1.4:11434",
  forgeUrl: "http://127.0.0.1:7860",
  unloadForgeAfterImage: false,
  imageParams: DEFAULT_IMAGE_PARAMS,
  scene: DEFAULT_SCENE_SETTINGS,
  defaultModel: "",
  defaultSystemPrompt: "",
};

export function normalizeSettings(stored: Partial<Settings>): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    unloadForgeAfterImage: stored.unloadForgeAfterImage === true,
    imageParams: normalizeImageParams({ ...DEFAULT_IMAGE_PARAMS, ...stored.imageParams }),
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
