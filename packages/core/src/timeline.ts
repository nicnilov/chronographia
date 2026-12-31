export interface TimelineOptions {
  /** The element the Timeline mounts into. */
  container: HTMLElement;
}

export interface Timeline {
  /** Removes the Timeline from its container. */
  destroy(): void;
}

export function createTimeline(options: TimelineOptions): Timeline {
  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  options.container.append(root);

  return {
    destroy() {
      root.remove();
    },
  };
}
