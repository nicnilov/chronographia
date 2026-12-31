// Relative imports use ".js": core is compiled by tsc (nodenext), which resolves them to the .ts sources.
export { createTimeline } from "./timeline.js";
export type { Timeline, TimelineOptions } from "./timeline.js";
export type { ZoomBounds } from "./visible-range.js";
export type {
  DataSource,
  ThreadRequest,
  ThreadSelection,
  ThreadWindow,
  TimeRange,
} from "./data-source.js";
export type { HistoricalDate, Item, Milestones } from "./item.js";
