import type { ReactNode } from "react";
import { CloseIcon } from "./icons";

/** A short confirmation, pinned below the header. The parent decides when to show and remove it. */
export function Toast({
  icon,
  title,
  detail,
  action,
  onDismiss,
}: {
  icon: ReactNode;
  title: string;
  detail?: ReactNode;
  action?: ReactNode;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="toast-in fixed inset-x-space-md top-[calc(env(safe-area-inset-top)+4.5rem)] z-30 mx-auto flex max-w-md items-center gap-space-sm rounded-card border border-control bg-raised py-space-sm pr-space-xs pl-space-md"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success/14 text-success">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
      {action}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-text"
      >
        <CloseIcon />
      </button>
    </div>
  );
}
