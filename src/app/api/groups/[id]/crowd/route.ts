// GET /api/groups/[id]/crowd → anonymous aggregate counts (reached, late, still out) for the venue area.
// Privacy rules: NO names, NO user IDs, NO group IDs, NO exact coordinates.
// Falls back to clearly labelled demo aggregates only when DEMO_MODE=true and real groups < CROWD_MIN_GROUPS.
import seedCrowd from "../../../../../../data/seed_venue_groups.json";
import { serverBackend } from "@/lib/backend.server";
import { isDemoMode } from "@/lib/demo.server";
import { errorResponse, getGroup, HttpError, requireMember, requireUser } from "@/lib/groups.server";

type SeedArea = { venueArea: string; label: string; groups: number; reached: number; late: number; out: number };

const DEFAULT_MIN_GROUPS = 3;

function minGroupsThreshold(): number {
  const raw = Number(process.env.CROWD_MIN_GROUPS);
  return Number.isInteger(raw) && raw >= 1 ? raw : DEFAULT_MIN_GROUPS;
}

export type CrowdResponse = {
  enoughData: boolean;
  source: "live" | "demo" | "none";
  areaLabel: string;
  totalGroups: number;
  totalPeople: number;
  reached: number;
  late: number;
  out: number;
  updatedAt: string;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const group = await getGroup(db, id);
    const area = group.venue_area;
    const nightDate = group.night_date;
    const minGroups = minGroupsThreshold();
    const updatedAt = new Date().toISOString();

    let realGroups = 0;
    let reached = 0;
    let late = 0;
    let out = 0;

    if (area && nightDate) {
      const { data: areaGroups, error: gErr } = await db
        .from("groups")
        .select("id")
        .eq("venue_area", area)
        .eq("night_date", nightDate);
      if (gErr) throw new HttpError(500, "db_error", gErr.message);

      const groupIds = ((areaGroups ?? []) as { id: string }[]).map((g) => g.id);
      realGroups = groupIds.length;

      if (realGroups >= minGroups) {
        const { data: members, error: mErr } = await db
          .from("members")
          .select("status")
          .in("group_id", groupIds);
        if (mErr) throw new HttpError(500, "db_error", mErr.message);

        for (const row of (members ?? []) as { status: string }[]) {
          if (row.status === "reached") reached++;
          else if (row.status === "late" || row.status === "escalated") late++;
          else out++;
        }

        return Response.json({
          enoughData: true,
          source: "live",
          areaLabel: "Nearby area",
          totalGroups: realGroups,
          totalPeople: reached + late + out,
          reached,
          late,
          out,
          updatedAt,
        } satisfies CrowdResponse);
      }
    }

    // Privacy guard: below minimum group threshold, only show explicitly labelled synthetic demo aggregates.
    if (isDemoMode() && area) {
      const demoArea = (seedCrowd.areas as SeedArea[]).find((a) => a.venueArea === area);
      if (demoArea) {
        return Response.json({
          enoughData: true,
          source: "demo",
          areaLabel: demoArea.label,
          totalGroups: demoArea.groups,
          totalPeople: demoArea.reached + demoArea.late + demoArea.out,
          reached: demoArea.reached,
          late: demoArea.late,
          out: demoArea.out,
          updatedAt,
        } satisfies CrowdResponse);
      }
    }

    return Response.json({
      enoughData: false,
      source: "none",
      areaLabel: "Nearby area",
      totalGroups: 0,
      totalPeople: 0,
      reached: 0,
      late: 0,
      out: 0,
      updatedAt,
    } satisfies CrowdResponse);
  } catch (e) {
    return errorResponse(e);
  }
}
