// Production deployment is deliberately not available through a casual pnpm command.
// The root wrangler configuration currently mixes production and staging bindings.
console.error('Production deployment blocked: verify and separate root wrangler DB/R2/Vectorize bindings before production release.');
process.exit(1);
