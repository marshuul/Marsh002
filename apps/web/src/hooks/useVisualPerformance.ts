import { useSyncExternalStore } from "react";
import {
  getVisualPerformance,
  SERVER_VISUAL_PERFORMANCE,
  subscribeVisualPerformance,
} from "../lib/visualPerformance";

const getServerSnapshot = () => SERVER_VISUAL_PERFORMANCE;

export function useVisualPerformance() {
  return useSyncExternalStore(subscribeVisualPerformance, getVisualPerformance, getServerSnapshot);
}
