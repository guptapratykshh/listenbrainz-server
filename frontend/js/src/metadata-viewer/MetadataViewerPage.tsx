import * as React from "react";
import { toast } from "react-toastify";
import { io } from "socket.io-client";
import GlobalAppContext from "../utils/GlobalAppContext";
import buildAuthUrl from "../utils/auth";

import MetadataViewer from "./components/MetadataViewer";
import { ToastMsg } from "../notifications/Notifications";

export default function PlayingNowPage() {
  const { APIService, currentUser } = React.useContext(GlobalAppContext);
  const userName = currentUser?.name;
  const authToken = currentUser?.auth_token;
  const [currentListen, setCurrentListen] = React.useState<Listen>();
  const [recordingData, setRecordingData] = React.useState<MetadataLookup>();
  const metadataRequest = React.useRef(0);

  const onNewPlayingNow = React.useCallback(
    async (playingNowListen: Listen) => {
      const requestId = ++metadataRequest.current;
      setCurrentListen(playingNowListen);
      setRecordingData(undefined);
      try {
        const metadata = await APIService.lookupRecordingMetadata(
          authToken || "",
          playingNowListen.track_metadata.track_name,
          playingNowListen.track_metadata.artist_name
        );
        if (requestId === metadataRequest.current && metadata) {
          setRecordingData(metadata);
        }
      } catch (error) {
        if (requestId === metadataRequest.current) {
          toast.error(
            <ToastMsg
              title="Could not load currently playing track"
              message={error.message}
            />,
            { toastId: "load-playback-error" }
          );
        }
      }
    },
    [APIService, authToken]
  );

  React.useEffect(() => {
    if (!userName) {
      return undefined;
    }
    setCurrentListen(undefined);
    setRecordingData(undefined);
    const initialRequestId = metadataRequest.current;
    const socket = io(`${window.location.origin}`, { path: "/socket.io/" });
    socket.on("connect", () => {
      socket.emit("json", { user: userName });
    });
    socket.on("playing_now", async (data: string) => {
      try {
        const newPlayingNow = JSON.parse(data) as Listen;
        newPlayingNow.playing_now = true;
        await onNewPlayingNow(newPlayingNow);
      } catch (error) {
        toast.error(
          <ToastMsg title="Something went wrong" message={error.message} />,
          { toastId: "error" }
        );
      }
    });

    const fetchPlayingNow = async () => {
      try {
        const listen = await APIService.getPlayingNowForUser(userName);
        if (listen && initialRequestId === metadataRequest.current) {
          await onNewPlayingNow(listen);
        }
      } catch (error) {
        if (initialRequestId === metadataRequest.current) {
          toast.error(
            <ToastMsg
              title="Error fetching your currently playing track"
              message={error.message ?? error}
            />,
            { toastId: "playing-now-error" }
          );
        }
      }
    };
    fetchPlayingNow();

    return () => {
      metadataRequest.current += 1;
      socket.close();
    };
  }, [APIService, onNewPlayingNow, userName]);

  if (!userName) {
    return (
      <div>
        Please <a href={buildAuthUrl("login")}>log in to ListenBrainz</a>
      </div>
    );
  }

  return (
    <MetadataViewer recordingData={recordingData} playingNow={currentListen} />
  );
}
