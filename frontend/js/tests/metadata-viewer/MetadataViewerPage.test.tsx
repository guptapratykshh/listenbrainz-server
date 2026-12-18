import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { io } from "socket.io-client";
import { toast } from "react-toastify";
import APIService from "../../src/utils/APIService";
import GlobalAppContext, {
  defaultGlobalContext,
} from "../../src/utils/GlobalAppContext";
import PlayingNowPage from "../../src/metadata-viewer/MetadataViewerPage";
import getPlayingNowRoutes from "../../src/player/routes/listening-now-routes";

jest.mock("socket.io-client", () => ({ io: jest.fn() }));
jest.mock("react-toastify", () => ({
  ToastContainer: () => null,
  toast: { error: jest.fn() },
}));
jest.mock("../../src/metadata-viewer/components/MetadataViewer", () => ({
  __esModule: true,
  default: ({ playingNow }: { playingNow?: Listen }) => (
    <div>{playingNow?.track_metadata.track_name ?? "No current listen"}</div>
  ),
}));

const initialListen: Listen = {
  listened_at: 1,
  track_metadata: { artist_name: "Artist", track_name: "Initial track" },
};
const liveListen: Listen = {
  listened_at: 2,
  track_metadata: { artist_name: "Artist", track_name: "Live track" },
};
const socket = { on: jest.fn(), emit: jest.fn(), close: jest.fn() };

function renderPage(api: APIService) {
  return render(
    <GlobalAppContext.Provider
      value={{
        ...defaultGlobalContext,
        APIService: api,
        currentUser: { id: 1, name: "listener", auth_token: "test-token" },
      }}
    >
      <PlayingNowPage />
    </GlobalAppContext.Provider>
  );
}

function sendLiveListen() {
  const [, onPlayingNow] = socket.on.mock.calls.find(
    ([event]) => event === "playing_now"
  )!;
  return onPlayingNow(JSON.stringify(liveListen));
}

beforeEach(() => {
  (io as jest.Mock).mockReturnValue(socket);
});

it("loads the page without a required route request", () => {
  const route = getPlayingNowRoutes()[0].children?.[0];
  expect(route?.lazy).toHaveProperty("Component");
  expect(route?.lazy).not.toHaveProperty("loader");
});

it("keeps listening for live updates if the initial request fails", async () => {
  const api = new APIService("https://example.com");
  jest
    .spyOn(api, "getPlayingNowForUser")
    .mockRejectedValue(new Error("Failed to fetch"));
  const metadata = jest
    .spyOn(api, "lookupRecordingMetadata")
    .mockResolvedValue(null);
  renderPage(api);

  await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  expect(screen.getByText("No current listen")).toBeVisible();
  await act(sendLiveListen);

  expect(screen.getByText("Live track")).toBeVisible();
  expect(metadata).toHaveBeenCalledWith("test-token", "Live track", "Artist");
});

it("keeps a socket update when an earlier initial request resolves", async () => {
  const api = new APIService("https://example.com");
  let resolveInitial!: (listen: Listen) => void;
  jest.spyOn(api, "getPlayingNowForUser").mockReturnValue(
    new Promise((resolve) => {
      resolveInitial = resolve;
    })
  );
  const metadata = jest
    .spyOn(api, "lookupRecordingMetadata")
    .mockResolvedValue(null);
  renderPage(api);

  await act(sendLiveListen);
  await act(async () => resolveInitial(initialListen));

  expect(screen.getByText("Live track")).toBeVisible();
  expect(screen.queryByText("Initial track")).not.toBeInTheDocument();
  expect(metadata).toHaveBeenCalledTimes(1);
});
