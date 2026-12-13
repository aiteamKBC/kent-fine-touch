import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  isRole,
  roles,
  sessionLifetimeMs,
  signRole,
  verifyRole,
} from "../frontend/src/lib/session-token";
import {
  can,
  isOperation,
  operations,
  operationScope,
  permissions,
  sectionKeys,
  sections,
  type Operation,
} from "../frontend/src/lib/permissions";
import { readFileSync } from "node:fs";
import type { Role } from "../frontend/src/lib/model";

const secret = "unit-test-secret";
// A token exactly as the previous implementation issued it for EDITOR.
const legacyToken = (
  role: string,
  expires = Date.now() + sessionLifetimeMs,
) => {
  const value = `${role}.${expires}`;
  return `${value}.${createHmac("sha256", secret).update(value).digest("hex")}`;
};

test("only SUPER_ADMIN and ADMIN are active roles", () => {
  assert.deepEqual([...roles], ["SUPER_ADMIN", "ADMIN"]);
  assert.deepEqual(Object.keys(permissions).sort(), ["ADMIN", "SUPER_ADMIN"]);
  assert.equal(isRole("EDITOR"), false);
  assert.equal(isRole("SUPER_ADMIN"), true);
  assert.equal(isRole("ADMIN"), true);
});

test("existing EDITOR sessions are rejected, not promoted", () => {
  // Validly signed with the server secret, unexpired, but naming EDITOR.
  assert.equal(verifyRole(legacyToken("EDITOR"), secret), null);
  // Tampering the role label to an active role breaks the signature.
  const [, expires, sig] = legacyToken("EDITOR").split(".");
  assert.equal(verifyRole(`ADMIN.${expires}.${sig}`, secret), null);
  assert.equal(verifyRole(`SUPER_ADMIN.${expires}.${sig}`, secret), null);
  assert.equal(can("EDITOR" as Role, "products:read"), false);
  assert.equal(can("EDITOR" as Role, "products:write"), false);
});

test("active role sessions still sign and verify; expiry and tampering fail", () => {
  for (const role of roles)
    assert.equal(verifyRole(signRole(role, secret), secret), role);
  assert.equal(verifyRole(signRole("ADMIN", secret), "other-secret"), null);
  assert.equal(verifyRole(legacyToken("ADMIN", Date.now() - 1), secret), null);
  assert.equal(verifyRole(`${signRole("ADMIN", secret)}.extra`, secret), null);
  assert.equal(verifyRole("", secret), null);
});

test("SUPER_ADMIN and ADMIN permissions are unchanged", () => {
  assert.deepEqual(
    [...permissions.SUPER_ADMIN],
    [
      "products:read",
      "products:write",
      "content:write",
      "design:write",
      "orders:read",
      "orders:write",
      "orders:delete",
      "customers:read",
      "customers:password",
      "customers:delete",
      "payments:write",
      "reports:read",
      "staff:write",
      "technical:write",
    ],
  );
  assert.deepEqual(
    [...permissions.ADMIN],
    [
      "products:read",
      "products:write",
      "content:write",
      "design:write",
      "orders:read",
      "orders:write",
      "customers:read",
      "customers:password",
      "payments:write",
      "reports:read",
    ],
  );
  assert.equal(can("ADMIN", "technical:write"), false);
  assert.equal(can("ADMIN", "staff:write"), false);
  // Deleting customers is for the Super Admin only.
  assert.equal(can("ADMIN", "customers:delete"), false);
  assert.equal(can("ADMIN", "orders:delete"), false);
  assert.equal(can(null, "products:read"), false);
});

test("administration sections: one scope rule for UI and API", () => {
  assert.deepEqual(
    (Object.keys(operations) as Operation[]).map((op) => [
      op,
      operationScope("SUPER_ADMIN", op),
      operationScope("ADMIN", op),
    ]),
    [
      ["orders", "full", "full"],
      ["payments", "full", "full"],
      ["customers", "full", "full"],
      ["messages", "full", "full"],
      ["history", "full", "full"],
      ["design", "full", "full"],
      // Staff management: Super Admin only; Admins do not see it.
      ["staff", "full", null],
    ],
  );
  assert.equal(operationScope(null, "staff"), null);
  assert.equal(operationScope("EDITOR" as Role, "orders"), null);
  assert.equal(
    operationScope({ role: "ADMIN", permissions: ["orders:read"] }, "payments"),
    null,
  );
  assert.equal(isOperation("payments"), true);
  assert.equal(isOperation("unknown"), false);
  assert.equal(isOperation("toString"), false);
});

test("Admin sections: every section is the Admin set, and the backend agrees", () => {
  const all = new Set(sectionKeys.flatMap((key) => [...sections[key]]));
  assert.deepEqual([...all].sort(), [...permissions.ADMIN].sort());
  // backend/kent/permissions.py lists the same sections and permissions.
  const python = readFileSync("backend/kent/permissions.py", "utf8");
  const block = python.slice(python.indexOf("SECTIONS = {"));
  const backend = Object.fromEntries(
    [
      ...block.slice(0, block.indexOf("}")).matchAll(/"(\w+)": \(([^)]*)\)/g),
    ].map(([, key, list]) => [
      key,
      [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]),
    ]),
  );
  assert.deepEqual(
    backend,
    Object.fromEntries(sectionKeys.map((key) => [key, [...sections[key]]])),
  );
  // A signed-in Admin with some sections: exactly those permissions.
  const orders = { role: "ADMIN" as Role, permissions: ["orders:read"] };
  assert.equal(can(orders, "orders:read"), true);
  assert.equal(can(orders, "orders:write"), false);
  assert.equal(operationScope(orders, "orders"), "full");
  assert.equal(operationScope(orders, "customers"), null);
});
