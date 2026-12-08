// Barricade / prop definitions. w = size along local X, d = size along local Z (forward).
export const PROPS = {
  police_car: { id: 'police_car', label: 'Police Car', w: 2.0, d: 4.6, hp: 750, movable: true, drivable: true, haulSpeed: 2.1 },
  police_van: { id: 'police_van', label: 'Police Van', w: 2.2, d: 5.4, hp: 950, movable: true, drivable: true, haulSpeed: 1.9 },
  car: { id: 'car', label: 'Abandoned Car', w: 2.0, d: 4.4, hp: 620, movable: true, haulSpeed: 0.55 },
  dumpster: { id: 'dumpster', label: 'Dumpster', w: 2.6, d: 1.6, hp: 480, movable: true, haulSpeed: 0.75 },
  road_barrier: { id: 'road_barrier', label: 'Road Barrier', w: 3.4, d: 0.7, hp: 340, movable: true, buildable: true, haulSpeed: 0.9, buildTime: 2.5 },
  sandbags: { id: 'sandbags', label: 'Sandbag Wall', w: 3.6, d: 1.0, hp: 750, movable: false },
  bus: { id: 'bus', label: 'Crashed Tram', w: 2.6, d: 11, hp: 2500, movable: false },
  // military barricades (engineers build "concrete" with kits; the rest are pre-placed)
  concrete: { id: 'concrete', label: 'Concrete Barrier', w: 3.4, d: 0.9, hp: 900, movable: false, buildable: true, buildTime: 3.2 },
  hedgehog: { id: 'hedgehog', label: 'Anti-zombie Hedgehogs', w: 3.6, d: 1.4, hp: 1100, movable: false },
  container: { id: 'container', label: 'Shipping Container', w: 2.5, d: 6.1, hp: 1800, movable: false },
  wreck: { id: 'wreck', label: 'Wreck', w: 3, d: 6, hp: 1600, movable: false },
  checkpoint: { id: 'checkpoint', label: 'Checkpoint Barrier', w: 6, d: 1.2, hp: 1300, movable: false },
  gap: { id: 'gap', label: 'Collapsed Span', w: 10, d: 15, hp: 99999, movable: false },
  log_pile: { id: 'log_pile', label: 'Log Barricade', w: 3.6, d: 1.2, hp: 700, movable: false },
};
