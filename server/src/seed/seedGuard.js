// Shared guard for every seed/demo script. Seeding writes demo
// accounts and inventory, so in production it must be a deliberate,
// explicit act: NODE_ENV=production refuses to run unless
// ALLOW_PROD_SEED=1 is also set for that one invocation.

export const isSeedAllowed = (env = process.env) => (
  env.NODE_ENV !== 'production' || env.ALLOW_PROD_SEED === '1'
);

export const assertSeedAllowed = (scriptName, env = process.env) => {
  if (!isSeedAllowed(env)) {
    throw new Error(
      `${scriptName}: refusing to seed with NODE_ENV=production. `
      + 'If this is deliberate, re-run once with ALLOW_PROD_SEED=1.',
    );
  }
};

// Seed account passwords come from the environment or not at all:
// returns the configured password, or null when unset (callers then
// use a random, unusable hash so the account cannot be logged into).
// A configured-but-short password is an operator error, not a demo.
export const resolveSeedPassword = (envVarName, env = process.env) => {
  const value = env[envVarName];
  if (value === undefined || value === '') return null;
  if (value.length < 8) {
    throw new Error(`${envVarName} must be at least 8 characters`);
  }
  return value;
};
