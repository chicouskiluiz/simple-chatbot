"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db, deleteChat, updateChat, type Chat } from "@/lib/db";

interface SidebarProps {
  activeChatId: string | null;
  onSelect: (chatId: string) => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  connection: { ok: boolean; label: string };
}

export function Sidebar({
  activeChatId,
  onSelect,
  onNewChat,
  onOpenSettings,
  connection,
}: SidebarProps) {
  const chats = useLiveQuery(() => db.chats.orderBy("updatedAt").reverse().toArray(), [], []);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const startRename = (chat: Chat) => {
    setRenamingId(chat.id);
    setDraftTitle(chat.title);
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const title = draftTitle.trim();
    if (title) await updateChat(renamingId, { title });
    setRenamingId(null);
  };

  const handleDelete = async (chat: Chat) => {
    if (!window.confirm(`Excluir "${chat.title}"?`)) return;
    await deleteChat(chat.id);
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900">
      <div className="p-3">
        <button
          onClick={onNewChat}
          className="w-full rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
        >
          + Novo chat
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2">
        {chats.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-zinc-500">Nenhum chat ainda.</p>
        )}

        <ul className="space-y-1">
          {chats.map((chat) => {
            const active = chat.id === activeChatId;
            return (
              <li key={chat.id}>
                {renamingId === chat.id ? (
                  <input
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename();
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                    className="w-full rounded-lg border border-zinc-600 bg-zinc-800 px-3 py-2 text-sm outline-none"
                  />
                ) : (
                  <div
                    className={`group flex items-center gap-1 rounded-lg px-1 transition ${
                      active ? "bg-zinc-800" : "hover:bg-zinc-800/60"
                    }`}
                  >
                    <button
                      onClick={() => onSelect(chat.id)}
                      onDoubleClick={() => startRename(chat)}
                      title={chat.title}
                      className="flex-1 truncate px-2 py-2 text-left text-sm text-zinc-200"
                    >
                      {chat.title}
                    </button>
                    <button
                      onClick={() => startRename(chat)}
                      title="Renomear"
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-zinc-200 group-hover:opacity-100"
                    >
                      ✎
                    </button>
                    <button
                      onClick={() => handleDelete(chat)}
                      title="Excluir"
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-zinc-800 p-3">
        <button
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              connection.ok ? "bg-emerald-500" : "bg-red-500"
            }`}
          />
          <span className="truncate">{connection.label}</span>
        </button>
      </div>
    </aside>
  );
}
