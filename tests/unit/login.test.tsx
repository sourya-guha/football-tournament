// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/login-form";
import { slower } from "@/components/auth/rings";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

afterEach(cleanup);

it("slow devices draw the login rings with fewer pixels, then stop", () => {
  const first = slower({ detail: 1, stopped: false });
  expect(first).toEqual({ detail: 0.5, stopped: false });
  expect(slower(first)).toEqual({ detail: 0.5, stopped: true });
});

it("offers Google below Log in, only when it is switched on", () => {
  const buttons = () => screen.getAllByRole("button").map((b) => b.textContent);
  const { rerender } = render(<LoginForm next="/login" google linkProblem={false} />);
  expect(buttons().slice(0, 2)).toEqual(["Log in", "Continue with Google"]);
  rerender(<LoginForm next="/login" google={false} linkProblem={false} />);
  expect(buttons()).not.toContain("Continue with Google");
});
