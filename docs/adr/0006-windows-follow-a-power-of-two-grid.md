# Windows follow a power-of-two grid aligned from 1970

The library loads a Thread window by window as the viewer pans and zooms. It cuts time into windows whose length is the shortest power of two milliseconds that is at least a quarter of the visible duration, aligned to multiples of that length from 1970-01-01T00:00:00Z (before 1970 too) and clipped to the time bounds. It asks only for the stretches of those windows it has not asked for before, merging neighbouring stretches into one request. A fixed grid means a drag asks for a new window only when the visible range reaches one, not on every pointer move. Using a power of two means any window lies wholly inside one window at every zoom further out, never straddling two. The quarter means a few windows cover the view, so a short pan asks for a window-sized stretch, not a whole view again.

## Considered Options

- **Ask for the exact visible range on every pan or zoom.** This is simplest, but each pointer move sends a request for a range that overlaps the previous one almost entirely, and no two requests ever share bounds that a cache could key on.
- **Calendar windows (days, months, years, chosen by zoom).** Their bounds would read well in the log, but months and years vary in length, the bounds depend on a time zone, and the sample data spans centuries, which needs its own ladder of units. The power-of-two grid is plain arithmetic on milliseconds with no calendar at all.
- **Windows as long as the visible range.** This gives fewer requests, but a pan by a fraction of the view often reaches a whole new window and asks for a full view's worth of Items.

## Consequences

- Window bounds are rarely round in calendar terms, e.g. `1917-09-27T06:09:18.336Z` in the dev server's request log. That is expected.
- The Data Source contract still takes any window. Hosts must not assume requests are aligned to the grid or that each covers exactly one window, because merged and partial stretches are requested as one.
- Caching and dropping distant windows (#21) can key on grid windows, but only once requests are snapped to whole windows rather than merged stretches.
