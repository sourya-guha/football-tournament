import { expect, it } from "vitest";
import * as actions from "@/app/admin/actions";
import * as adminApi from "@/lib/server/admin";

it("admins can't make accounts or set anyone's password", () => {
  expect(Object.keys(actions).sort()).toEqual(["setRoleAction", "setTeamColourAction"]);
  expect(Object.keys(adminApi).sort()).toEqual(["listAudit", "listUsers", "setRole", "setTeamColour"]);
});
