"use client";

import { createContext, useContext } from "react";

type Shell = {
  /** Reload what the top bar's SOS pill needs: live groups, Silent SOS and location consent. */
  refresh: () => void;
  /** The pill started silent location sharing: the sender's own screen must not show it. */
  silentSharing: boolean;
};

export const ShellContext = createContext<Shell>({ refresh: () => {}, silentSharing: false });

export const useShell = () => useContext(ShellContext);
