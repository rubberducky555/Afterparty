import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

const schema = a
  .schema({
    // ---------- custom types ----------
    LatLng: a.customType({
      lat: a.float().required(),
      lng: a.float().required(),
    }),
    Place: a.customType({
      lat: a.float().required(),
      lng: a.float().required(),
      label: a.string().required(),
      nearestStation: a.string(),
    }),
    EmergencyContact: a.customType({ name: a.string(), phone: a.string() }),
    CabInfo: a.customType({
      plate: a.string().required(),
      driverName: a.string(),
      photoKey: a.string(),
      at: a.datetime(),
    }),
    InviteInfo: a.customType({
      token: a.string(),
      groupId: a.id(),
      groupName: a.string(),
      inviterName: a.string(),
      viaName: a.string(),
      memberNames: a.string().array(),
    }),
    CrowdSlot: a.customType({
      from: a.string(),
      to: a.string(),
      groups: a.integer(),
      people: a.integer(),
      level: a.enum(["quiet", "busy", "packed"]),
    }),
    CrowdPulse: a.customType({
      venueLabel: a.string(),
      enoughData: a.boolean(),
      slots: a.ref("CrowdSlot").array(),
      advice: a.string(),
      updatedAt: a.datetime(),
    }),
    ShareView: a.customType({
      name: a.string(),
      status: a.string(),
      lastLocation: a.ref("LatLng"),
      cab: a.ref("CabInfo"),
      buddyName: a.string(),
      buddyPhone: a.string(),
      updatedAt: a.datetime(),
      active: a.boolean(),
    }),

    // ---------- models ----------
    Profile: a
      .model({
        // id = Cognito sub; private to its owner (safetyMode never leaves this model)
        name: a.string(),
        email: a.email(),
        phone: a.phone(),
        home: a.ref("Place"),
        emergencyContact: a.ref("EmergencyContact"),
        consentLocation: a.boolean(),
        consentEmergencySms: a.boolean(),
        safetyMode: a.boolean(),
        owner: a.string(),
      })
      .authorization((allow) => [allow.owner().identityClaim("sub")]),

    Group: a
      .model({
        name: a.string().required(),
        venue: a.ref("Place"),
        venueArea: a.string(),
        nightDate: a.date(),
        nightStart: a.datetime(),
        createdBy: a.id(),
        status: a.enum(["planning", "live", "done"]),
        allowMemberInvites: a.boolean(),
        viewers: a.string().array(),
        members: a.hasMany("Member", "groupId"),
        rides: a.hasMany("Ride", "groupId"),
        events: a.hasMany("GroupEvent", "groupId"),
      })
      .secondaryIndexes((i) => [i("venueArea").sortKeys(["nightDate"])])
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Member: a
      .model({
        // id = `${groupId}#${userId}`
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        userId: a.id().required(),
        name: a.string(),
        invitedBy: a.id(),
        inviteDepth: a.integer(), // 0 creator, 1 friend, 2 friend of friend
        role: a.enum(["driver", "passenger"]),
        seats: a.integer(),
        route: a.json(), // { mode, legs[], durationMin }
        leaveBy: a.datetime(),
        expectedHome: a.datetime(),
        deadline: a.datetime(),
        buddyId: a.id(),
        rideId: a.id(),
        status: a.enum(["out", "on_the_way", "late", "reached", "escalated"]),
        lastLocation: a.ref("LatLng"),
        lastLocationAt: a.datetime(),
        cab: a.ref("CabInfo"),
        reachedAt: a.datetime(),
        scheduleName: a.string(),
        executionArn: a.string(),
        shareToken: a.string(),
        viewers: a.string().array(),
      })
      .secondaryIndexes((i) => [i("userId")])
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Ride: a
      .model({
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        type: a.enum(["car", "cab"]),
        driverId: a.id(),
        passengerIds: a.id().array(),
        dropOrder: a.id().array(),
        etaByMember: a.json(),
        farePerHead: a.float(),
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    GroupEvent: a
      .model({
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        type: a.enum([
          "nudge",
          "buddy_alert",
          "group_alert",
          "emergency_sms",
          "reached",
          "late",
          "sos",
          "vouch",
          "cab",
          "need_ride",
        ]),
        memberId: a.id(),
        at: a.datetime(),
        detail: a.string(),
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Invite: a
      .model({
        // id = token; functions only
        groupId: a.id(),
        inviterId: a.id(),
        depth: a.integer(),
        active: a.boolean(),
        // §6 fallback: Amplify refuses a model with no rules. viewers is never set,
        // so no client can read it; only functions (schema-level allow.resource) can.
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),
    Share: a
      .model({
        // id = token; functions only
        groupId: a.id(),
        userId: a.id(),
        expiresAt: a.datetime(),
        active: a.boolean(),
        // §6 fallback: Amplify refuses a model with no rules. viewers is never set,
        // so no client can read it; only functions (schema-level allow.resource) can.
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    // ---- P1 ops ----   (see §7)
    // ---- P2 ops ----   (see §7)
    // ---- planner conversation (P1) ----
  })
  // rename _allow -> allow once the first allow.resource(fn) is added
  .authorization((_allow) => [
    /* allow.resource(fn) for every plan-* and night-* function */
  ]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: { expiresInDays: 30 },
  }, // API key only for getShare
});
