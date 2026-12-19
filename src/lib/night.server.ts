// Server-side night logic (SPEC §7 Night module). Runs with service_role: check the caller first.
import "server-only";
import type { serverBackend } from "./backend.server";

type NewEvent = {
  group_id: string;
  type: string;
  member_id: string;
  detail?: string;
  hide_from_member?: boolean;
};

/** Add to the group's feed. A failure is only logged: the action itself has already worked. */
export async function logEvent(db: ReturnType<typeof serverBackend>, event: NewEvent | NewEvent[]): Promise<void> {
  const { error } = await db.from("group_events").insert(event);
  if (error) console.error(`group_events insert failed: ${error.message}`);
}
