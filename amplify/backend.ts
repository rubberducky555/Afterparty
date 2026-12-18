import { defineBackend } from "@aws-amplify/backend";
import { auth } from "./auth/resource";
import { data } from "./data/resource";

const backend = defineBackend({
  auth,
  data,
});

// Later: addPlanResources(backend) (P1) and addNightResources(backend) (P2).
export default backend;
