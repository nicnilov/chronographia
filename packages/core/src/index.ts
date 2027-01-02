// Relative imports use ".ts", so Node can run these sources directly through type stripping (as
// the dev server does). tsc rewrites them to ".js" when it builds dist.
export { createTimeline } from "./timeline.ts";
export type { Timeline, TimelineOptions } from "./timeline.ts";
export type { CardRenderer, CardRenderInput } from "./card.ts";
export type { ZoomBounds } from "./visible-range.ts";
export type {
  DataSource,
  ThreadRequest,
  ThreadSelection,
  ThreadWindow,
  TimeRange,
} from "./data-source.ts";
export { placementTime } from "./placement.ts";
export type { HistoricalDate, Item, Milestones } from "./item.ts";
export type { Relation } from "./relation.ts";
