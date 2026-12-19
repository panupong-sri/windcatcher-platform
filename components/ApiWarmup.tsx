"use client";

import { useEffect } from "react";
import { warmUpApi } from "@/lib/apiClient";

/** The API unloads when idle, so load it again as soon as the app opens. */
export function ApiWarmup() {
  useEffect(() => warmUpApi(), []);
  return null;
}
