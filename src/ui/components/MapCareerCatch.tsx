import { Component, type ReactNode } from "react";
import { ChunkLoadError } from "../chunkLoad";

interface MapCareerCatchProps {
  readonly children: ReactNode;
  /** The map career's code could not be loaded: back to the first screen, every save left as it is. */
  readonly onUnloaded: () => void;
}

/**
 * Catches the map career's chunk failing to load, and nothing else: an error the running screen throws (a rule that
 * failed) is thrown on to the app's crash screen, as before.
 */
export class MapCareerCatch extends Component<MapCareerCatchProps, { error: unknown }> {
  constructor(props: MapCareerCatchProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: unknown): { error: unknown } {
    return { error };
  }

  componentDidCatch(error: unknown): void {
    if (!(error instanceof ChunkLoadError)) return;
    console.warn("[map] The map career could not be loaded; back to the first screen, the saves kept.", error.cause);
    this.props.onUnloaded();
  }

  render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    // Anything but the chunk is the app's crash screen's to show.
    if (!(error instanceof ChunkLoadError)) throw error;
    return null;
  }
}
