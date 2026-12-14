"use client";

import { useEffect, useRef, useState } from "react";
import { IconCheck, IconCopy } from "@/components/icons";

/** A one-line install command with a copy button. */
export function InstallCommand({
  label,
  command,
  shell,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  command: string;
  shell: "unix" | "windows";
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="install-command">
      <span className="install-command-label">{label}</span>
      <div className="install-command-line">
        <code translate="no">
          <span className="install-prompt" aria-hidden="true">{shell === "windows" ? ">" : "$"}</span>
          {command}
        </code>
        <button
          type="button"
          className="copy-button"
          onClick={copy}
          data-copied={copied || undefined}
          data-umami-event="install_command_copy"
          data-umami-event-shell={shell}
        >
          {copied ? <IconCheck /> : <IconCopy />}
          <span aria-live="polite">{copied ? copiedLabel : copyLabel}</span>
        </button>
      </div>
    </div>
  );
}
