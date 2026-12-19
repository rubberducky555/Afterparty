// UI types (SPEC §6): camelCase shapes; mapped from snake_case columns in src/lib/backend.ts
export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label: string };
export type MemberStatus =
  "out" | "on_the_way" | "late" | "reached" | "escalated";

export interface Profile {
  userId: string;
  name: string;
  email: string;
  phone: string;
  home?: Place; // unset until profile setup
  emergencyContact?: { name: string; phone: string };
  consentLocation: boolean;
  consentEmergencySms: boolean;
  safetyMode: boolean; // private; never returned in other users' views
  silentSosEnabled?: boolean; // private; hold-to-SOS off by default
  wrappedOptIn?: boolean; // opt-in to appear by first name on Night Wrapped
}

export interface RouteLeg {
  mode: "walk" | "metro" | "cab" | "car";
  from: string;
  to: string;
  departAt?: string;
  durationMin: number;
  hint?: string;
}

export interface Member {
  userId: string;
  name: string;
  invitedBy?: string;
  inviteDepth: 0 | 1 | 2;
  role: "driver" | "passenger";
  seats?: number;
  route?: {
    mode: "metro" | "cab" | "car";
    legs: RouteLeg[];
    durationMin: number;
    source?: "location" | "estimate";
    notes?: string[];
  };
  leaveBy?: string;
  expectedHome?: string;
  deadline?: string;
  buddyId?: string;
  rideId?: string;
  status: MemberStatus;
  reachedAt?: string;
  lastLocation?: LatLng & { at: string };
  cab?: { plate: string; driverName?: string; at: string };
}

export interface Group {
  groupId: string;
  name: string;
  venue: Place & { nearestStation?: string };
  nightStart: string;
  status: "planning" | "live" | "done";
  allowMemberInvites: boolean;
  members: Member[];
}

export interface InviteInfo {
  token: string;
  groupId: string;
  groupName: string;
  inviterName: string;
  viaName?: string; // "Aman (friend of Riya)"
  members: Pick<Member, "userId" | "name">[];
}

export interface CrowdSlot {
  from: string;
  to: string; // 15-min slot
  groups: number;
  people: number; // counts only
  level: "quiet" | "busy" | "packed";
}

export interface CrowdPulse {
  venueLabel: string;
  enoughData: boolean; // false if < 3 groups in the area
  slots: CrowdSlot[]; // 22:00–03:00
  advice?: string; // "Leave by 12:10 to beat the rush"
  updatedAt: string;
}

export interface Ride {
  rideId: string;
  type: "car" | "cab";
  driverId?: string;
  passengerIds: string[];
  dropOrder: string[];
  etaByMember: Record<string, string>;
  farePerHead?: number;
}

export interface PlanDraft {
  draftId: string;
  groupName: string;
  venue: Place;
  nightStart: string;
  budgetPerHead?: number;
  homeBy?: string;
  memberEmails: string[];
  notes: string[];
}

export interface LiveBoard {
  group: Pick<Group, "groupId" | "name" | "status">;
  members: Member[];
  events: { type: string; memberId: string; at: string; detail?: string }[];
  summary?: { reached: number; total: number; lastReachedAt?: string };
}
