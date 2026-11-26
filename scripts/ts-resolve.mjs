// Lets the self-check scripts import src/*.ts modules that use extensionless relative imports (Vite style).
// Usage: node --import ./scripts/ts-resolve.mjs scripts/check_delta_world.ts
import { register } from 'node:module';

const hook = `
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(specifier + '.ts', context);
    throw err;
  }
}`;
register('data:text/javascript,' + encodeURIComponent(hook));
