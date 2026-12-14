import { sceneTranscript, sceneUserContent } from "../chat/messages";
import type { Message } from "../db/database";
import { streamChat } from "../ollama/client";
import type { SceneSettings } from "../settings/sceneSettings";

export interface SceneStrings {
  roleUser: string;
  roleAssistant: string;
  system: string;
  context: string;
  conversation: string;
  request: string;
}

export interface DescribeSceneInput {
  baseUrl: string;
  model: string;
  scene: SceneSettings;
  chatSystemPrompt: string;
  upTo: Message[];
  strings: SceneStrings;
  signal: AbortSignal;
}

export async function describeScene(input: DescribeSceneInput): Promise<string> {
  const { baseUrl, model, scene, chatSystemPrompt, upTo, strings, signal } = input;
  let description = "";

  const transcript = sceneTranscript(
    upTo,
    { user: strings.roleUser, assistant: strings.roleAssistant },
    scene.maxTranscriptChars,
  );

  await streamChat(
    baseUrl,
    model,
    [
      { role: "system", content: scene.systemPrompt.trim() || strings.system },
      {
        role: "user",
        content: sceneUserContent({
          chatInstructions: scene.includeChatInstructions ? chatSystemPrompt : "",
          chatInstructionsHeading: strings.context,
          conversationHeading: strings.conversation,
          transcript,
          request: strings.request,
        }),
      },
    ],
    (delta) => {
      description += delta.content;
    },
    scene.options,
    signal,
  );

  return description.trim();
}
