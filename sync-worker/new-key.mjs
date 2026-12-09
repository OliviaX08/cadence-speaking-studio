import { randomBytes, createHash } from "node:crypto";

const label = process.argv[2] || "my-studio";
if (!/^[a-zA-Z0-9_-]{1,64}$/.test(label)) throw Error("Choose a workspace label of 1–64 letters, digits, underscores or hyphens.");
const key = randomBytes(32).toString("hex");
const hash = createHash("sha256").update(key, "utf8").digest("hex");
console.log("Workspace key for your devices (keep private):\n" + key);
console.log("\nEntry for the Worker secret SYNC_KEY_HASHES:\n" + label + "=" + hash);
