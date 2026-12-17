/** Nav-map route and telemetry commands. The list and overview kinds only read the map. */
export type RouteCommand =
  | {
      readonly kind:
        | 'save_route'
        | 'load_route'
        | 'clear_route'
        | 'undo'
        | 'route_list'
        | 'chart'
        | 'systems'
        | 'nav'
        | 'next_hops'
        | 'lanes'
        | 'new_course';
    }
  | { readonly kind: 'select' | 'deselect' | 'info'; readonly systemId: string };
