# Two-Phone Test Script — Riya Scenario

Use two separate phones (or two separate browsers/profiles — incognito windows in the same browser share cookies).
Test on the **`dev` preview** deployment first before merging to `main`.

## Prerequisites
- Amplify `dev` env vars configured and redeployed (`TWILIO_*`, `CRON_SECRET`, `APP_URL`, `DEMO_MODE=true`).
- `afterparty-tick` Lambda + EventBridge Scheduler deployed in `ap-south-1` and smoke-tested (`{"ok":true,...}`).
- Twilio trial Verified Caller IDs include: **Phone A (Riya)**, **Phone B (Aman)**, and **Emergency contact phone** (can reuse Phone B if only 2 phones are available).

---

## Step 1 — Sign-up & Profile Setup
**Actions**
1. Phone A: open `/login`, sign up as Riya (email + password). Complete `/profile`: name `Riya`, verified phone, home `Dwarka`, emergency contact phone (verified), **Location consent ON**, **Emergency SMS consent ON**, **Safety mode ON**. Save and reload.
2. Phone B: open `/login`, sign up as Aman (email + password). Complete `/profile`: name `Aman`, verified phone, home `Rajouri Garden`, **Safety mode OFF**. Save and reload.

**Expected results**
- Both profiles reload with all fields and toggles persisted.
- `/api/places` returns Delhi places (either Amazon Location or offline fallback list).
- Phone B never sees a "Safety mode" label for Riya anywhere in the app.

---

## Step 2 — Group, Friends-of-Friends & Demo Seed
**Actions**
1. Phone A: open `/plan`, search `Hauz Khas Village`, set group size `4`, toggle Safety mode ON → **Build plan**. Then click **Create group from this plan** (or test `/dev` directly).
2. Copy Phone A's invite link from **Plan** tab and open it on Phone B. Verify `"Invited by Riya"` shows, then join.
3. For the full 8-member Riya demo run: open `/dev` on Phone A → load demo data as **Riya**. Open `/dev` on Phone B → load demo data as **Aman**.
4. Open the group → **Plan** tab → tap **Recompute plan**.

**Expected results**
- Both accounts appear in the 8-member group; Riya and Aman are buddies.
- Unclaimed seats are tagged `(demo)`.
- **Recompute plan** fills leave-by times, expected home, and routes (marked `(estimate)` if Amazon Location IAM isn't enabled).
- Riya sees `Board the women's coach (first coach)` **only** if her route is `Metro`; Aman never sees Riya's hint or Safety mode state.
- **Area crowd pulse** card shows `Demo data` badge with anonymous **Reached / Late / Still out** totals (zero names).

---

## Step 3 — Start the Night
**Actions**
1. On either phone, press **Start the night** (Plan or Live tab).

**Expected results**
- Group switches to `live` and opens on the **Live** tab.
- Riya's deadline is **2 min** ahead (demo mode); other members are staggered.
- Countdown timers tick live every second.

---

## Step 4 — Late Check-in (`Late +20`)
**Actions**
1. Phone A: tap **Late +20**.
2. Watch Phone B (do not reload).

**Expected results**
- Phone A moves to **Late** and deadline extends by 20 min; escalation resets.
- Phone B sees the status chip, new deadline, and `Riya is running late (+20 min)` in **Updates** within ~5 s.
- Reload the demo data on `/dev` (Riya on A, Aman on B) and press **Start the night** again for the escalation run below.

---

## Step 5 — Escalation With All Tabs Closed
**Actions**
1. **Close every browser tab** for AfterParty on both phones and desktop.
2. Wait ~6 minutes (demo timings: 2 min initial + 1 min per wait).

**Expected results**
- CloudWatch `/aws/lambda/afterparty-tick` logs a tick every minute (`{"ok":true,...}`).
- ~2 min: **nudge** SMS arrives on Phone A with a link to `/g/[groupId]?tab=live`.
- ~3 min: **buddy_alert** SMS arrives on Phone B.
- ~4 min: **group_alert** SMS arrives on Phone B (Aman is a driver).
- ~5 min: **emergency_sms** arrives on the emergency contact phone with an `/s/<token>` link **and** the emergency contact phone rings playing **Hindi (`Polly.Aditi`) then Indian English (`Polly.Raveena`)** (after Twilio's trial banner).
- Reopen the Live tab: each stage appears **once** with its Twilio SID (`SM…`, `CA…`) — no duplicates. Seeded `(demo)` members log `(in the app only)`.
- Unverified numbers (if tested) visibly log `sms_failed` / `call_failed` with Twilio error codes (no phone numbers leaked).

---

## Step 6 — Cab Flow, Live Location, Need a Ride, Vouch & Fake Call (quick check)
**Actions**
1. Phone A: tap **I'm in a cab**, enter plate `DL 01 AB 1234` and driver name → **Share cab details**. Move / update GPS coordinates in DevTools Sensors.
2. Phone A: tap **Need a ride** and open **Rides** tab on Phone B.
3. Phone B: tap **With me** on Riya's row.
4. Phone A: tap **Fake call (10 s)**, wait for ringtone, tap **Accept**, then **End call**.

**Expected results**
- Cab details SMS out with `/s/<token>` link; **`● Sharing live location`** turns on automatically (since `consent_location` is ON).
- Phone B sees cab plate/driver + coordinates + `last seen just now` on the Live tab (and `stale` warning once paused past `NEXT_PUBLIC_LOCATION_STALE_MIN`).
- **Need a ride** appears in Live Updates and the Rides tab request card.
- **With me** updates both members to `On the way`, adds `+30 min`, and logs `<A> checked in (with <B> · +30 min)`.
- Fake call rings locally with zero API/real calls and closes cleanly.

---

## Step 7 — SOS
**Actions**
1. Phone A: tap **SOS: alert & call 112**.

**Expected results**
- Phone B (buddy) receives the SOS SMS with `/s/<token>`.
- Emergency contact receives the SOS SMS **and** the Hindi → English voice call (since `consent_emergency` is ON).
- **Updates** feed logs `sent an SOS (SMS sent: SM…)`, `emergency contact call (call placed: CA…)`, and terminal call outcome (`call completed: CA…`).
- Phone A opens the `tel:112` dialer after the request finishes.

---

## Step 8 — Public Share Page (`/s/[token]`)
**Actions**
1. Open the `/s/<token>` link from the SMS on **Phone B in a logged-out incognito window**.
2. On Phone A, tap **Late +20** (or move GPS), wait ~5 s.
3. On Phone A, tap **Revoke share link** (or **Reached ✓**), wait ~5 s.
4. Also open a bogus URL `/s/aaaaaaaaaaaaaaaaaaaaaa`.

**Expected results**
- Page loads with **no login** and shows **only**: name, status chip, deadline (IST), and last known location + `"last seen …"` timestamp. **Zero phone numbers**, group name, buddy, or cab details.
- Status, deadline, and location update live every ~5 s without reloading.
- After revoking (or tapping **Reached ✓**), Phone B stops polling and displays **Link expired or revoked**.
- Bogus token displays the exact same **Link expired or revoked** page (`410`).
- Turning `consent_location` OFF hides location (`No location shared`).

---

## Step 9 — Morning Summary
**Actions**
1. On `/dev`, tap **Mark all fake members reached**.
2. On Phone A and Phone B, tap **Reached ✓**.

**Expected results**
- Both phones show the **Everyone's home ✓** summary banner (`8/8 home safe by <IST time>`).
- Any active live location coordinates are cleared and share links stop working.
- No further escalation alerts fire.
