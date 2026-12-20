// Friendly text for the Updates feed (SPEC §5). The database keeps the raw `detail` (provider error
// codes, message and call SIDs); the UI never shows it. Browser and Node `--test` safe.

export type FeedEvent = { type: string; detail?: string | null };

/** Who an SMS or call was meant for, from the stored detail "to <who>: <error>". */
function recipient(detail: string | null | undefined, name: string, buddyName: string | null): string {
  const who = /^to (.+?):/.exec(detail ?? "")?.[1];
  if (who === "their buddy") return buddyName ?? "their buddy";
  if (who === "their emergency contact") return `${name}'s emergency contact`;
  if (who === "a driver") return "a driver";
  return "someone";
}

/** One line for an event. `name` is the member it is about; `buddyName` is their buddy's name if known. */
export function eventText(event: FeedEvent, name: string, buddyName: string | null): string {
  switch (event.type) {
    case "reached":
      return `${name} reached home`;
    case "late":
      return `${name} is running late`;
    case "nudge":
      return `${name} was asked to check in`;
    case "buddy_alert":
      return `Buddy alerted: ${name} hasn't checked in`;
    case "group_alert":
      return `Group alerted: ${name} still hasn't checked in`;
    case "emergency_sms":
      return `Emergency contact alerted for ${name}`;
    case "emergency_call":
      return `Emergency contact called for ${name}`;
    case "call_failed":
      return `Couldn't reach ${name}'s emergency contact by phone. The group has been told.`;
    case "sos":
      return `SOS sent by ${name}`;
    case "vouch":
      return `${name} checked in`;
    case "cab":
      return `${name} is in a cab`;
    case "need_ride":
      return `${name} needs a ride`;
    case "sms_failed":
      return `Couldn't reach ${recipient(event.detail, name, buddyName)}. The group has been told.`;
    default:
      return `${name} has an update`;
  }
}
