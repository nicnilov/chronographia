# Build the timeline from scratch rather than on an existing library

Chronographia's defining features are **Relations** between **Items**, **Lineages** shown as separate **Threads**, and **Historical Dates** with precision and uncertainty. No existing timeline library supports these, and the parts the libraries do provide (a zoomable time axis, stacking, clustering) are the comparatively easy parts. So we write our own core and renderer. We borrow ideas from vis-timeline where they help, such as its algorithm for choosing axis tick steps; its MIT/Apache-2.0 licence allows that with attribution.

## Considered Options

These were checked in December 2026.

- **Use vis-timeline directly, or put our own core on top of it.** It is maintained and open source, and has a good zoomable axis and generic clustering. But:
  - It has no Relations of its own. The only option is a third-party plugin by one author that reads private internals and ignores clusters.
  - Vertical placement can't be controlled directly.
  - Its moment.js time handling can't express date precision. Its maintainer has refused sub-millisecond time.
  - It is DOM-only, and reportedly breaks down at about 5,000 items.

  An adapter over it would leak, because its stacking and clustering would dictate behaviour.
- **HistropediaJS.** It is the closest in purpose: canvas rendering, BC and deep-time dates, image cards and density filtering. But its licence is proprietary, it is free only for non-commercial use, and it forbids redistribution. That is incompatible with an MIT-licensed library.
- **TimelineJS, timelines-chart, react-chrono and similar.** These have no item-to-item relations, and some are tied to one framework or to slide-style storytelling.
- **Gantt libraries such as frappe-gantt, DHTMLX Gantt or SVAR.** They have dependency arrows, but they put each task in its own row, are built for project scheduling, and have no historical date model.
