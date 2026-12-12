// Entry point for the dsanimal node self-check: re-exports only
// what check_dsanimal3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSANIMAL_ENABLED,
  DS_ANIMAL_HEIGHT,
  DS_ANIMAL_ASPECT,
  DS_ZOMBIE_ASPECT,
  dsZombieDirFor,
} from '../src/renderer3d/dsanimal3d';
