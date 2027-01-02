// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { teams } from "@/app/preview/sample";
import { tournamentAt } from "@/app/preview/views/sample";
import { Film } from "@/components/home/film";
import { filmWaitsForTap } from "@/components/home/film-rules";
import { Parade } from "@/components/home/parade";
import { posterPictures } from "@/components/home/picture-strip";

const setMotion = (reduced: boolean) =>
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: reduced, media, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => setMotion(false));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the moving matches", () => {
  const { snapshot } = tournamentAt("09:39");

  it("reads out each match once, with its state", () => {
    render(<Parade day={snapshot} />);
    const row = screen.getByTestId("parade");
    expect(within(row).getAllByRole("link")).toHaveLength(13);
    expect(row.querySelectorAll("a").length).toBeGreaterThan(13);
    for (const copy of row.querySelectorAll("a[aria-hidden]")) expect(copy.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("link", { name: "Match 1, Inter Mommy v Gooners FC, live, 1\u20131" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Match 2, Khela Hobe Syndicate v Revengers FC, 10:05" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Final, Winner of Qualifier 1 v / })).toBeTruthy();
  });

  it("is a plain row without copies or a Pause button when motion is reduced", () => {
    setMotion(true);
    render(<Parade day={snapshot} />);
    expect(screen.getByTestId("parade").querySelectorAll("a")).toHaveLength(13);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

/** A busy phone can report "out of view" and "in view" together. The last one counts. */
const bothAtOnce = () => vi.stubGlobal("IntersectionObserver", class {
  constructor(private report: (entries: object[]) => void) {}
  observe() { this.report([{ isIntersecting: false, intersectionRatio: 0 }, { isIntersecting: true, intersectionRatio: 1 }]); }
  disconnect() {}
});

describe("scrolled into view while the page is busy", () => {
  it("moves the matches", () => {
    bothAtOnce();
    const animation = { currentTime: 0, play: vi.fn(), pause: vi.fn(), cancel: vi.fn() };
    HTMLElement.prototype.animate = vi.fn(() => animation as unknown as Animation);
    try {
      render(<Parade day={tournamentAt("09:39").snapshot} />);
      expect(animation.play).toHaveBeenCalled();
      expect(animation.play.mock.invocationCallOrder.at(-1)).toBeGreaterThan(animation.pause.mock.invocationCallOrder.at(-1) ?? 0);
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    }
  });

  it("plays the film", async () => {
    bothAtOnce();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    render(<Film />);
    await act(async () => {});
    expect(play).toHaveBeenCalled();
  });
});

describe("the film", () => {
  /** Reports the film as fully in view. */
  const inView = () => vi.stubGlobal("IntersectionObserver", class {
    constructor(private report: (entries: object[]) => void) {}
    observe() { this.report([{ isIntersecting: true, intersectionRatio: 1 }]); }
    disconnect() {}
  });
  const spies = () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    return vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  };

  it("waits for a tap on slow connections and with reduced motion", () => {
    const usual = { reducedMotion: false, saveData: false, effectiveType: "4g" };
    expect(filmWaitsForTap(usual)).toBe(false);
    expect(filmWaitsForTap({ ...usual, effectiveType: undefined })).toBe(false);
    expect(filmWaitsForTap({ ...usual, saveData: true })).toBe(true);
    expect(filmWaitsForTap({ ...usual, reducedMotion: true })).toBe(true);
    for (const effectiveType of ["slow-2g", "2g", "3g"]) expect(filmWaitsForTap({ ...usual, effectiveType })).toBe(true);
  });

  it("plays silently in view, and a tap adds sound", async () => {
    inView();
    const play = spies();
    render(<Film />);
    await act(async () => {});
    const video = document.querySelector("video")!;
    expect(play).toHaveBeenCalled();
    expect(video.muted).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Turn sound on" }));
    expect(video.muted).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Turn sound off" }));
    expect(video.muted).toBe(true);
  });

  it("offers a Play button when the browser refuses to start it", async () => {
    inView();
    spies().mockRejectedValue(new DOMException("No", "NotAllowedError"));
    render(<Film />);
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Play film" })).toBeTruthy();
  });

  it("downloads nothing with reduced motion until it is asked for", async () => {
    setMotion(true);
    inView();
    const play = spies();
    render(<Film />);
    await act(async () => {});
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play film" }));
    await act(async () => {});
    expect(play).toHaveBeenCalled();
    expect(document.querySelector("video")!.muted).toBe(true);
  });
});

describe("the picture strip", () => {
  it("never holds a hidden poster", () => {
    expect(posterPictures([...teams])).toHaveLength(6);
    const some = posterPictures(teams.map((t) => ({ ...t, posterHidden: t.id === 2 || t.id === 5 })));
    expect(some.map((p) => p.smallUrl)).toEqual(["inter-mommy", "revengers", "comeback-11-champions", "np-oh-yeah"].map((f) => `/gallery/${f}.webp`));
  });
});
