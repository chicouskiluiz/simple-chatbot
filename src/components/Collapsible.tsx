"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

interface CollapsibleProps {
  label: string;
  children: ReactNode;
}

export function Collapsible({ label, children }: CollapsibleProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-zinc-500 transition hover:text-zinc-300"
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span>{label}</span>
      </button>
      {open && (
        <p className="border-t border-zinc-800 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-400">
          {children}
        </p>
      )}
    </div>
  );
}
