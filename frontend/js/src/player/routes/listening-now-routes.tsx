import * as React from "react";
import { Outlet } from "react-router";
import type { RouteObject } from "react-router";

const getPlayingNowRoutes = (): RouteObject[] => {
  const routes = [
    {
      path: "/",
      element: <Outlet />,
      children: [
        {
          path: "listening-now/",
          lazy: {
            Component: async () =>
              (await import("../../metadata-viewer/MetadataViewerPage")).default,
          },
        },
      ],
    },
  ];
  return routes;
};

export default getPlayingNowRoutes;
