// A copy of the site with example contact details, for testing the contact buttons.
// The other tests run on dist/, which is what gets published.
import path from "node:path";
import { build } from "../scripts/build.mjs";

const contact = { email: "someone@example.com", phone: "+31 20 555 0100" };
const out = path.resolve(import.meta.dirname, "../dist-sample");
process.env.SITE = path.basename(
  await build({ out, contact, experimentUrl: "" }),
);
process.env.PORT = "4174";
await import("../scripts/serve.mjs");
