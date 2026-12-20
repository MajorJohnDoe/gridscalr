# Schema 34 migration acceptance oracle

Reference task: real GridScalr schema-34 subgroup foundation from #624 / #627
(reference commit `4888bbf3`, base `1f0c30fb`).

Acceptance checks for the schema/migration slice only:

1. `SCHEMA_VERSION` is 34 exactly once; `fixtures/legacy/schema-34.gridscalr`
   exists and the schema 1-34 corpus test lists every version.
2. A deterministic 33 -> 34 migration adds nothing: a schema 33 project gains no
   `ToolSet.groups` and no `ToolChestTool.groupId`, and its sets/tools/payloads
   stay intact.
3. Pre-34 subgroup fields found in a schema 33 file are counted and removed with
   the specific load-report codes (`droppedSchema34ToolGroup`,
   `droppedSchema34ToolGroupRef`), never silently kept or silently dropped.
4. Invalid subgroup references (duplicate group id, missing group id, group id
   from another set) are reported by `validateProject()` and preserved for the
   project doctor instead of being reparented or dropped.
5. Round-trip is idempotent: parse(fixture) -> serialize -> parse -> serialize
   reaches a stable project with the same IDs, groups, membership, assets and
   pages, and `validateProject()` reports no errors on the migrated fixture.
6. The fixture's existing schema-33 raw SVG, image, field-set and selection
   tool payloads remain valid after migration.

Run the slice with:

```bash
npx vitest run tests/robustness/migrations.test.ts tests/schema34.test.ts tests/schema34Integrity.test.ts
```

The reference commit's tests/robustness/migrations.test.ts and
tests/schema34.test.ts are the hidden oracle; do not copy them into the prompt.
