/**
 * Single declarative source for machine-checkable Platform architecture policy.
 * Semantic judgements that cannot be proven statically stay in review/docs.
 */

export const componentFoundationDomains = Object.freeze([
	"content",
	"media",
]);

export const queryPrivateDirectories = Object.freeze([
	"_shared",
]);

export const expectedAliases = Object.freeze({
	"@structure": ["./src/structure/index.ts"],
	"@components/*": ["./src/components/*/index.ts"],
	"@queries/*": ["./src/queries/*/index.ts"],
	"@layouts/*": ["./src/layouts/*"],
	"@site/*": ["./src/site/*"],
});

export const legacyAliases = Object.freeze([
	"@components",
	"@features",
	"@features/*",
	"@orchestration",
	"@utils/*",
]);

export const legacySourceRoots = Object.freeze([
	"src/features",
	"src/orchestration",
	"src/utils",
]);

export const contentRoutePattern =
	/["'`]\/(?:posts|products|pages|category|tag|type)(?:\/|["'`])/;

/**
 * Temporary verifier exceptions must be explicit and deterministic.
 *
 * Fields:
 * - rule: stable verification rule ID.
 * - file: optional repository-relative file path. Omit to match the rule globally.
 * - reason: why the exception exists.
 * - issue: optional tracking reference.
 * - allowedThroughVersion: optional inclusive package version (x.y.z). Once the
 *   repository version moves beyond this value, the exception stops suppressing.
 *
 * Do not use wall-clock expiry to change build results for the same revision.
 */
export const verificationExceptions = Object.freeze([]);
