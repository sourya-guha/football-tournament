// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { createQueue, INITIAL_SNAPSHOT, type OfflineQueue } from "@/lib/offline/queue";
import { queueStatusText, useQueue } from "@/lib/offline/use-queue";

function Status({ queue }: { queue: OfflineQueue }) {
  return <p>{useQueue(queue).statusText}</p>;
}
const closing = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
afterEach(cleanup);

it("words the status", () => {
  const base = { ...INITIAL_SNAPSHOT, ready: true };
  expect(queueStatusText(INITIAL_SNAPSHOT)).toBe("Checking saved events");
  expect(queueStatusText(base)).toBe("Synced");
  expect(queueStatusText({ ...base, waiting: 1 })).toBe("1 event waiting");
  expect(queueStatusText({ ...base, waiting: 4 })).toBe("4 events waiting");
  expect(queueStatusText({ ...base, refused: 1 })).toBe("1 event refused");
  expect(queueStatusText({ ...base, waiting: 2, refused: 1 })).toBe("2 events waiting, 1 refused");
  expect(queueStatusText({ ...base, waiting: 4, online: false })).toBe("Offline, still recording");
});

it("follows the queue and warns before closing only while items wait", async () => {
  let accept: () => void = () => {};
  const queue = createQueue({ locks: null, send: () => new Promise((r) => (accept = () => r({ ok: true }))) });
  expect(renderToString(<Status queue={queue} />)).toContain("Checking saved events");

  const { unmount } = render(<Status queue={queue} />);
  await screen.findByText("Synced");
  expect(closing()).toBe(false);

  await act(() => queue.enqueue({ matchId: 1, kind: "record_event", payload: { eventId: "a" } }));
  await screen.findByText("1 event waiting");
  expect(closing()).toBe(true);

  await waitFor(() => expect(queue.getSnapshot().sending).toBe(true));
  accept();
  await screen.findByText("Synced");
  expect(closing()).toBe(false);
  unmount();
});
