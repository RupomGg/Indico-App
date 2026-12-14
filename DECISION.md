# DECISION.md: what changed, and why

Every portion of work adds one entry here (rules in `INSTRUCTION.md` §3). Nothing is edited out
of this file afterwards; a correction is a new entry that refers to the old one.

Three kinds of id:
- **C-###** a change entry: one per portion, or one per fix.
- **D-##** a decision between options. The full reasoning lives in `docs/decisions.md`; entries
  here only reference it. D-01 to D-13 already exist.
- **O-###** an open item: something noticed but not done yet, with the portion that will do it.

## Entry template

```
### C-### · P?.? · short title · YYYY-MM-DD
Type: feature | fix | chore | docs
Decisions: D-## (or none)
Files:
- New: path: its job
- Changed: path: what changed; why; what depends on it
- Deleted: path: why; what replaces it
Gate: G1 to G12, each pass/fail with the log file name
Mutations (G9): what was broken, which test caught it
Open items: raised O-###, closed O-###
Commit: the one-line message given to the owner
```

---

## Change log

### C-001 · P0.1 · Toolchain, interface, maths, test helpers · 2026-09-29
Type: feature
Decisions: D-01 to D-12 (pre-existing)
Files:
- New: `contracts/foundry.toml`: Solidity 0.8.26, optimizer 200, `via_ir`, fuzz profiles default
  10,000 / ci 100,000 / deep 5,000,000, invariant runs 256 depth 128, deep invariant 10,000 / 256.
- New: `contracts/remappings.txt`, `.gitmodules`: `forge-std` v1.16.2 and OpenZeppelin v5.7.0 as
  pinned submodules.
- New: `contracts/src/interfaces/IIndicoLedger.sol`: every function, event and custom error of
  the ledger, no implementation. The contract between blockchain and backend.
- New: `contracts/src/lib/Math.sol`: `ceilDiv` (written as `(a - 1) / b + 1` so it cannot
  overflow) and `mulDivDown` (512-bit product, named `MathOverflow` instead of a panic).
- New: `contracts/src/lib/Constants.sol`: `BPS`, `LTV_BPS`, `TERM`.
- New: `contracts/test/helpers/MockUSDC.sol`: 6-decimal token with four switchable faults:
  blacklist, fee on transfer, return false, re-entrant callback.
- New: `contracts/test/helpers/Fixture.sol`, `StateSnapshot.sol`, `Actors.sol`, `Matrix.sol`:
  shared setup, before/after state capture, the participant/loan/pool states, and a
  snapshot-and-revert cross-product runner.
- New: `contracts/test/helpers/Helpers.t.sol`: self-checks for the four faults and for the matrix
  runner visiting every cell exactly once.
- New: `contracts/test/unit/Math.t.sol`: 40 tests, one per partition row plus 9 fuzz properties
  at 100,000 runs.
- New: `contracts/test/unit/Smoke.t.sol`: fails until `IndicoLedger.sol` exists, by design.
- New: `.github/workflows/ci.yml`, `.github/workflows/deep.yml`: gate on every push, deep fuzz
  nightly.
- New: `contracts/.gas-snapshot`, `README.md`, `.gitattributes`, `contracts/.gitignore`.
Gate: 48 of 48 tests pass with the ledger-dependent files skipped; `Math.sol` 100% lines (9/9)
and 100% branches (4/4). CI not yet verified green (see O-001).

### C-002 · P0.1 · Corrections before the contract is written · 2026-09-29
Type: fix
Decisions: D-13 (new)
Files:
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: constructor documented as
  `(usdc, admin, guardian)`; `Loan` gains `uint16 extensionCount`; `LoanExtended` carries it;
  `CollateralLocked` emitted by `requestLoan`; `CollateralReleased` carries the loan id; new errors
  `ZeroAddress`, `InsufficientShares`, `WrongTermsHash`, `ExtensionWindowNotOpen`,
  `DivisionByZero`, `MathOverflow`. Depends on it: `Fixture.sol`, `StateSnapshot.sol`, the event
  catalogue, the backend indexer.
- Changed: `contracts/src/lib/Constants.sol`: `EXTENSION_WINDOW = 30 days`, so extensions are at
  least 60 days apart and `uint16 extensionCount` can never overflow (D-13).
- Changed: `contracts/test/helpers/Fixture.sol`, `StateSnapshot.sol`: new constructor and the
  wider `loans()` tuple.
- Changed: `contracts/test/helpers/Actors.sol`: the lent-with-default pool state moves the clock
  into the extension window before extending.
- Changed: event catalogue to 0.2.0; `LoanExtended` topic
  `0x6027ac324f6ff123cb9bfc9e065eb096f60966de89c9fc91f466a101ceb27185`, confirmed by two
  independent computations.
Gate: 48 of 48 tests pass; helpers compile against a constructor-only stub.

### C-003 · chore · Repository history reset · 2026-09-29
Type: chore
Files: none changed in content.
- The original root commit `bd065e3` and tag `interface-v0.1.0` were removed when the repository
  was re-initialised; `interface-v0.2.0` was never created. All work is now in root commit
  `9c15bbf`, pushed to `origin/main`. See O-003.
- `.gitignore` keeps local working notes, specs and prompts out of the repository.

### C-004 · P0.2 · CI skip step for Phase 0 · 2026-10-01
Type: chore
Files:
- Changed: `.github/workflows/ci.yml`, `.github/workflows/deep.yml`: a step that removes the four
  ledger-dependent test files while `contracts/src/IndicoLedger.sol` does not exist. Edited
  locally, not yet pushed. Reviewed as part of P0.2.

### C-005 · docs · Build plan adopted · 2026-10-01
Type: docs
Files:
- New: `INSTRUCTION.md`: portions, the 12-line gate, logging rules.
- New: `DECISION.md`: this file.
- Changed: local spec wording and working notes (not pushed).

### C-006 · P0.2 · Three CI fixes pushed before this log existed · 2026-10-01
Type: fix
Decisions: D-14 (new)
Correction to C-004: its skip step is no longer "not yet pushed". It was pushed in `89e7445`.
Files, by commit:
- `89e7445` "bug fix : cli fix". Changed: `.github/workflows/ci.yml`, `.github/workflows/deep.yml`:
  the Phase-0 skip step from C-004. Result: build and tests went green; the run failed at step 6.
- `9cfe4ba` "ci: regenerate gas snapshot on forge 1.8.3 and pin toolchain version".
  - Changed: `.github/workflows/ci.yml`, `.github/workflows/deep.yml`: `version: stable` became
    `version: v1.8.3`. Root cause of the step-6 failure: `stable` had moved to Forge 1.8.3, which
    measures gas differently from the Forge that wrote the snapshot (every test off by a
    constant, for example +2,500 or +7,000). No code had changed. See D-14.
  - Changed: `contracts/.gas-snapshot`: rebuilt from the gas that Forge 1.8.3 reported in CI run
    36805629184, same 39 tests. Depends on it: CI step 6, gate G8.
  - Result: step 6 green; the run failed at step 7.
- `fc909f2` "ci: scope slither to project sources, triage intentional unused-return in mulDivDown".
  - Changed: `.github/workflows/ci.yml`: Slither gets `--filter-paths "lib/"`. Its three medium
    findings in `lib/` were `incorrect-exp` and `divide-before-multiply` in OpenZeppelin
    `Math.mulDiv`, which uses XOR and division on purpose in audited code. No detector is
    switched off for project code.
  - Changed: `contracts/src/lib/Math.sol`: `// slither-disable-next-line unused-return` on the
    `mul512` call in `mulDivDown`, with the reason in the comment above it. Triage: `mul512`
    returns `(high, low)`; only `high` is needed, because the result fits in 256 bits exactly
    when `high < d`. Ignoring `low` is correct. Comment only, bytecode logic unchanged.
  - Result: CI run 36807503732 green.
Gate: not run under INSTRUCTION.md at the time; covered by the P0.2 gate in C-007.

### C-007 · P0.2 · CI repair · 2026-10-01
Type: chore
Decisions: D-14
Files:
- Changed: `.github/workflows/ci.yml`:
  - Step 4 (invariants) runs only when `contracts/test/invariant/` has files
    (`hashFiles(...) != ''`), so it starts on its own in P2.1. Before this, it ran against no
    tests and passed without checking anything.
  - Slither is installed with `actions/setup-python@v6` (Python 3.12) and pinned
    `slither-analyzer==0.11.6`, instead of plain `pip` on the runner's system Python, which is
    refused on externally-managed images. Scope widened from `lib/` to `(lib|test|script)/`,
    so it scans `src/` only.
  - Comment above step 6 records the one command that regenerates `.gas-snapshot`:
    `FOUNDRY_PROFILE=default forge snapshot --no-match-test testFuzz`, the same profile and
    filter as the check. Fuzz tests are excluded because their gas varies with input.
  - Depends on it: every push, gate G10.
- Unchanged, checked: `.github/workflows/deep.yml`: triggers are only `schedule` and
  `workflow_dispatch`, never push; pinned to v1.8.3.
- Unchanged, checked: submodules pinned by commit: `forge-std` `bf647bd` = v1.16.2,
  `openzeppelin-contracts` `cab1993` = v5.7.0 (matches the v5.7.0 tag on the upstream remote).
  CI checks them out with `submodules: recursive`.
- Unchanged, checked: the Phase-0 skip step keys on `hashFiles('contracts/src/IndicoLedger.sol')`,
  so it stops running the moment that file exists (P1.1 manual check).
- Local toolchain (not in the repo): Forge 1.5.1 replaced by 1.8.3 from the official
  `foundry_v1.8.3_win32_amd64.zip`, SHA-256 `e4d7302f...8946304` matching the release's
  `.sha256`. Old binaries kept in `~/.foundry/bin-1.5.1-backup`. `~/.foundry/bin` added to the
  user PATH. See D-14.
- Local gate note: CI deletes the four Phase-0 files; locally the same files are excluded with
  `--skip Smoke.t.sol Fixture.sol Actors.sol StateSnapshot.sol`. Same 48 tests, same gas.
Gate (logs in `docs/gate-logs/P0.2/`, Forge 1.8.3):
- G1 pass, `G1.log`: 48 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 9/9, branches 4/4.
- G3 pass, `G3.log`: `forge fmt --check` exit 0 on 1.8.3, no formatting change from the upgrade.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 48 passed each.
- G6 pass, `G6.log`: three runs, 48 passed each.
- G7 pass, `G7.log`: `ci` profile, 48 passed, fuzz at 100,000 runs. The nine `Math.t.sol`
  properties pin 100,000 inline (`forge-config: default.fuzz.runs`), so G1 runs them at
  100,000 too.
- G8 pass, `G8.log`: largest artifact `MockUSDC` 4,091 B runtime (no ledger yet); snapshot
  check 39 passed, no diff.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes, then red/green branch run.
- G11 pending: owner's red/green check.
- G12: this entry.
Mutations (G9), each one breaks a CI rule; `.gas-snapshot` restored and confirmed
byte-identical by SHA-256:
- M1 gas check without `--no-match-test testFuzz`: exit 1, "No matching snapshot entry" for the
  fuzz tests. Caught.
- M2 one snapshot entry set to 8,800 against a real 9,873 (over 10%): exit 1,
  `Diff in "MathTest::test_mulDivDown_zeroFactor()"`. Caught.
- M3 Slither without the path filter: OpenZeppelin `incorrect-exp` and `divide-before-multiply`
  return, non-zero exit (with the CI flags it exits 0). Caught.
- M4 Phase-0 skip removed: compile error, `Fixture.sol` imports the missing
  `src/IndicoLedger.sol`. Caught.
Open items: closed O-001, closed O-004 (`gh auth status`: signed in as RupomGg, scopes include
`repo` and `workflow`). O-005 stays open until a fresh terminal shows `forge Version: 1.8.3`.
Raised O-012.
Commit: ci: install slither via setup-python scoped to src, skip invariant step until it exists, pin forge 1.8.3 (P0.2)

### C-008 · P0.2 · CI gate lines G10 and G11 · 2026-10-01
Type: chore
Files: none changed. Completes the two lines C-007 left pending.
- G11 pass: throwaway branch `ci-red-check`. Run 36810436144 on `1d62169` red at step 3,
  `[FAIL: deliberate failure, CI must go red] test_ciTurnsRed()`, the other 48 tests passing.
  Run 36810574636 on `0687a8d` (the test removed) green: step 4 skipped with no
  `test/invariant/`, Slither installed through `setup-python` as 0.11.6, step 7 green.
  Branch deleted locally and on `origin`.
- Process note: `1d62169` also carried the P0.2 `ci.yml` change, because it was staged before
  the branch was cut. The red/green check therefore ran against the new workflow. The test file
  was removed with a new commit instead of `git revert`, which would have undone `ci.yml` too.
  Only `ci.yml` was taken from the branch onto `main`; `CiRedCheck.t.sol` has no history on
  `main`.
- G10 pass, `G10.log`: run 36810874922 on `59332a7` green; steps 1 to 3 and 5 to 7 pass,
  step 4 skipped as designed.
Open items: O-005 still open until a fresh terminal shows `forge Version: 1.8.3`.
Commit: docs: record P0.2 CI gate results

### C-009 · chore · Forge on PATH · 2026-10-01
Type: chore
Files: none changed.
- A fresh PowerShell, with PATH rebuilt from the machine and user registry values only,
  resolves `forge` to `C:\Users\Radwan\.foundry\bin\forge.exe` and prints
  `forge Version: 1.8.3` (commit `cae51ad`). Closes O-005.
- Open-items table: O-001 and O-004 marked closed by C-007, O-005 by this entry.
Commit: docs: close O-005, forge 1.8.3 on PATH

### C-010 · P0.3 · Loan matrix to 180 cells · 2026-10-01
Type: feature
Decisions: D-13 (existing), none new
Files:
- Changed: `contracts/test/helpers/Matrix.sol`: new `LOAN_TIMES = 5`, `_loanDims()`
  (4 states x 3 actions x 3 callers x 5 times = 180), `_loanTimeAt(uint256 t, uint64 dueDate)`
  returning the five moments `dueDate - EXTENSION_WINDOW - 1`, `dueDate - EXTENSION_WINDOW`,
  `dueDate - EXTENSION_WINDOW / 2`, `dueDate`, `dueDate + 1`; named errors
  `LoanTimeOutOfRange(t)` and `DueDateBeforeWindow(dueDate)`; usage comment updated. Why: the
  loan matrix now has one shared definition of its time axis instead of each test choosing its
  own moments. Depends on it: `Actors.sol` (inherits `Matrix`), `Helpers.t.sol`, and the
  P1.11 loan matrix.
  - Overflow: `_loanTimeAt` returns `uint256` and widens `dueDate` before adding, so
    `dueDate + 1` cannot overflow; at `dueDate = type(uint64).max` it returns exactly `2**64`.
  - Underflow: a `dueDate <= EXTENSION_WINDOW` has no moment before its window, so it is a named
    revert, never an arithmetic panic. When both inputs are invalid, the index is checked first.
- Changed: `contracts/test/helpers/Helpers.t.sol`: the cross-product self-check uses `_loanDims()`
  and expects 180 cells, each visited once (was `_dims(4, 3, 3, 3)`, 108). New partition table
  for `_loanTimeAt` as a comment, plus 10 unit tests (`test_loanDims_is4x3x3x5`, the five exact
  points at a typical due date, the smallest valid due date, `uint64` max, index 5, index
  `uint256` max, due date 0, due date exactly the window, both invalid) and 3 fuzz properties
  (exact and strictly increasing for every valid due date; named revert for every due date inside
  the window; named revert for every out-of-range index).
- Changed: `docs/input-testing.md` section 2.1 (local, not pushed): 144 cells became 180, with a
  table of the five time points and a pointer to `_loanTimeAt` and `_loanDims`.
- Changed: `contracts/.gas-snapshot`: regenerated with
  `FOUNDRY_PROFILE=default forge snapshot --no-match-test testFuzz`. Only `HelpersTest` lines
  changed; every `MathTest` value is identical (diff in `G8.log`):
  - `test_crossProduct_everyCellOnceFromCleanState` 7,571,574 to 10,048,005 (+32.7%). Over the
    10% line, explained: the loan self-check now visits 180 cells, not 108.
  - The seven `test_mock_*` lines each rose by 0.03% to 0.18% (for example 216,575 to 216,773).
    No mock code changed; the test contract has ten more functions, so its function dispatch
    costs slightly more.
  - Ten new lines for the new unit tests. Fuzz tests are excluded by the command.
  - The file no longer ends with a newline, because `forge snapshot` does not write one. C-006's
    hand-built copy had one.
- Placement: the helper lives in `Matrix.sol`, not `Actors.sol`. `Actors.sol` imports the
  ledger, so it is excluded from every build until `src/IndicoLedger.sol` exists (the Phase-0
  skip). A helper there could not be compiled or tested in this portion. `Matrix.sol` does not
  depend on the ledger. Cost: `_loanDims()` writes the state count as the literal `4` because
  `LOAN_STATES` is in `Actors.sol`. See O-013.
Gate (logs in `docs/gate-logs/P0.3/`, Forge 1.8.3):
- G1 pass, `G1.log`: 60 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 9/9, branches 4/4 (nothing under `src/` changed).
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 60 passed each.
- G6 pass, `G6.log`: three runs, 60 passed each.
- G7 pass, `G7.log`: `ci` profile, 60 passed.
- G8 pass, `G8.log`: largest artifact `MockUSDC` 4,091 B runtime; snapshot check 48 passed, no
  diff after regeneration; the diff against the committed snapshot is in the same log.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `Matrix.sol`, restored byte-identical by SHA-256 after each:
- M1 `t >= LOAN_TIMES` to `t > LOAN_TIMES`: `test_loanTime_indexPastEnd_reverts`,
  `test_loanTime_bothInvalid_indexCheckedFirst` and the out-of-range fuzz fail. Caught.
- M2 early-dueDate check deleted: `test_loanTime_dueDateZero_reverts` fails with
  `panic: arithmetic underflow or overflow (0x11)`, plus two more. Caught.
- M3 `dueDate <= EXTENSION_WINDOW` to `<`: `test_loanTime_dueDateExactlyWindow_reverts` and the
  inside-window fuzz fail. Caught.
- M4 time axis back to four points: `loan: 144 != 180` and `times: 4 != 5`. Caught.
- M5 `afterDue` without `+ 1`: `afterDue: 1707776000 != 1707776001` and three more. Caught.
Open items: raised O-013.
Commit: test: loan matrix time axis to five points, 180 cells, with named reverts at both ends (P0.3)

### C-011 · P0.3 · CI gate line G10 · 2026-10-01
Type: chore
Files: none changed. Completes the line C-010 left pending.
- G10 pass, `G10.log`: run 36812233212 on `c5c1dbd` green; steps 1 to 3 and 5 to 7 pass,
  step 4 skipped as designed. The regenerated `.gas-snapshot` passes the CI gas check on the
  runner, so local and CI measure the same gas on Forge 1.8.3 (D-14).
Commit: docs: record P0.3 CI gate result

### C-012 · P1.1 · Test helpers that first compiled with the ledger · 2026-10-01
Type: fix
Decisions: none
Root causes and fixes, found when `src/IndicoLedger.sol` made the Phase-0 files compile:
- `Fixture.setUp()` called `setTermsHash`, the approvals and `signTerms` (P1.2, P1.3), so
  every test built on it, `Smoke.t.sol` included, would revert in P1.1. With the CI skip step
  gone, CI would have gone red. Fix: split it.
- `Actors` inherits both `StateSnapshot` and `Fixture`, which after the split both reach
  `setUp`; the compiler requires an explicit override (error 6480).
- `Fixture._default` saved the clock with `block.timestamp` before `vm.warp`; under `via_ir`
  that read can be reused after the warp, so the clock would be restored wrongly. Found by the
  Forge 1.8.3 linter (`environment-read-across-mutation`).
Files:
- Changed: `contracts/test/helpers/Fixture.sol`: new `FixtureBase` (deploy, the six named actors
  funded with `FUND` and the ledger approved, `_addActor`, `_pause`), using only the constructor.
  `Fixture is FixtureBase` keeps the onboarding (terms hash, approvals, signatures) and every
  other helper, unchanged. `_default` now reads `vm.getBlockTimestamp()`. Depends on it: every
  test file.
- Changed: `contracts/test/helpers/StateSnapshot.sol`: inherits `FixtureBase` instead of
  `Fixture`, since it only reads state. Depends on it: `Actors.sol`, the P1.1 unit tests.
- Changed: `contracts/test/helpers/Actors.sol`: `is StateSnapshot, Fixture, Matrix`, with
  `setUp() override(FixtureBase, Fixture)` calling `super.setUp()`, so it still gets full
  onboarding. Compiles in P1.1; nothing runs it until P1.3.
- Changed: `contracts/test/unit/Smoke.t.sol`: inherits `FixtureBase`; its one assertion is
  unchanged. Comment updated: it passes from P1.1.
- New: `contracts/test/helpers/Fixture.t.sol`: the split's own test, 4 tests. `FixtureBase`
  deploys on the mock, tracks exactly the six named actors in order, funds each with `FUND` and
  an unlimited allowance, and onboards nobody (terms hash zero, no approval, no signature).
- Test for `_default` moved to P1.11, because it needs `liquidate` (O-021).
Gate: covered by the P1.1 gate in C-013.
Commit: part of the P1.1 commit.

### C-013 · P1.1 · Constructor, roles, pause · 2026-10-01
Type: feature
Decisions: D-15, D-16, D-17, D-18 (new)
Files:
- New: `contracts/src/IndicoLedger.sol`: `AccessControl` and `Pausable`; `ADMIN_ROLE` and
  `GUARDIAN_ROLE`; the full contract-spec section 4 state, public, nothing reading or writing it
  (D-17), six scalars with a lint suppression (D-18); constructor reverting `ZeroAddress`
  (any argument), then `UsdcNotAContract`, `UsdcDecimalsUnreadable`, `UsdcWrongDecimals`
  (D-16), granting `DEFAULT_ADMIN_ROLE` and `ADMIN_ROLE` to `admin_` and `GUARDIAN_ROLE` to
  `guardian_`, `admin_ == guardian_` allowed (D-15); `pause` and `unpause`, guardian only. Does
  not inherit `IIndicoLedger` yet (O-014). Depends on it: every test, and the CI skip step,
  which stops running now that the file exists.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: errors `UsdcNotAContract(address)`,
  `UsdcDecimalsUnreadable(address)`, `UsdcWrongDecimals(uint256)`; constructor comment. Depends
  on it: the backend error map (P1.13), `docs/contract-spec.md` sections 6.0 and 8 (updated
  locally).
- Changed: `contracts/src/lib/Constants.sol`: `USDC_DECIMALS = 6`.
- New: `contracts/test/unit/Constructor.t.sol`: partition table for all three arguments, 24
  tests. Zero address per argument and all three; EOA, precompile, the ledger's own future
  address; decimals 0, 5, 7, 18, 256 and a fuzz over every value but 6; `decimals()` that
  reverts, does not exist, returns nothing, or burns all its gas; exactly three `RoleGranted`
  events with exact topics; exact role holders over ten addresses; role ids and role admins;
  admin equal to guardian; every caller x every state-changing function that exists moves no
  USDC.
- New: `contracts/test/unit/Pause.t.sol`: caller x state table, 11 tests. Guardian pauses and
  unpauses with exact events and nothing else changed; `EnforcedPause` and `ExpectedPause`;
  ten non-guardians x both functions x both states get `AccessControlUnauthorizedAccount`
  with state unchanged; revoked and newly granted guardian; fuzz over random callers; the
  2 x 2 pause matrix (IT 2.3) for these two functions.
- Changed: `INSTRUCTION.md`: P1.13 corner case, `grep -rn "forge-lint: disable" src/` returns
  nothing.
- Changed: `contracts/.gas-snapshot`: 38 new lines (Constructor 23, Pause 10, FixtureBase 4,
  Smoke 1). Every existing line unchanged, compared with HEAD; diff in `G8.log`.
- Changed (local, not pushed): `docs/decisions.md` D-15 to D-18; `docs/contract-spec.md` 6.0, 8.
Found on re-reading (INSTRUCTION 1.4): a token whose `decimals()` burns all forwarded gas.
`staticcall` keeps 1/64, so the call fails and the constructor reverts
`UsdcDecimalsUnreadable`; the trace shows `OutOfGas` then the named revert. Now a test.
Slither (CI flags, local 0.11.6): exit 0. Findings on `src/`: `constable-states` on the same six
scalars (optimization), `low-level-calls` on the `decimals()` read (informational, deliberate,
D-16), `naming-convention` on the role getters (informational, pre-existing).
Gate (logs in `docs/gate-logs/P1.1/`, Forge 1.8.3, no Phase-0 skip):
- G1 pass, `G1.log`: 100 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 26/26, branches 8/8.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0, lint included.
- G5 pass, `G5.log`: seeds 1 and 2, 100 passed each.
- G6 pass, `G6.log`: three runs, 100 passed each.
- G7 pass, `G7.log`: `ci` profile, 100 passed.
- G8 pass, `G8.log`: `IndicoLedger` 2,415 B runtime, 22,161 B margin; snapshot check 86 passed.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes.
- G11 pending: owner sees `Smoke.t.sol` pass and the CI Phase-0 skip step not run.
- G12: this entry and C-012.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 `usdc_` zero check dropped: `UsdcNotAContract(0x0) != ZeroAddress()`. Caught.
- M2 has-code check deleted: an EOA gives `UsdcDecimalsUnreadable`, not `UsdcNotAContract`. Caught.
- M3 `!= 6` to `> 6`: decimals 0 and 5 deploy. Caught.
- M4 `!ok ||` dropped: a reverting `decimals()` has its revert data decoded as a number. Caught.
- M5 guardian role granted to `admin_`: `test_guardianPauses` gets `AccessControlUnauthorizedAccount`. Caught.
- M6 `DEFAULT_ADMIN_ROLE` not granted: two events instead of three, role sweep fails. Caught.
- M7 `onlyRole` removed from `pause`: non-guardians pause. Caught.
- M8 `unpause` calls `_pause`: `EnforcedPause`. Caught.
Moved, not dropped: the participant-matrix `pause` column (IT 2.2) to P1.3, because building the
nine participants needs approvals and `signTerms` (O-022); the `_default` test to P1.11 (O-021).
Open items: raised O-014 to O-023.
Commit: feat: IndicoLedger constructor with USDC checks, roles and guardian pause; split test fixture (P1.1)

### C-014 · P1.1 · CI gate lines G10 and G11 · 2026-10-01
Type: chore
Files: none changed. Completes the lines C-013 left pending.
- G10 pass, `G10.log`: run 36815631589 on `b4b2bff` green. Steps 1 to 3 and 5 to 7 pass,
  step 4 skipped as designed, 100 tests passed in CI.
- G11 pass: in the same run `[PASS] test_usdcIsTheMock()` from `test/unit/Smoke.t.sol`, and the
  step "Phase 0 only, drop test files that need src/IndicoLedger.sol until it exists" shows
  `skipped`. It will stay skipped from now on; O-023 deletes it.
Commit: docs: record P1.1 CI gate results

### C-015 · P1.1 reopened · Top admin role behind AccessControlDefaultAdminRules · 2026-10-01
Type: feature
Decisions: D-19 (new, decided: switch, 3-day delay)
Reopens P1.1 (INSTRUCTION 1.3): a change to a signed-off portion, so the full P1.1 gate ran again.
Files:
- Changed: `contracts/src/IndicoLedger.sol`: inherits `AccessControlDefaultAdminRules` instead
  of `AccessControl`. `DEFAULT_ADMIN_ROLE` has one holder, moves only by
  `beginDefaultAdminTransfer` then `acceptDefaultAdminTransfer` by the new address after 3 days,
  and cannot be granted, revoked or renounced in one call. The constructor's checks moved into a
  private `_checkedAdmin(usdc_, admin_, guardian_)` that returns `admin_` into the base
  constructor's arguments, so they run before OpenZeppelin's own zero check: a zero argument
  still reverts the ledger's `ZeroAddress`, never `AccessControlInvalidDefaultAdmin(0)`. The base
  constructor now grants `DEFAULT_ADMIN_ROLE`; the body grants `ADMIN_ROLE` and `GUARDIAN_ROLE`.
  Depends on it: every test; the event catalogue; the deployment runbook (P3.1).
- Changed: `contracts/src/lib/Constants.sol`: `ADMIN_TRANSFER_DELAY = 3 days` (`uint48`).
- New: `contracts/test/unit/DefaultAdmin.t.sol`: partition table, 16 tests, calling the new
  functions through OpenZeppelin's `IAccessControlDefaultAdminRules`, `IAccessControl` and
  `IERC5313` on `address(ledger)`, so the file compiled before the switch and each test failed on
  its own at runtime (16 failed, 100 passed, confirmed before the code change). Covers: single
  holder and 3-day delay after deploy; begin schedules exactly `now + 3 days` with the event;
  accept at the schedule exactly reverts `AccessControlEnforcedDefaultAdminDelay(schedule)`, one
  second later moves only the top role (`ADMIN_ROLE` stays with the old address); accept by eight
  wrong addresses and with nothing pending reverts `AccessControlInvalidDefaultAdmin(caller)`;
  cancel clears the pending transfer and accept then fails; begin by anyone else, including an
  `ADMIN_ROLE` holder, reverts; one-call grant and revoke revert
  `AccessControlEnforcedDefaultAdminRules`; renounce without a schedule reverts; renounce after a
  scheduled transfer to zero is the only way to lose the role; delay change scheduled and rolled
  back with exact events; delay change by a non-default-admin reverts; transfer works while
  paused. Every revert asserts the state snapshot unchanged.
- Changed: `contracts/test/unit/Constructor.t.sol`: the "no caller can move USDC" sweep gains the
  five new state-changing functions (begin, cancel, accept, change delay, rollback); its own
  comment says to extend it as functions are added. No assertion changed.
- Unchanged, checked: `test_deploy_emitsExactlyThreeRoleGrants` still sees exactly three
  `RoleGranted` events in the same order (`DEFAULT_ADMIN_ROLE` now from the base constructor,
  then `ADMIN_ROLE`, `GUARDIAN_ROLE`), with no edit. The three zero-argument tests
  (`test_usdcZero_reverts`, `test_adminZero_reverts`, `test_guardianZero_reverts`) and
  `test_allZero_revertsZeroAddress` still get the ledger's `ZeroAddress` with no edit.
- Changed: `contracts/.gas-snapshot`: 16 new `DefaultAdminTest` lines; 20 existing lines changed;
  every `HelpersTest` and `MathTest` line unchanged. Over 10%: only
  `test_noCallerCanMoveUsdc_throughAnyFunction` 51,924,547 to 91,394,843 (+76.0%), because the
  sweep now makes 12 calls per caller instead of 7, each with a full state snapshot. The other
  19 rose by 0.15% to 1.81%: the ledger has more functions, so dispatch and the per-test
  deployment cost slightly more. Diff in `G8.log`.
- Changed: `INSTRUCTION.md` P3.1: the Safe signers are told in writing that moving the top admin
  role takes two steps and 3 days, and that a `DefaultAdminTransferScheduled` they did not start
  means act immediately.
- Changed (local, not pushed): `docs/decisions.md` D-19 marked decided; `docs/event-catalogue.md`
  gains a "Top admin transfer" section with `DefaultAdminTransferScheduled`,
  `DefaultAdminTransferCanceled`, `DefaultAdminDelayChangeScheduled`,
  `DefaultAdminDelayChangeCanceled` and their full topic0 values, each confirmed by two
  independent computations (`cast keccak` and Python keccak), and notes that an accepted transfer
  shows as `RoleRevoked(0x00, old)` then `RoleGranted(0x00, new)`.
Size: `IndicoLedger` runtime 2,415 B to 4,517 B (+2,102 B), margin 20,059 B.
Slither (CI flags): exit 0, the same 9 findings as C-013; `low-level-calls` now points at
`_checkedAdmin`.
Gate (logs in `docs/gate-logs/P1.1/`, rerun in full, Forge 1.8.3):
- G1 pass, `G1.log`: 116 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 28/28, branches 8/8.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 116 passed each.
- G6 pass, `G6.log`: three runs, 116 passed each.
- G7 pass, `G7.log`: `ci` profile, 116 passed.
- G8 pass, `G8.log`: `IndicoLedger` 4,517 B runtime; snapshot check 102 passed.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes.
- G11: covered by C-014; no new manual check.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 to M5, M7, M8 as in C-013, patterns updated to the new code. All caught.
- M6 `_checkedAdmin` returns `guardian_`, so the top role goes to the guardian: role sweep and
  every transfer test fail. Caught.
- M9 the checks moved after the base constructor (`admin_` passed straight in, `_checkedAdmin`
  called in the body): `test_adminZero_reverts` and `test_allZero_revertsZeroAddress` fail with
  `AccessControlInvalidDefaultAdmin(0x0) != ZeroAddress()`. Caught.
- M10 delay 3 days to 0: `test_deploy_singleDefaultAdmin_threeDayDelay_nothingPending`
  (`0 != 259200`) and `test_begin_schedulesExactlyThreeDaysOut` (`expected=259201, got=1`). Caught.
A first G9 attempt did not run: the script had lost its `mutate` function ("command not
found"), so no mutation was applied; `IndicoLedger.sol` was confirmed identical to its backup
before the rerun.
Open items: none raised.
Commit: feat: top admin role behind AccessControlDefaultAdminRules with a 3-day two-step transfer (P1.1 reopen)

### C-016 · P1.1 reopened · CI gate line G10 · 2026-10-01
Type: chore
Files: none changed. Completes the line C-015 left pending.
- G10 pass, `G10.log`: run 36817863845 on `26f46e0` green. Steps 1 to 3 and 5 to 7 pass; step 4
  and the Phase-0 skip step skipped as designed.
Commit: docs: record P1.1 reopen CI gate result

### C-017 · P1.2 · Membership and terms hash · 2026-10-01
Type: feature
Decisions: D-20, D-21, D-22, D-23, D-24 (new)
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `setTermsHash(newHash)`: `ADMIN_ROLE`; zero reverts `ZeroTermsHash` (D-21); repeats allowed
    and emit (D-20); emits `TermsHashSet`.
  - `setUserApproved(user, approved)` and `setMerchantApproved(m, approved)`: `ADMIN_ROLE`;
    shared private `_admit`: zero reverts `ZeroAddress`; on approval only, the ledger or USDC
    address reverts `InvalidParticipant` (D-23), and an address first approved in the other role
    reverts `ParticipantRoleConflict` (D-22); the first approval records `participantRole`, a
    revoke never does. Repeats allowed and emit (D-20). Emit `UserApprovalSet` /
    `MerchantApprovalSet`.
  - None of the three is `whenNotPaused` (D-24).
  - New state `participantRole` (D-22), added to the D-17 layout.
  - Removed the `uninitialized-state` suppression on `termsHash`, now written (D-18, O-015).
    Five suppressions remain.
  Depends on it: `Fixture`'s onboarding helpers (`_approveUser`, `_approveMerchantAndSign`,
  `_revokeUser`, `_revokeMerchant`) now work; `signTerms` (P1.3) reads `termsHash`.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: errors `ZeroTermsHash()`,
  `ParticipantRoleConflict(address)`, `InvalidParticipant(address)`; view
  `participantRole(address) returns (uint8)`; comments on the three setters. Depends on it: the
  backend error map and indexer (P1.13).
- Changed: `contracts/src/lib/Constants.sol`: `ROLE_NONE = 0`, `ROLE_USER = 1`,
  `ROLE_MERCHANT = 2`.
- Changed: `contracts/test/helpers/StateSnapshot.sol`: records `participantRole` per actor and
  compares it in `_assertUnchanged`, so every revert test also proves no role was written.
- New: `contracts/test/unit/Membership.t.sol`: partition tables for `setTermsHash` and both
  setters, 31 tests. Zero, typical, max, same twice, changed hash, fuzz over non-zero hashes;
  zero address for both setters and both values; ledger and USDC refused on approval, allowed
  on revoke with role unchanged; fresh approval sets flag, role and exactly one event; revoke of
  a never-approved address leaves the role at none; approve twice and revoke twice emit both
  times; revoke keeps the role. D-22 as approved: approve as user, revoke, re-approve as user
  succeeds; approve as user, revoke, approve as merchant reverts `ParticipantRoleConflict`
  (and the merchant mirror); active user cannot become merchant and vice versa; revoking the
  other role on an address that never had it is allowed and never sets the role; fuzz over any
  address that the first approval fixes the role. Eight non-admins x both setters x both values,
  and non-admins on `setTermsHash`, revert with state unchanged; a second `ADMIN_ROLE` holder
  works; all three work while paused.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix (IT 2.3) from 2 x 2 to 5 x 2, with
  the three setters shown as "works while paused" (D-24).
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains the three setters
  (15 calls per caller).
- Changed: `contracts/.gas-snapshot`: 29 new `MembershipTest` lines; 33 changed; none removed;
  `HelpersTest` and `MathTest` unchanged. Over 10%, all explained by tests, not the ledger:
  every test that takes a `StateSnapshot` rose about 40,000 gas per snapshot because the snapshot
  now reads `participantRole` for six actors (for example `test_guardianPauses` 780,739 to
  861,058, two snapshots); `test_pauseMatrix_everyCell` +183.7% (10 cells instead of 4);
  `test_noCallerCanMoveUsdc_throughAnyFunction` +39.4% (15 calls per caller instead of 12, plus
  the larger snapshot). Ledger call costs moved by dispatch only (for example
  `test_begin_schedulesExactlyThreeDaysOut` +198 gas, +0.28%). Diff in `G8.log`.
- Changed (local, not pushed): `docs/decisions.md` D-20 to D-24; `docs/contract-spec.md`
  section 4 (`participantRole`), section 6 (the three setters are not `whenNotPaused`), 6.1
  (the rules), 8 (three errors).
Size: `IndicoLedger` runtime 4,517 B to 5,440 B (+923 B), margin 19,136 B.
Slither (CI flags): exit 0, 8 findings, one fewer than C-015: `termsHash` left
`constable-states`, which now lists the five still-unwritten scalars.
Gate (logs in `docs/gate-logs/P1.2/`, Forge 1.8.3):
- G1 pass, `G1.log`: 147 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 48/48, branches 15/15.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 147 passed each.
- G6 pass, `G6.log`: three runs, 147 passed each.
- G7 pass, `G7.log`: `ci` profile, 147 passed.
- G8 pass, `G8.log`: `IndicoLedger` 5,440 B runtime; snapshot check 131 passed.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 zero terms hash accepted: `test_setTermsHash_zero_reverts`. Caught.
- M2 zero-address check removed: `test_checkOrder_zeroBeforeEverything`. Caught.
- M3 the ledger accepted as a participant: `test_approveLedgerOrUsdc_reverts`. Caught.
- M4 role conflict check removed: the role fuzz and the four conflict tests. Caught.
- M5 a revoke runs the approval checks: `InvalidParticipant` on revoking the ledger. Caught.
- M6 `setUserApproved` writes the merchant flag: `user approval untouched`. Caught.
- M7 `MerchantApprovalSet` not emitted: `test_approvalEmitsNothingElse` `0 != 1`. Caught.
- M8 `setTermsHash` blocked while paused: `EnforcedPause()`. Caught.
- M9 `setUserApproved` open to anyone: `test_setters_nonAdmins_revert`. Caught.
- M10 every first approval records the user role: role fuzz `1 != 2`. Caught.
Open items: closed O-015 (suppression on `termsHash` deleted in this gate); raised O-024
(backend admin screen warns that a role is permanent).
Commit: feat: setTermsHash, setUserApproved, setMerchantApproved with permanent participant roles, working while paused (P1.2)

### C-018 · P1.2 · CI gate line G10 · 2026-10-01
Type: chore
Files: none changed. Completes the line C-017 left pending.
- G10 pass, `G10.log`: run 36832278687 on `d85f73d` green. Steps 1 to 3 and 5 to 7 pass; step 4
  and the Phase-0 skip step skipped as designed.
Commit: docs: record P1.2 CI gate result

### C-019 · P1.3 · signTerms, and the first participant-matrix columns · 2026-10-01
Type: feature
Decisions: D-25, D-26 (new)
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `signTerms(acceptedHash)`, `whenNotPaused`, no
  approval check (contract-spec 6.2). Reverts in order `EnforcedPause`, `TermsNotSet`,
  `WrongTermsHash` (`acceptedHash != termsHash`), `AlreadySigned` (caller already signed the
  current version). Sets `termsSigned`, records `signedTermsHash`, emits
  `TermsSigned(caller, hash, block.timestamp)`; the timestamp is a record only (D-26). New state
  `signedTermsHash` (D-25), added to the D-17 layout. Depends on it: `Fixture`'s onboarding,
  which now runs; the `TermsNotSigned` gates from P1.4 on.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: view
  `signedTermsHash(address) returns (bytes32)`; `signTerms` comment with the check order and D-25.
- Changed: `contracts/test/helpers/StateSnapshot.sol`: records `signedTermsHash` per actor.
- New: `contracts/test/unit/SignTerms.t.sol`: partition table, 19 tests. Not set (zero and
  non-zero); current hash signs, records the version, exact event with a warped timestamp,
  nothing else emitted; anyone may sign without approval (fresh address, user, merchant, admin,
  guardian) and signing approves nobody; zero, other, max and fuzzed wrong hashes; stale hash
  after a change, for a signer and a non-signer; second signature of the same version; fuzz over
  callers, once then `AlreadySigned`; a hash change keeps the old signature and its version; a
  newer version can be signed and emits again; as required, the admin setting an old hash again:
  a user whose last signature is that hash gets `AlreadySigned`, a user who signed only the
  newer one can sign it again; paused for a signer and a non-signer; check order.
- New: `contracts/test/unit/ParticipantMatrix.t.sol`: the participant matrix (IT 2.2), 3 of 13
  columns (`signTerms`, `setUserApproved`, `pause`), 27 cells with an expected-outcome table, and
  a self-check that `Actors._participant` builds each of the nine states as named (flags, role,
  access-control roles). Closes O-022.
- Changed: `contracts/test/helpers/Fixture.t.sol`: new `FixtureTest`, 5 tests, for the onboarding
  `Fixture` that first runs here: terms hash, alice and bob approved users who signed, both
  merchants approved merchants who signed, admin and guardian not onboarded, six funded actors.
  `Fixture` and `Actors` passed first time; no fix needed.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `signTerms` (16 calls
  per caller). Found missing while reviewing the snapshot diff, added before the gate.
- Changed: `contracts/.gas-snapshot`: 24 new lines (SignTerms 17, Fixture 5, ParticipantMatrix 2);
  63 changed; none removed; `HelpersTest` and `MathTest` unchanged. Over 10%: only
  `test_noCallerCanMoveUsdc_throughAnyFunction` 127,369,014 to 149,318,405 (+17.2%), 16 calls per
  caller instead of 15 with a larger snapshot. The rest rose up to 9.5%, all snapshot-heavy tests:
  each `StateSnapshot` now also reads `signedTermsHash` for six actors, about 39,000 gas per
  snapshot. Diff in `G8.log`.
- Changed (local, not pushed): `docs/decisions.md` D-25, D-26; `docs/contract-spec.md` section 4
  (`signedTermsHash`) and 6.2 (versions, check order, timestamp as record);
  `docs/event-catalogue.md`: `TermsSigned` can be emitted more than once per address, one per
  version signed, so the indexer keeps every version and never overwrites on the first;
  `CLAUDE.md`: "`block.timestamp` may be emitted in an event as a record; it is never used in a
  condition except loan deadlines" (D-26).
Size: `IndicoLedger` runtime 5,440 B to 5,719 B (+279 B), margin 18,857 B.
Slither (CI flags): exit 0, 8 findings, unchanged from C-017.
Gate (logs in `docs/gate-logs/P1.3/`, Forge 1.8.3):
- G1 pass, `G1.log`: 173 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 56/56, branches 18/18.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 173 passed each.
- G6 pass, `G6.log`: three runs, 173 passed each.
- G7 pass, `G7.log`: `ci` profile, 173 passed.
- G8 pass, `G8.log`: `IndicoLedger` 5,719 B runtime; snapshot check 155 passed.
- G9 pass, `G9.log`: see Mutations.
- G10 pending: owner pushes.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 `TermsNotSet` check removed: `WrongTermsHash() != TermsNotSet()`. Caught.
- M2 `WrongTermsHash` check removed: wrong-hash fuzz signs. Caught.
- M3 `AlreadySigned` check removed: the participant matrix. Caught.
- M4 one signature per address ever (the spec's `bool`, no D-25):
  `test_newVersion_canBeSigned_recordsAndEmitsAgain` gets `AlreadySigned()`. Caught.
- M5 works while paused: `AlreadySigned() != EnforcedPause()`. Caught.
- M6 version not recorded: `signedTermsHash` zero. Caught.
- M7 `termsSigned` not set: the participant matrix `signed`. Caught.
- M8 event time 0: `expected=1800000000, got=0`. Caught.
- M9 `AlreadySigned` checked before `WrongTermsHash`: `test_order_wrongHashBeforeAlreadySigned`. Caught.
- M10 `WrongTermsHash` only for zero, so a stale hash is accepted: wrong-hash fuzz. Caught.
Open items: closed O-022; raised O-025 (participant matrix 27 of 117 cells, all 13 columns by
P1.13, each portion adds its own at its gate).
Commit: feat: signTerms with per-address terms version, and the first participant-matrix columns (P1.3)

### C-020 · P1.3 · CI gate line G10 · 2026-10-01
Type: chore
Files: none changed. Completes the line C-019 left pending.
- G10 pass, `G10.log`: run 36835961990 on `04b3c1b` green. Steps 1 to 3 and 5 to 7 pass; step 4
  and the Phase-0 skip step skipped as designed. The run registered a few minutes after the push.
- Noted, not part of this gate: the scheduled Deep fuzz run 36833476286 on `a16c2b8` (P1.2 plus
  docs) was still in progress when this was written; its result is recorded when it finishes.
Commit: docs: record P1.3 CI gate result

### C-021 · P1.2 reopened · Deep fuzz run 36833476286 failed · 2026-10-01
Type: fix (result recorded; fix pending owner approval)
Result of the scheduled Deep fuzz run noted in C-020: run 36833476286 on `a16c2b8`
(5,000,000 fuzz runs), **failed**, 146 passed, 1 failed:
`[FAIL: vm.assume rejected too many inputs (65536 allowed)]
testFuzz_firstApprovalFixesRole(address,bool) (runs: 591248)` in `test/unit/Membership.t.sol`.
No counterexample: the contract did not break a property. The test stopped because its
`vm.assume(a != 0 && a != ledger && a != usdc)` threw away more than Forge's limit of 65,536
inputs. Forge's fuzzer deliberately feeds addresses it finds in contract state, and the ledger
and USDC addresses are among them, so about 11% of inputs were rejected. At the default 10,000
runs and the `ci` 100,000 runs that stays under the limit; at 5,000,000 it does not.
Reopens P1.2, the portion that wrote the test. Six other fuzz tests use the same
`vm.assume` pattern on values the fuzzer favours and are exposed to the same failure at 5,000,000
runs: `Constructor.t.sol:180`, `Membership.t.sol:146`, `Pause.t.sol:125-126`,
`SignTerms.t.sol:132` and `:156`.
Fix: see the entry that follows this one, once approved.

### C-022 · P1.2 reopened · Fuzz tests remap instead of discarding input · 2026-10-03
Type: fix
Decisions: none (process rules added to INSTRUCTION.md)
Root cause (C-021): fuzz tests discarded input with `vm.assume` on values Forge's fuzzer
deliberately favours (addresses and constants it finds in state). At 5,000,000 runs the rejects
pass Forge's limit of 65,536 and the test stops. No property of the contract was broken.
Confirmed again by the next nightly, run 36979982138 on `9249add` (P1.3, fix not yet pushed):
the same test, `vm.assume rejected too many inputs (runs: 587534)`, 172 other tests passing.
Fix, every caller (INSTRUCTION 1.3): no test discards input any more. Each excluded value is
remapped to a valid one, so every run tests something. No assertion or property changed.
Files:
- Changed: `contracts/test/helpers/Fixture.sol`: `FixtureBase._remapForgeAddress(a)` returns one
  ordinary address for Forge's own three (the cheatcode VM, console, the CREATE2 deployer) and
  every other address unchanged.
- Changed: `contracts/test/helpers/Fixture.t.sol`: two tests for it: the three are remapped and
  five ordinary addresses (zero, alice, ledger, USDC, `address(1)`) are not; a fuzz that the
  result is never a Forge address and is unchanged for any other.
- Changed: `contracts/test/unit/Constructor.t.sol`: `testFuzz_decimalsNotSix_alwaysNamedRevert`,
  `d == 6` becomes `7`.
- Changed: `contracts/test/unit/Membership.t.sol`: `testFuzz_setTermsHash_anyNonZero_stored`, a
  zero hash becomes `keccak256("remapped-zero")`; `testFuzz_firstApprovalFixesRole`, zero, the
  ledger or USDC becomes `makeAddr("remapped")`.
- Changed: `contracts/test/unit/Pause.t.sol`: `testFuzz_randomCaller_cannotPause`, a Forge address
  is remapped, then the guardian becomes `makeAddr("remapped-not-guardian")`.
- Changed: `contracts/test/unit/SignTerms.t.sol`: `testFuzz_anyHashButCurrent_revertsWrongTermsHash`,
  the current hash becomes the other one; `testFuzz_anyCaller_signsOnce_thenAlreadySigned`, a
  Forge address is remapped.
- Changed: `INSTRUCTION.md` 1.2: every session starts by checking the latest Deep fuzz run, and a
  red one reopens the portion it ran on before any new work (the gap: P1.2 was signed off before
  its nightly deep run finished); fuzz tests never discard input, they remap or `bound`. Gate
  table: new line G13, `grep -rn "vm.assume\|assumeNot" test/` returns nothing; an exception needs
  its own decision entry.
- Changed: `contracts/.gas-snapshot`: one new line,
  `FixtureBaseTest:test_remapForgeAddress_remapsExactlyTheThree`; the four other `FixtureBaseTest`
  lines rose 0.02% to 0.44% (the test contract has more functions); nothing else changed.
- Changed (local, not pushed): `prompts/RUNBOOK.md` session opener starts by checking the latest
  Deep fuzz run.
Proof, local, at the deep profile (`docs/gate-logs/P1.2/deep-local.log`):
`FOUNDRY_PROFILE=deep forge test` on the six fixed tests and the new remap fuzz,
**5,000,000 runs each, 7 passed, 0 failed**, exit 0, 5,794 s. That includes
`testFuzz_firstApprovalFixesRole`, the test that failed on CI.
Gate (logs in `docs/gate-logs/P1.2/`, rerun in full after crash recovery, Forge 1.8.3):
- G1 pass, `G1.log`: 175 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 56/56, branches 18/18.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 175 passed each.
- G6 pass, `G6.log`: three runs, 175 passed each.
- G7 pass, `G7.log`: `ci` profile, 175 passed.
- G8 pass, `G8.log`: `IndicoLedger` 5,719 B runtime (unchanged, nothing under `src/` touched);
  snapshot check 156 passed.
- G9 pass, `G9.log`: the P1.2 mutations M1 to M10 rerun on `IndicoLedger.sol`, all caught,
  restored byte-identical by SHA-256 after each.
- G13 pass, `G13.log`: the grep returns nothing (exit 1). Negative check: a planted
  `test/unit/G13Probe.t.sol` containing `vm.assume` is found (exit 0), then removed.
- G10 pending: owner pushes.
- Deep fuzz on CI pending: after the push, `deep.yml` is triggered by hand; the run that failed
  is the run that has to go green, and its result is recorded in the next entry.
- G12: this entry.
Crash recovery: the session running the first gate attempt ended mid-G2. Before the rerun:
`IndicoLedger.sol` matched its mutation backup by SHA-256, no probe file was left, no project file
was blank or zero-filled, `forge clean`. That attempt had already deleted two local logs kept from
before the reopen, `G10-d85f73d.log` and `G9-before-reopen.log`, because the script's
`rm -f G*.log` matched their new names; their results stand in C-017 and C-018. The script now
deletes only `G1` to `G9` and `G13`.
Open items: none raised.
Commit: test: fuzz tests remap excluded values instead of discarding them, G13 gate check (P1.2 reopen)

### C-023 · P1.2 reopened · CI and Deep fuzz green · 2026-10-03
Type: chore
Files: none changed. Completes the lines C-022 left pending.
- G10 pass, `G10.log`: CI run 37090198074 on `4fabf1f` green. Steps 1 to 3 and 5 to 7 pass;
  step 4 and the Phase-0 skip step skipped as designed. The commit subject reached GitHub as
  " fuzz tests remap excluded values ..." without the `test:` prefix given in C-022; cosmetic.
- Deep fuzz pass, `deep-ci.log`: run 37090561580 on `4fabf1f`, triggered by hand
  (`gh workflow run deep.yml`), **175 passed, 0 failed, 0 skipped** at 5,000,000 runs, 6,635 s.
  All seven tests changed in C-022 at 5,000,000 runs, including
  `testFuzz_firstApprovalFixesRole`, the test that failed in runs 36833476286 and 36979982138.
  This is the first green Deep fuzz run in the project; it covers P1.2 and P1.3, whose code it
  ran on.
Commit: docs: record P1.2 reopen CI and Deep fuzz results

### C-024 · P1.4 · registerAsset and the shared mint · 2026-10-03
Type: feature
Decisions: D-27, D-28, D-29, D-30 (new)
Session start (INSTRUCTION 1.2): latest Deep fuzz run 37090561580 green (C-023), so P1.4 began.
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `registerAsset(docHash, assetType, value)`, `whenNotPaused`. Reverts in order
    `NotApprovedUser`, `TermsNotSigned` (any signed version counts, D-25), `ZeroAmount`,
    `ZeroDocHash` (D-28), `InvalidAssetType` above 5 (D-29), `AssetAlreadyRegistered`, then
    `CreditCapExceeded` from the mint. Marks the hash, emits `AssetRegistered`, mints.
  - Private `_mint(account, amount, reason)`: the only way credit enters circulation; refuses a
    mint that would push one account above `CREDIT_CAP = 2^128 - 1`, computing `room` first so it
    cannot overflow for any `amount` (D-27); updates `credit` and `totalCredit`; emits
    `CreditMinted(account, amount, reason)`. For an asset, `reason` is the `docHash`, linking a
    mint to its asset, never a loan to a document (D-12). `adminIssueCredit` (P1.5) will use it.
  - Removed the `uninitialized-state` suppression on `totalCredit`, now written (D-18, O-016).
    Four remain: `poolCredit`, `totalShares`, `totalLent`, `nextLoanId`.
  - Added the D-30 suppression above `approvedUser[user] = approved;` in `setUserApproved`, with
    a reason comment: `registerAsset` is the first gate on `approvedUser`, and Forge 1.8.3's
    `missing-events-access-control` lint cannot match the `UserApprovalSet` event to a mapping
    write. `approvedMerchant` gets none yet (D-30: only when a portion triggers it).
  Depends on it: P1.5 (`adminIssueCredit` uses `_mint`), loans (credit is what they lock).
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: errors `ZeroDocHash()`,
  `InvalidAssetType(uint8)`, `CreditCapExceeded(uint256 requested, uint256 room)`; the
  `registerAsset` comment with the check order and `reason = docHash`.
- Changed: `contracts/src/lib/Constants.sol`: `CREDIT_CAP = type(uint128).max`,
  `MAX_ASSET_TYPE = 5`.
- New: `contracts/test/unit/RegisterAsset.t.sol`: partition tables for value, docHash, assetType
  and caller, 31 tests. Exact mint, hash marked, exactly two events with exact arguments; one wei;
  max hash; several assets sum into one balance and `totalCredit` equals the sum; signed only an
  older terms version is enough (D-25); fuzz over value and hash within the cap. Value: zero;
  exactly the cap; cap plus one; `uint256` max (named revert, no panic); exactly the room left;
  room plus one; a full account; fuzz over every value above the room. As required (D-27): one
  user at the cap does not stop another, and `totalCredit` then exceeds `2^128`. docHash: zero;
  again by the same user and by another. assetType: all 256 `uint8` values, 0 to 5 registered and
  emitted as given, 6 to 255 `InvalidAssetType(t)` (IT 2.5). Caller: six non-users, approved but
  unsigned, revoked, paused. Check order: seven pairwise tests. Every revert asserts the full
  snapshot unchanged.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `registerAsset` column (O-025), 4 of
  13 columns, 36 of 117 cells: only `ApprovedAndSigned` registers; `ApprovedNotSigned` gets
  `TermsNotSigned`; the other seven get `NotApprovedUser`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 6 x 2 with `registerAsset`
  (unpaused succeeds, paused `EnforcedPause`); that row onboards alice before pausing.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `registerAsset`
  (17 calls per caller).
- Changed: `contracts/.gas-snapshot`: 29 new `RegisterAssetTest` lines; 63 changed; none
  removed; `HelpersTest` and `MathTest` unchanged. Over 10%, both matrices that grew:
  `test_participantMatrix_everyCell` 30,609,045 to 41,351,100 (+35.1%, 36 cells instead of 27)
  and `test_pauseMatrix_everyCell` 9,700,883 to 12,078,413 (+24.5%, 12 cells instead of 10, the
  new row onboarding a user). All others +0.01% to +6.62%. Diff in `G8.log`.
- Changed (local, not pushed): `docs/decisions.md` D-27 to D-30;
  `docs/lint-probes/missing-events-access-control/` (the D-30 probe and its 1.8.3 result).
Found on re-reading (INSTRUCTION 1.4): `_mint`'s `CREDIT_CAP - credit[account]` would underflow
for an account already above the cap, which only a merchant can be (D-27). Unreachable in P1.4,
which mints only to users; moved to P1.5 with its test (O-027), not dropped.
Size: `IndicoLedger` runtime 5,719 B to 6,188 B (+469 B), margin 18,388 B.
Slither (CI flags): exit 0, 7 findings, one fewer than C-022: `totalCredit` left
`constable-states`.
Gate (logs in `docs/gate-logs/P1.4/`, Forge 1.8.3):
- G1 pass, `G1.log`: 206 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 72/72, branches 25/25.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0, after the D-30 suppression.
- G5 pass, `G5.log`: seeds 1 and 2, 206 passed each.
- G6 pass, `G6.log`: three runs, 206 passed each.
- G7 pass, `G7.log`: `ci` profile, 206 passed.
- G8 pass, `G8.log`: `IndicoLedger` 6,188 B runtime; snapshot check 185 passed.
- G9 pass, `G9.log`: see Mutations.
- G13 pass, `G13.log`: grep finds nothing; the planted probe is found, then removed.
- G10 pending: owner pushes. Deep fuzz on this code: the next run after the push.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 approved-user check removed: participant matrix `TermsNotSigned() != NotApprovedUser()`. Caught.
- M2 terms check removed: participant matrix. Caught.
- M3 zero value accepted: `ZeroDocHash() != ZeroAmount()`. Caught.
- M4 zero hash accepted: `test_docHash_zero_revertsZeroDocHash`. Caught.
- M5 type 5 rejected: `InvalidAssetType(5)` in the 256-value loop. Caught.
- M6 duplicate hash accepted: `test_docHash_againByOtherUser_reverts`. Caught.
- M7 hash not marked: participant matrix. Caught.
- M8 exact room rejected: `CreditCapExceeded` at exactly the cap. Caught.
- M9 `totalCredit` not increased: `total: 0 != 1000000000`. Caught.
- M10 mint reason zero: `CreditMinted param mismatch at reason`. Caught.
- M11 works while paused: pause matrix. Caught.
- M12 cap on the total, not the account (the design D-27 rejected):
  `test_oneUserAtCap_doesNotStopAnother` gets `CreditCapExceeded(2^128 - 1, 0)`. Caught.
Open items: closed O-016; O-025 now 36 of 117 cells; raised O-026 (re-run the D-30 probe on
any Forge upgrade) and O-027 (`_mint` above-cap underflow, for P1.5).
Commit: feat: registerAsset with per-account credit cap, six asset types, shared mint (P1.4)

### C-025 · P1.4 · CI gate line G10 · 2026-10-03
Type: chore
Files: none changed. Completes the line C-024 left pending.
- Session start (INSTRUCTION 1.2): latest Deep fuzz run 37090561580 on `4fabf1f` green.
- G10 pass, `G10.log`: CI run 37101839327 on `62e45b9` green. Steps 1 to 3 and 5 to 7 pass;
  step 4 and the Phase-0 skip step skipped as designed.
- Deep fuzz on P1.4's code (`62e45b9`): pending. P1.4 is not done until it is green (1.2).
Commit: docs: record P1.4 CI gate result

### C-026 · chore · Nightly Deep fuzz skips unchanged code; P1.5 decisions · 2026-10-03
Type: chore
Decisions: D-31, D-32, D-33 (new)
Why: the repository is private; one full Deep fuzz run is about 115 to 120 Actions minutes, so
running every night would be about 3,600 minutes a month, above the private-repository allowance.
Measured from the job timings of October 1 to 3: CI 20 runs, 70 minutes; Deep fuzz 3 runs,
271 minutes (122, 112, and 37 for the run that stopped early); 341 in total. The account plan and
the official usage figure were not readable: both endpoints need the `user` scope, which the
`gh` login does not have (`gh auth refresh -h github.com -s user`).
Files:
- Changed: `.github/workflows/deep.yml`: `permissions: contents: read, actions: read`; new `check`
  job (`actions/checkout` with `fetch-depth: 0`) that looks up the last green and the last
  finished Deep fuzz run on `main` with `gh api` and runs the gate script; the `deep` job now
  `needs: check` and runs only when it says `run=true`. Steps of the `deep` job unchanged.
- New: `.github/scripts/deep-should-run.sh`: the decision (D-31). Manual dispatch always runs;
  skip and stay green when `contracts/`, `deep.yml` and `.github/scripts/` are unchanged since the
  last green run; skip and fail (stay red) when unchanged since a red run; otherwise run. Called
  with `bash`, so no executable bit is needed; `.gitattributes` keeps it LF.
- New: `.github/scripts/deep-should-run.test.sh`: self-check in a throwaway git repository, 11
  cases, all `ok`: dispatch; no green run yet; unknown sha; unchanged; docs-only change; contracts
  change; red unchanged; red with docs-only change; red then contracts change; workflow change;
  gate-script change.
- Changed: `INSTRUCTION.md` P2.1: new corner case, every user's `credit` is at most `CREDIT_CAP`
  (D-33).
- Changed (local, not pushed): `docs/decisions.md` D-31 to D-33.
Checks before push: the YAML parses (`check`, `deep`; `deep` needs `check`); the two `gh api`
queries run live and return the last green run (`4fabf1f`, success); a dry run of the gate on the
real repository says `run=true` against `4fabf1f` (P1.4 changed `contracts/` since) and
`run=false` with `HEAD` as the green sha.
Proof on CI, pending (two nights, as agreed): one night where the run is skipped because
`contracts/` is unchanged, and one real run after a `contracts/` change. The first night after this
push is a real run (this commit changes `deep.yml`). Recorded in a later entry.
Open items: closed O-027 by D-33 (no guard; reopens if D-22, D-27 or users-only minting changes).
Commit: ci: nightly deep fuzz skips itself when contracts/ is unchanged since the last green or red run

### C-027 · P1.4 done; CI for C-026 · 2026-10-03
Type: chore
Files: none changed.
- Deep fuzz pass, `docs/gate-logs/P1.4/deep-ci.log`: scheduled run 37105728701 on `d397496`
  (P1.4's code, `62e45b9`, plus a docs-only commit), **206 passed, 0 failed, 0 skipped** at
  5,000,000 runs, 6,065 s, including both `RegisterAsset` fuzz tests. P1.4 is done (1.2).
- CI for C-026: run 37108382319 on `dca7318` green. The new `deep.yml` was accepted with no
  workflow-file error; its first run is the next nightly, a full run because `deep.yml` changed.
Commit: docs: record P1.4 Deep fuzz result and C-026 CI

### C-028 · P1.5 · adminIssueCredit, adminDebitCredit · 2026-10-03
Type: feature
Decisions: D-32, D-33 (C-026), D-34 (new)
Session start (INSTRUCTION 1.2): latest Deep fuzz run 37105728701 on `d397496` green (C-027).
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `adminIssueCredit(user, amount, memo)`: `onlyRole(ADMIN_ROLE)`, `whenNotPaused`; then the
    shared `_mint`, so the per-account cap applies (D-27); emits `CreditMinted(user, amount,
    memo)`.
  - `adminDebitCredit(user, amount, memo)`: same guards; reverts
    `InsufficientAvailableCredit(amount, available)` above `credit - lockedCredit`; decreases
    `credit` and `totalCredit`; emits `CreditBurned(user, amount, memo)`.
  - Private `_checkCreditTarget(user, amount)`, shared by both, in `_admit`'s order:
    `ZeroAddress`, then `NotAUser` unless `participantRole` is `ROLE_USER` (approved or revoked,
    D-32), then `ZeroAmount`. Full order: AccessControl, `EnforcedPause`, `ZeroAddress`,
    `NotAUser`, `ZeroAmount`, then the cap or the available-credit check.
  - D-34: `// slither-disable-next-line uninitialized-state` above the `lockedCredit`
    declaration, with a reason comment. Slither reports the finding once per variable at its
    declaration, so the planned per-read-site line had no effect (tried); the one line covers
    every read site, `spend` (P1.6) included.
  Depends on it: the participant and pause matrices; `Fixture._mintCredit` now works; P1.6 and
  P1.8 read available credit the same way.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: error `NotAUser(address)`; the two
  functions' comments with guards and check order.
- New: `contracts/test/unit/AdminCredit.t.sol`: partition tables for user, amount and memo, 32
  tests. Issue: exact mint and event, exactly one event, one wei, zero and max memo emitted as
  given, revoked user, adds to registered credit in one balance, exactly the room, room plus
  one, `uint256` max (named, no panic). Debit: exact burn and event, one event, one wei, exactly
  available to zero, available plus one, `uint256` max, empty balance, revoked user, fuzz within
  and above available. As required: user zero reverts `ZeroAddress` first; never-approved,
  merchant, revoked merchant, the ledger and USDC revert `NotAUser` on both functions (for issue
  to a merchant, the D-33 evidence); approved and revoked users succeed; signed-but-unapproved is
  `NotAUser`, approved-but-unsigned can be issued; debit to zero then issue the full cap again
  succeeds (the cap limits balance, not lifetime issuance); a property fuzz over 24-step
  sequences of issues and debits (valid or not) on three users asserting `totalCredit` equals the
  sum of all balances and every user is at most `CREDIT_CAP` (D-33, ahead of P2.1). Seven
  non-admins on both, paused on both, and four check-order tests. Every revert asserts the full
  snapshot unchanged.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `adminIssueCredit` and
  `adminDebitCredit` columns (O-025), 6 of 13 columns, 54 of 117 cells: only Admin succeeds,
  every other participant is denied `ADMIN_ROLE`. The debit cells mint to bob before the
  snapshot.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 8 x 2 with both functions (unpaused
  succeeds, paused `EnforcedPause`); the debit row issues credit before pausing.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains both functions
  (19 calls per caller).
- Changed: `INSTRUCTION.md`: P1.8 carried-in item names the exact locked-collateral debit test
  (lock everything, a debit of 1 reverts `InsufficientAvailableCredit(1, 0)`, a debit of exactly
  the unlocked part succeeds), moved from P1.5; P1.13 close-out grep now covers both
  `forge-lint: disable` and `slither-disable` in `src/`, with D-30 as the only allowed survivor
  so far.
- Changed: `contracts/.gas-snapshot`: 29 new `AdminCreditTest` lines; 115 changed; none removed;
  `HelpersTest` and `MathTest` unchanged. Over 10%, the three harnesses that grew: the no-USDC
  sweep 159,207,849 to 179,306,245 (+12.6%, 19 calls instead of 17), the participant matrix
  41,351,100 to 63,900,315 (+54.5%, 54 cells instead of 36, debit cells mint first), the pause
  matrix 12,078,413 to 16,955,676 (+40.4%, 16 cells instead of 12). All others +0.02% to
  +0.40%. Diff in `G8.log`.
- Changed (local, not pushed): `docs/decisions.md` D-34.
Slither: with the D-34 line, exit 0, 7 findings (`low-level-calls`, `naming-convention`,
`constable-states`), `slither.log`. Without it, 8 findings including `uninitialized-state`
(high) on `lockedCredit`, so CI step 7 would have failed. **Exit code:** on findings Slither
calls `sys.exit(-1)`; Linux reports 255 (CI run 36807172474, the P0.2 failure), Git Bash on
Windows reports 127 (a bare `sys.exit(-1)` in the same venv also gives 127). The local 127 meant
findings, not "command not found"; Slither ran and printed its results.
Also seen, and pre-existing: `ERROR:ContractSolcParsing: Impossible to generate IR for
Math.mulDivDown`, in every Slither run since P1.3, locally and on CI; raised as O-030.
Size: `IndicoLedger` runtime 6,188 B to 6,598 B (+410 B), margin 17,978 B.
Gate (logs in `docs/gate-logs/P1.5/`, Forge 1.8.3), final run on verified-clean source:
- G1 pass, `G1.log`: 238 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 86/86, branches 29/29.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 238 passed each.
- G6 pass, `G6.log`: three runs, 238 passed each.
- G7 pass, `G7.log`: `ci` profile, 238 passed.
- G8 pass, `G8.log`: `IndicoLedger` 6,598 B runtime; snapshot check 214 passed.
- G9 pass, `G9.log`: see Mutations.
- G13 pass, `G13.log`: grep finds nothing; the planted probe is found, then removed.
- G10 pending: owner pushes. Deep fuzz on this code: the next nightly after the push.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 issue open to anyone: participant matrix. Caught.
- M2 debit works while paused: pause matrix. Caught.
- M3 zero-address check removed: `NotAUser(0x0) != ZeroAddress()`. Caught.
- M4 only merchants refused, never-approved accepted: `test_user_notAUser_bothFunctions`. Caught.
- M5 users refused too: participant matrix `NotAUser(...)`. Caught.
- M6 zero amount accepted: `test_amount_zero_revertsZeroAmount_bothFunctions`. Caught.
- M7 exact available rejected: `InsufficientAvailableCredit(1, 1)`. Caught.
- M8 debit leaves `totalCredit`: `total: 2000000 != 1000000`. Caught.
- M9 debit leaves the balance: `bob: 2000000 != 1000000`. Caught.
- M10 `CreditBurned` memo dropped: `param mismatch at reason`. Caught.
- M11 issue memo dropped: `CreditMinted param mismatch at reason`. Caught.
Incident, the first full gate run (recovered, INSTRUCTION 2 crash rule): the background run that
held G1 to G9 was stopped by the session's background time limit during M10, but its child
process kept running. It left M10 in `IndicoLedger.sol` (found by comparing against the backup,
restored, verified by SHA-256), then went on to apply and restore M11 on its own. A recovery
rerun started inside that window, so its G1 compiled the M11 source and failed
(`CreditMinted param mismatch at reason`), while G2 to G8, built after the restore, passed. No
mutation process was left (`ps`), the source matched its backup, `forge clean`, and the whole
gate ran again: G1 to G8 and G13 in one run, G9 and Slither alone in another. All the results
above are from that final run. The mutation script was also fixed: it refuses to start if a
leftover backup differs from the source (before, it would have copied a still-mutated source
over the good backup), and deletes the backup only after a verified clean finish.
Open items: closed O-027 (C-026); O-025 now 54 of 117 cells; raised O-028 (remove the D-34 line
in P1.8), O-029 (`Math.sol`'s C-006 Slither triage needs its own decision to survive P1.13), and
O-030 (the `mulDivDown` IR error).
Commit: feat: adminIssueCredit and adminDebitCredit, users only, with per-account cap and available-credit debit (P1.5)

### C-029 · P1.5 · CI gate line G10 · 2026-10-03
Type: chore
Files: none changed. Completes the line C-028 left pending.
- Session start (INSTRUCTION 1.2): latest Deep fuzz run 37105728701 on `d397496` green.
- G10 pass, `G10.log`: CI run 37145112275 on `76af755` green. Steps 1 to 3 and 5 to 7 pass,
  step 7 (Slither) with the D-34 line in place; step 4 skipped as designed. The GitHub API
  returned HTTP 504 several times while watching; the run itself was not affected.
- Deep fuzz on P1.5's code (`76af755`): pending, the next nightly. It is also the first night
  under the new `deep.yml` (C-026); `deep.yml` and `contracts/` both changed since the last green
  run, so the gate should run the full deep job. P1.5 is not done until that run is green.
Commit: docs: record P1.5 CI gate result

### C-030 · P0.1 reopened · `Math` renamed `LedgerMath`; CI fails when Slither skips code · 2026-10-04
Type: fix
Decisions: D-35 (new); D-36, D-37 logged for P1.6
Root cause (O-030): two libraries named `Math` in one build, ours and OpenZeppelin's; Slither
resolved `OZMath.mul512` by name to ours and could not build IR for most of `mulDivDown`. Present
from P1.3 to P1.5, bisected by portion. CI step 7 stayed green throughout (runs 36835961990,
37101839327, 37145112275, each logging the error once), because Slither's exit code reflects
findings only. Full analysis in D-35.
Files:
- Changed: `contracts/src/lib/Math.sol`: `library Math` becomes `library LedgerMath` (and the
  `@title`); the OpenZeppelin import stays `Math as OZMath`. Behaviour, error selectors and
  bytecode logic unchanged.
- Changed: `contracts/test/unit/Math.t.sol` (12 references) and `contracts/test/helpers/Fixture.sol`
  (2): `LedgerMath`. No assertion changed.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: two comments name
  `LedgerMath.DivisionByZero` / `LedgerMath.MathOverflow`.
- Changed: `.github/workflows/ci.yml` step 7: Slither's output is kept (`2>&1 | tee slither.log`;
  the runner's `bash -eo pipefail` still fails the step on findings), and the step fails with an
  `::error::` line if it contains `Impossible to generate IR` or `Traceback (most recent call
  last)`.
- Unchanged: `contracts/.gas-snapshot` is byte-identical; the rename costs no gas.
- Changed (local, not pushed): `docs/decisions.md` D-35, D-36, D-37.
Proof:
- IR printer (`--print slithir`), after the rename: `LedgerMath.mulDivDown` has IR for every
  statement: `LIBRARY_CALL, dest:Math, function:Math.mul512(...)`, `UNPACK TUPLE_16 index: 0`,
  `high >= d`, `SOLIDITY_CALL revert MathOverflow()()`, `LIBRARY_CALL ... Math.mulDiv(...)`,
  `RETURN`. Before, everything from the `mul512` call on had empty IR.
- The step-7 body run locally under `bash -eo pipefail`: on the pre-rename source (`76af755`)
  it finds `Impossible to generate IR`, prints `::error::` and exits 1
  (`slither-red-pre-rename.log`); on the renamed source it exits 0 with 7 results
  (`slither.log`). CI red/green on a branch: pending, owner pushes (next entry).
- The C-006 `unused-return` triage in `mulDivDown` is now actually exercised (the tuple has IR) and
  still holds: 7 findings, unchanged.
Gate (logs in `docs/gate-logs/P0.1-reopen/`, Forge 1.8.3):
- G1 pass, `G1.log`: 238 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 86/86, branches 29/29.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 238 passed each.
- G6 pass, `G6.log`: three runs, 238 passed each.
- G7 pass, `G7.log`: `ci` profile, 238 passed.
- G8 pass, `G8.log`: `IndicoLedger` 6,598 B, `MathHarness` 469 B; snapshot check 214 passed, no
  change.
- G9 pass, `G9.log`: see Mutations.
- G13 pass, `G13.log`.
- G10 pending: owner pushes the branch (red, then green), then `main`.
- G12: this entry.
Mutations (G9), each on `src/lib/Math.sol`, restored byte-identical by SHA-256 after each:
- M1 `ceilDiv` rounds down: the rounding property `true != false`. Caught.
- M2 `ceilDiv` zero divisor unchecked: panic `0x12` instead of `DivisionByZero`. Caught.
- M3 `mulDivDown` overflow check removed: panic `0x11` instead of `MathOverflow`. Caught.
- M4 overflow check `>=` to `>`: panic `0x11` instead of `MathOverflow`. Caught.
- M5 `mulDivDown` zero divisor unchecked: `MathOverflow` instead of `DivisionByZero`. Caught.
Open items: closed O-030; raised O-031 (backend: merchant terms status and "merchant not ready").
Commit: fix: rename Math to LedgerMath so Slither analyses mulDivDown in full; CI fails on Slither IR errors (P0.1 reopen)

### C-031 · P0.1 reopened · CI red/green for the Slither guard · 2026-10-04
Type: chore
Files: none changed. Completes the CI proof C-030 left pending.
- Red: branch `slither-guard`, commit `adff058` (guard only, pre-rename code), run 37161519237
  failed at step 7 on `4:ERROR:ContractSolcParsing:Impossible to generate IR for Math.mulDivDown`,
  while Slither itself reported "7 result(s) found" and would have passed.
- Green: commit `300ec28` (rename added), run 37161530402, step 7 green; the only log line
  matching "Impossible to generate IR" is the runner echoing the guard's own `grep` command.
- Both commits go to `main` by fast-forward; the branch is then deleted.
Commit: docs: record CI red/green for the Slither guard

### C-032 · P1.6 · spend · 2026-10-04
Type: feature
Decisions: D-36, D-37 (logged in C-030); D-22, D-26, D-27, D-30, D-34 applied
Session start (INSTRUCTION 1.2): latest Deep fuzz run 37105728701 green; P1.5's own deep run
(next nightly) still pending. `main` CI after the P0.1 reopen, run 37162976091 on `b16bd30`,
green including the guarded step 7.
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `spend(merchant, amount)`, `whenNotPaused`. Reverts
  in order `NotApprovedUser`, `TermsNotSigned`, `ZeroAddress` (D-37), `NotApprovedMerchant`,
  `MerchantTermsNotSigned(merchant)` (D-37), `ZeroAmount`,
  `InsufficientAvailableCredit(amount, available)`. Moves exactly `amount` from payer to
  merchant, no fee (S-05); `totalCredit` unchanged; emits `Spent` and `MerchantReceipt(...,
  block.timestamp)`, the time a record only (D-26). Paying yourself is refused by the merchant
  check: a user is never an approved merchant (D-22). A merchant may exceed `CREDIT_CAP`, since
  `spend` is not a mint (D-27).
  - D-34: no new line. `spend` reads `lockedCredit`; Slither reports per declaration, and the
    existing line above `lockedCredit` covers it (CI-guarded step 7 exits 0, 7 results).
  - D-30: no line yet. The Forge linter does not flag `approvedMerchant`: it treats a check
    against `msg.sender` as access control (`approvedUser[msg.sender]`), and `spend` checks the
    payee parameter (`approvedMerchant[merchant]`). Confirmed with a fresh build, and in a scratch
    copy without the existing `approvedUser` line only `approvedUser` is flagged. It should fire
    in P1.7, when `deposit` checks `approvedMerchant[msg.sender]`.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: error
  `MerchantTermsNotSigned(address merchant)`; the `spend` comment with the check order.
- New: `contracts/test/unit/Spend.t.sol`: partition tables for merchant and amount, 28 tests.
  Exact move with both events and the warped time, exactly two events, one wei, exactly
  available, two merchants, signed only older terms on both sides, a merchant above the cap via
  two spends (D-27), fuzz within available conserving `totalCredit`. Amount: zero, available plus
  one, `uint256` max, no credit, fuzz above available. Merchant: zero (`ZeroAddress`); the
  ledger, USDC, a stranger, another user, a revoked merchant and the admin
  (`NotApprovedMerchant`); `test_spendToSelf_revertsNotApprovedMerchant_D22`; an approved but
  unsigned merchant reverts `MerchantTermsNotSigned` and can be paid once signed. Caller: five
  non-users, revoked (credit kept), approved but unsigned, paused. Seven check-order tests.
  Every revert asserts the full snapshot unchanged.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `spend` column (O-025), 7 of 13, 63 of
  117 cells; every participant holding the user role gets credit first, so each cell fails on
  access alone: only ApprovedAndSigned pays, ApprovedNotSigned gets `TermsNotSigned`, the other
  seven `NotApprovedUser`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 9 x 2 with `spend` (paused
  `EnforcedPause`); the row approves and signs merchantA and issues alice credit before pausing.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `spend` (20 calls).
- Changed: `contracts/.gas-snapshot`: 26 new `SpendTest` lines; 122 changed; none removed;
  `HelpersTest` and `MathTest` unchanged. Over 10%: the participant matrix 63,900,315 to
  75,247,520 (+17.8%, 63 cells instead of 54) and the pause matrix 16,955,676 to 19,779,603
  (+16.7%, 18 cells instead of 16). All others -0.01% to +5.62%. Diff in `G8.log`.
Size: `IndicoLedger` runtime 6,598 B to 6,974 B (+376 B), margin 17,602 B.
Slither, CI step 7 body under `bash -eo pipefail`: exit 0, no IR error, 7 findings (`slither.log`).
Gate (logs in `docs/gate-logs/P1.6/`, Forge 1.8.3; G1 to G8 and G13 in one run, G9 and Slither in
another):
- G1 pass, `G1.log`: 266 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 99/99, branches 36/36.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 266 passed each.
- G6 pass, `G6.log`: three runs, 266 passed each.
- G7 pass, `G7.log`: `ci` profile, 266 passed.
- G8 pass, `G8.log`: `IndicoLedger` 6,974 B runtime; snapshot check 240 passed.
- G9 pass, `G9.log`: see Mutations.
- G13 pass, `G13.log`.
- G10 pending: owner pushes. Deep fuzz: the next nightly covers P1.5, the P0.1 reopen and P1.6.
- G11: none beyond the gate.
- G12: this entry.
Mutations (G9), each on `IndicoLedger.sol`, restored byte-identical by SHA-256 after each:
- M1 payer approval removed: `TermsNotSigned() != NotApprovedUser()`. Caught.
- M2 payer terms removed: participant matrix. Caught.
- M3 zero merchant unchecked: `NotApprovedMerchant() != ZeroAddress()`. Caught.
- M4 merchant approval removed: `MerchantTermsNotSigned(...) != NotApprovedMerchant()`. Caught.
- M5 merchant terms removed (D-37): `test_merchant_approvedNotSigned_reverts`. Caught.
- M6 zero amount accepted: `test_amount_zero_revertsZeroAmount`. Caught.
- M7 exact available rejected: `InsufficientAvailableCredit(1e6, 1e6)`. Caught.
- M8 merchant not credited: `merchant: 0 != 1000000`. Caught.
- M9 payer not debited: `payer: 1000000 != 0`. Caught.
- M10 a hidden 1% fee (S-05): `merchant: 990000 != 1000000`. Caught.
- M11 receipt time zero: `MerchantReceipt param mismatch at at`. Caught.
- M12 works while paused: pause matrix. Caught.
Open items: O-025 now 63 of 117 cells. None raised.
Commit: feat: spend with no fee, merchant must be approved and have signed, receipt with time (P1.6)

### C-033 · P1.6 · CI gate line G10 · 2026-10-04
Type: chore
Files: none changed. Completes the line C-032 left pending.
- G10 pass, `G10.log`: CI run 37166966600 on `1a9c993` green. Steps 1 to 3 and 5 to 7 pass,
  step 7 with the IR guard (C-030); step 4 and the Phase-0 skip step skipped as designed.
- Deep fuzz on P1.6's code: pending, the next nightly, which also covers P1.5 (`76af755`) and the
  P0.1 reopen (`300ec28`). `contracts/` and `deep.yml` changed since the last green run
  (`d397496`), so the check job must choose the full run. P1.5, the P0.1 reopen and P1.6 are not
  done until it is green.
Commit: docs: record P1.6 CI gate result

### C-034 · P1.7 · Pool: deposit, withdraw, withdrawAll · 2026-10-04
Type: feature
Decisions: D-38, D-39 (owner approved), D-40 (proposed, for approval at this gate); D-06, D-30
applied
Session start (INSTRUCTION 1.2): latest finished Deep fuzz run 37105728701 green. The owner had
Deep fuzz dispatched on `main` instead of waiting for the night: run 37169050467 on `1a9c993`
(P1.6, covering P1.5, the P0.1 reopen and P1.6), check job `run=true`, deep job in progress when
this gate finished. P1.7 is built on branch `p1.7` under the new branch rule (INSTRUCTION 1.1) and
merges only after that run is green.
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - Inherits OpenZeppelin `ReentrancyGuard`; `SafeERC20` for every USDC call.
  - New state `poolUsdc` (D-38), added to the D-17 layout.
  - `deposit(amount)`: `nonReentrant`, `whenNotPaused`; reverts in order `NotApprovedMerchant`,
    `TermsNotSigned`, `ZeroAmount`; `safeTransferFrom`, then shares on the change in balance,
    `ZeroShares` if none; `poolUsdc += received`; emits `Deposited(m, received, shares)`.
  - `withdraw(assets)` (D-39): reverts in order `ZeroAmount`, `InsufficientShares(needed, held)`,
    `InsufficientLiquidity(assets, poolUsdc)`; burns shares rounded up; no approval check, so a
    revoked merchant withdraws.
  - `withdrawAll()` (D-39): pays `min(claim, poolUsdc)`; a whole claim burns every share; short of
    cash it burns only the rounded-up shares for the cash; `ZeroAmount` if worth 0,
    `InsufficientLiquidity(owed, 0)` with no cash.
  - Private `_toShares(assets, roundUp)`, `_toAssets(shares)`: `S + 1e6` and
    `poolUsdc + totalLent + 1` (D-38), never `balanceOf`; `_payOut`: effects, event, transfer.
  - Lint: removed the D-18 suppression on `totalShares`, now written (O-017). Added the D-30 line
    above `approvedMerchant[m] = approved;`, first triggered by `deposit` gating on
    `approvedMerchant[msg.sender]`, as predicted in C-032. Added D-40: `reentrancy-events` on
    `Deposited` and `Withdrawn`, Slither `incorrect-equality` on `minted == 0` and `owed == 0`, and
    Slither `uninitialized-state` around `totalLent` until P1.8.
- Changed: `contracts/src/lib/Math.sol`: `mulDivUp`, rounding up with named reverts, including a
  floor of exactly 2^256 - 1 with a remainder. `ceilDiv` and `mulDivDown` unchanged.
- Changed: `contracts/src/lib/Constants.sol`: `VIRTUAL_SHARES = 1e6`, `VIRTUAL_ASSETS = 1`.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: `withdraw(uint256 assets)`, new
  `withdrawAll()`, view `poolUsdc()`, error `ZeroShares()`, `InsufficientShares(needed, held)`;
  pool comments with the check order and the direct-transfer warning. Depends on it: the backend
  error map and calldata builders (P1.13).
- New: `contracts/test/unit/Pool.t.sol`: partition tables for deposit, withdraw and withdrawAll,
  54 tests: exact effects and events, emits nothing else, one wei, offset shares, after a loss,
  after a total wipeout (no division by zero), fee-on-transfer, 100% fee (`ZeroShares`),
  balance, allowance, `uint256` max, token returns false, blacklisted, re-entry 3 x 3, every
  caller class, check orders, revoked merchant withdraws, burn rounds up, short of cash then the
  rest, share price unchanged, two equal depositors split a loss within one wei, two merchants in
  either order, `test_merchantDirectTransfer_isStuck_noShareNoPoolUsdcNoPriceChange`, a fuzz over
  direct transfers in four pool states, the classic inflation attack (victim exact), and the
  rounding pump after a loss (attacker never profits, victim loss <= 1 wei + attacker loss / 1e6).
  Books (`usdc.balanceOf(ledger) >= poolUsdc`) asserted after every test that moves USDC. A loan's
  pool side is simulated by writing storage (O-033).
- Changed: `contracts/test/helpers/Fixture.sol`: pool model with its own copy of the offset
  (`_modelSharesFor`, `_modelSharesToBurn`, `_modelClaim`), `_deposit`, and `_simulateLend`,
  `_simulateRepay`, `_simulateDefault` (stdstore on `poolUsdc`/`totalLent`, USDC to and from a
  sink address).
- Changed: `contracts/test/helpers/StateSnapshot.sol`: records `poolUsdc`.
- Changed: `contracts/test/unit/Math.t.sol`: `mulDivUp` partition table, 11 rows and 2 fuzz
  properties (down plus remainder; named reverts for exactly the right reason over the domain).
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `deposit` and `withdraw` columns (O-025),
  9 of 13, 81 of 117 cells: only Merchant deposits; Merchant and MerchantRevoked withdraw; the rest
  `NotApprovedMerchant` / `InsufficientShares(1e12, 0)`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 12 x 2 with `deposit`, `withdraw`,
  `withdrawAll`, each `EnforcedPause` while paused: contract-spec 6 makes every 6.5 function
  `whenNotPaused` and states no exception.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains the three pool
  functions (23 calls). Its assertion changes, because a merchant may now move its own USDC: no
  caller moves anyone else's USDC, any movement is between the caller and the ledger and booked in
  `poolUsdc`, and the 500,000 USDC sent to the ledger outside the pool never leaves. Stricter on the
  books than before, not looser: the old check could not tell booked from unbooked USDC.
- Changed: `INSTRUCTION.md`: branch rule (1.1); P1.7 scope; carried-in items for P1.8, P1.9 and
  P1.11 (O-033, O-034).
- Changed: `contracts/.gas-snapshot`: 65 new lines (Pool 54, Math 11); 204 changed; none removed;
  `HelpersTest` unchanged. Over 10%, the three harnesses that grew: pause matrix 19,779,603 to
  29,343,310 (+48.4%, 24 cells instead of 18), participant matrix 75,247,520 to 98,793,820
  (+31.3%, 81 cells instead of 63), no-USDC sweep 189,389,846 to 226,433,923 (+19.6%, 23 calls
  instead of 20). `MathTest` lines rose up to 5.5%: its harness has one more function.
- Changed (local, not pushed): `docs/decisions.md` D-38 to D-40; `docs/contract-spec.md` 4, 5,
  6.5, 8, 9 (I1, I10, new I14); `docs/lint-probes/reentrancy-events/`.
Test fixed during the gate (INSTRUCTION 1.3): the first G5 to G7 runs failed
`testFuzz_withdrawAll_shortOfCash_twoPaymentsWithinTwoWei` with `ZeroAmount()` at args
`[7, 6, 16395, 18]`: claim 6, cash 5; the first `withdrawAll` paid 5 and its rounded-up burn left
shares worth 0.99999 wei, so the second correctly reverted `ZeroAmount` (total 5, within the
2-wei bound). The test wrongly called the second unconditionally; it now expects `ZeroAmount`
when the rest is worth under 1 wei. Bound assertions unchanged. Also removed six inline
`forge-config: default.fuzz.runs = 10000` lines from `Pool.t.sol`, which would have capped those
fuzz tests below the `ci` and `deep` profiles. The whole gate then ran again; results below.
Size: `IndicoLedger` runtime 6,974 B to 8,771 B (+1,797 B), margin 15,805 B.
Slither, CI step 7 body under `bash -eo pipefail`: exit 0, no IR error, 6 findings
(`low-level-calls`, `naming-convention`, `constable-states`), `slither.log`. Without D-40, 9
findings including `uninitialized-state` (high) and `incorrect-equality` (medium).
Gate (logs in `docs/gate-logs/P1.7/`, Forge 1.8.3; red phase in `red.log`):
- G1 pass, `G1.log`: 339 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 145/145, branches 49/49.
- G3 pass, `G3.log`: exit 0.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G5 pass, `G5.log`: seeds 1 and 2, 339 passed each.
- G6 pass, `G6.log`: three runs, 339 passed each.
- G7 pass, `G7.log`: `ci` profile, 339 passed.
- G8 pass, `G8.log`: `IndicoLedger` 8,771 B runtime; snapshot check 305 passed.
- G9 pass, `G9.log`: see Mutations.
- G13 pass, `G13.log`.
- G10 pending: owner pushes `p1.7`. Merge to `main` waits for Deep fuzz run 37169050467.
- G11: none beyond the gate; the owner reads this report line by line.
- G12: this entry.
Mutations (G9), on `IndicoLedger.sol` and `Math.sol`, restored byte-identical by SHA-256 after each:
- M1 virtual offset removed: `DivisionByZero()` in the pause matrix. Caught.
- M2 burn rounds down (`mulDivUp` to `mulDivDown`): withdraw fuzz `kept more than the rest`. Caught.
- M3 assets from `usdc.balanceOf`: pause matrix shares `999999 != 1e12`. Caught.
- M4 `withdrawAll` leaves dust shares: `dust shares left: 190654 != 0`. Caught.
- M5 shares on the amount asked: `Deposited param mismatch at shares`. Caught.
- M6 deposit merchant check removed: `TermsNotSigned() != NotApprovedMerchant()`. Caught.
- M7 deposit terms check removed: `did not revert`. Caught.
- M8 `ZeroShares` removed: the 100% fee test `did not revert`. Caught.
- M9 withdraw share check removed: `InsufficientLiquidity != InsufficientShares`. Caught.
- M10 withdraw liquidity check removed: panic `0x11` instead of the named error. Caught.
- M11 exactly the claim rejected: `InsufficientShares(1e12, 1e12)`. Caught.
- M12 `nonReentrant` off `withdraw`: the re-entry loop gets the wrong revert. Caught.
- M13 `withdrawAll` while paused: pause matrix. Caught.
- M14 withdraw refuses a revoked merchant: participant matrix. Caught.
- M15 short of cash burns every share: `burned everything on a partial payment`. Caught.
- M16 no-cash check removed: `did not revert`. Caught.
- M17 `Deposited` reports the amount asked: `param mismatch at assets`. Caught.
- M18 `mulDivUp` never rounds up: `17452 != 17453`. Caught.
- M19 `mulDivUp` max check removed: panic `0x11` instead of `MathOverflow`. Caught.
Open items: closed O-017; O-018 now covers both `totalLent` suppressions; O-025 now 81 of 117;
raised O-032, O-033, O-034.
Commit: feat: share pool with internal USDC accounting and virtual offset, withdraw by amount and withdrawAll (P1.7)

### C-035 · P1.7 · CI gate line G10 · 2026-10-04
Type: chore
Files: none changed. Completes the line C-034 left pending.
- G10 pass, `G10.log`: CI run 37176543026 on `13bfa7d` (branch `p1.7`) green. Steps 1 to 3 and 5
  to 7 pass, step 7 with the D-40 suppressions in place; step 4 and the Phase-0 skip step skipped
  as designed. A second run, 37176538588, is the branch's first push at `6b91448` (P1.6 docs),
  also green.
- Deep fuzz run 37169050467 on `1a9c993` (P1.6, covering P1.5 and the P0.1 reopen): still in
  progress. `p1.7` merges to `main` only once it is green (INSTRUCTION 1.1, branch rule).
Commit: docs: record P1.7 CI gate result

### C-036 · Deep fuzz green on P1.6; P1.7 pause decision; D-40 evidence · 2026-10-04
Type: chore
Decisions: D-41 (new, owner decided); D-40 evidence corrected before approval
Files:
- Deep fuzz pass, `docs/gate-logs/P1.6/deep-ci.log`: run 37169050467 on `1a9c993`, dispatched by
  hand, check job `run=true`, **266 passed, 0 failed, 0 skipped**, 15,706.83 s (4h22m, 73% of the
  job's `timeout-minutes: 360`). It covers P1.5 (`76af755`), the P0.1 reopen (`300ec28`) and P1.6:
  all three are done (INSTRUCTION 1.2). `p1.7` may merge under the branch rule.
- Found in that log: the 9 `Math.t.sol` properties ran **100,000** times, not 5,000,000. Their
  inline `forge-config: default.fuzz.runs = 100000` applies to the `deep` profile too, so
  `LedgerMath` has never been Deep-fuzzed at 5M since P0.1. The two `mulDivUp` properties added in
  C-034 carry the same line. Raised O-036.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 12 x 3, adding "paused then
  unpaused", expected to equal "unpaused" in every row: the three pool functions revert
  `EnforcedPause` while paused and work again after the unpause (D-41).
- Changed: `contracts/src/IndicoLedger.sol`: the D-40 comment on `Withdrawn` now says what the
  probe showed (flagged with no external call on the path). Comment only.
- Changed (local, not pushed): `docs/decisions.md` D-41; D-40 rows for `Withdrawn` and
  `incorrect-equality` corrected with the new probes; `docs/lint-probes/reentrancy-events/`
  (`RESULT.md` rewritten, `ProbeEvents.sol`, `IndicoLedger.stripped.sol`) and
  `docs/lint-probes/slither-incorrect-equality/`.
- Correction to C-034: it said the `reentrancy-events` rule "flags an event in any function that
  also makes an external call, whatever the order". Wrong as a general statement: a minimal
  contract emitting before a call is not flagged. On `Withdrawn` it fires even with no external
  call on the path at all, so it is a false positive there; the trigger was not isolated.
Gate: rerun in full on `p1.7` after these changes, in the entry that follows.
Open items: raised O-035, O-036.
Commit: test: pool functions work again after unpause (D-41); record Deep fuzz green on P1.6

### C-037 · P1.7 · Gate rerun after C-036 · 2026-10-04
Type: chore
Files: none beyond C-036.
- `contracts/.gas-snapshot`: `PauseTest:test_pauseMatrix_everyCell` 29,343,310 to 44,979,359
  (+53.3%, 36 cells instead of 24, the new column pausing and unpausing first);
  `ConstructorTest:test_decimalsReverts_reverts` 127,898 to 127,886 (-12). Nothing else.
Gate (logs in `docs/gate-logs/P1.7/`, Forge 1.8.3, rerun in full):
- G1 pass: 339 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 145/145, branches 49/49.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 339 passed each.
- G6 pass: three runs, 339 passed each.
- G7 pass: `ci` profile, 339 passed.
- G8 pass: `IndicoLedger` 8,771 B runtime; snapshot check 305 passed.
- G9 pass: M1 to M19 rerun, all caught, sources byte-identical, backups removed.
- G13 pass.
- G10 pending: owner pushes `p1.7`.
Commit: part of the C-036 commit.

### C-038 · chore · Deep fuzz split by test file, run-count guard, Math at 5M; D-40 approved · 2026-10-05
Type: chore
Decisions: D-42 (new, owner decided), D-43 (new, decided in principle, not built); D-40 approved
by the owner, all five lines
Files:
- Changed: `.github/workflows/deep.yml`: the `check` job also lists `test/**/*.t.sol` into a JSON
  matrix (`files`) and runs the guard's self-check; the `deep` job runs once per file
  (`fail-fast: false`, 360 minutes each), `forge test --profile deep --match-path <file>`, its
  output kept in `deep.log`, then the guard. D-31's skip logic unchanged (D-42).
- New: `.github/scripts/deep-runs-guard.sh`: fails a shard with no forge summary, with a failure,
  or with any fuzz test under 5,000,000 runs; invariant lines skipped (O-036).
- New: `.github/scripts/deep-runs-guard.test.sh`: 9 cases, all `ok`: all at 5M; one capped at
  100,000; above the minimum; an invariant line; unit tests only; no summary; a failed test; a
  multi-suite summary; a failed fuzz with few runs.
- Changed: `contracts/test/unit/Math.t.sol`: each of the 11 properties gains
  `forge-config: deep.fuzz.runs = 5000000` under its `default.fuzz.runs = 100000` (O-036). No
  assertion changed; G1 still runs them at 100,000.
- Changed: `INSTRUCTION.md` P1.13: the suppressions allowed to survive the grep are D-30's two and
  D-40's four permanent lines; D-34's line and D-40's `totalLent` pair must be gone.
- Changed: `DECISION.md` O-026: also covers D-40's `reentrancy-events` and `incorrect-equality`
  probes.
- Changed (local, not pushed): `docs/decisions.md` D-40 marked approved with the owner's
  conditions; D-42, D-43.
Proof (`docs/gate-logs/P1.7/deep-split/`), real forge output under the `deep` profile on a
scratch copy, through the guard:
- A: `testFuzz_remapForgeAddress_neverAForgeAddress` uncapped: `runs: 5000000`, guard exit 0.
- B: the same test with `deep.fuzz.runs = 100000`: `runs: 100000`, guard exit 1, naming it.
  Cap removed; scratch file restored byte-identical.
- C: `testFuzz_ceilDiv_revertsCleanlyNeverPanics` as committed before this change:
  `runs: 100000`, guard exit 1 (the O-036 defect).
- D: the same with the `deep` override line: `runs: 5000000`, guard exit 0.
Gate for this change (`chore-gate.log`): `forge fmt --check` exit 0; `forge build --deny warnings`
exit 0; `forge test` 339 passed, 0 failed, 0 skipped; snapshot check 305 passed; G13 grep finds
nothing. `src/` unchanged, so G2 and G9 stand from C-037.
Pending: the first Deep fuzz run under the split, on P1.7's code, is the CI proof; its per-shard
times are recorded against the D-42 estimates.
Open items: O-036 closed when that run shows every Math property at 5,000,000; raised O-037.
Commit: ci: deep fuzz one shard per test file with a 5M run-count guard; Math properties at 5M under deep

### C-039 · chore · Deep fuzz "last green" matched by commit on any branch; cancelled counts as red · 2026-10-05
Type: chore
Decisions: D-31 amended (owner's request)
Context: the owner's push of `cc5d15e` and `bda482b` went to `main`, not `p1.7`, so P1.7 merged
before its own Deep run. Also found: the scheduled run 37186138489 on `23072b6` (P1.7's code, the
old single-job workflow) was **cancelled at 6h00m** with no test failing, as D-42 predicted.
- G10 for `23072b6`: CI run 37181776408 green. G10 for `cc5d15e`: run 37206681236 green.
- G10 for `bda482b` (C-038, the Deep split): CI run 37228930106 green; only the designed skips.
Files:
- New: `.github/scripts/deep-last-green.sh`: from "<sha> <deep job conclusions>" lines, newest
  first, prints the first sha whose deep jobs all ran and all passed; skips runs whose deep job was
  skipped, partly failed or cancelled, or that have no deep job.
- Changed: `.github/workflows/deep.yml` (`check` job): "last green" from successful runs on any
  branch (30 newest), each with its deep job conclusions, through `deep-last-green.sh`; the last
  completed run is still looked up on `main`.
- Changed: `.github/scripts/deep-should-run.sh`: a `cancelled` last run stays red like a
  `failure` when nothing changed since it; header comment updated.
- Changed: `.github/scripts/deep-should-run.test.sh`: 8 new cases, 19 in all, all `ok`:
  cancelled and unchanged stays red; cancelled then contracts changed runs; `main` fast-forwarded
  to a green branch run's commit skips; and five for `deep-last-green.sh` (newest full green wins;
  a skip is passed over; a split run counts only if every shard passed; a run with no deep job is
  passed over; nothing green gives empty).
- Changed (local, not pushed): `docs/decisions.md` D-31 amendment.
Checks: YAML parses; the backslash lines in `deep.yml` are the jq `\(...)` interpolations, shown
and intact (two line continuations written by a script had collapsed and were rewritten by hand;
a `printf` escape that had become a real newline was replaced by `echo`); the query run live
against the repository returns `1a9c993`, run 37169050467, the last full green run.
Open items: none.
Commit: ci: deep fuzz counts a full green run on any branch by commit; a cancelled run stays red

### C-040 · P1.7 done · First split Deep fuzz run green; O-036 closed · 2026-10-05
Type: chore
Files: none changed.
- G10 for `b39b4f3` (C-039): CI run 37229897755 green.
- Deep fuzz pass, `docs/gate-logs/P1.7/deep-ci/`: run 37231202052 on `b39b4f3`, dispatched on
  `main`, the first run under D-42. `check` green (its guard self-check included); **14 of 14
  shards green, 339 tests passed, 0 failed, 0 skipped**. P1.7 is done (INSTRUCTION 1.2).
- Guard (O-036): every shard printed `ok`; **all 34 fuzz tests ran 5,000,000 times**, including
  all 11 `Math.t.sol` properties (`fuzz-runs.txt`). O-036 closed.
- Shard times against the D-42 estimates (job wall time; the suite time forge printed is in
  brackets):

  | Shard | Estimate | Actual | % of 360 |
  |---|---|---|---|
  | `Pool.t.sol` | 208 | 268.5 (16,079 s) | 75% |
  | `AdminCredit.t.sol` | 87 | 100.0 (5,977 s) | 28% |
  | `SignTerms.t.sol` | 89 | 65.2 (3,885 s) | 18% |
  | `RegisterAsset.t.sol` | 83 | 57.1 (3,400 s) | 16% |
  | `Spend.t.sol` | 80 | 56.5 (3,358 s) | 16% |
  | `Pause.t.sol` | 85 | 45.5 (2,700 s) | 13% |
  | `Math.t.sol` | 27 | 10.7 (618 s) | 3% |
  | the other 7 | under 20 each | under 6 each | under 2% |

  About 620 billed minutes in all (estimate 740).
- Why `Pool.t.sol` ran over its estimate: forge printed the same CPU time as wall time for every
  shard (for example 16,078.94 s and 16,078.94 s CPU), so within one file the fuzz tests ran one
  after another, not on both cores. The estimate assumed two. A shard's time is therefore the sum
  of its fuzz tests, and `Pool.t.sol` is at 75%, close to D-42's 80% split line; the tests O-033
  adds to it in P1.8 to P1.11 would cross it. D-43 (O-037, next) is the planned fix; if it does not
  bring the shard well under, `Pool.t.sol` is split by test name per D-42.
- The next nightly should find this run as the last full green (C-039) and skip; recorded when it
  happens.
Open items: closed O-036.
Commit: docs: record P1.7 Deep fuzz green under the split; O-036 closed

### C-041 · D-43 · Revert and fuzz tests prove "nothing else changed" with the state diff · 2026-10-05
Type: chore (tests only; `src/` unchanged)
Decisions: D-43 (built; owner decided in principle, measurements and scope recorded before code)
Why: the full re-read `StateSnapshot` was about 95% of a revert fuzz run's gas (432,554 +
458,752 around a 50,503-gas call), which drove Deep fuzz to about 620 billed minutes and
`Pool.t.sol` to 75% of its 360-minute limit (C-040).
Files:
- Changed: `contracts/test/helpers/StateSnapshot.sol`: `_revertsUnchanged(who, data, err)` (low-level
  call, exact revert bytes, then `_assertNoChange`), `_startDiff`, `_stopDiff` (net changed slots on
  every account, writes in reverted frames dropped, plus ETH moved or accounts created),
  `_assertNoChange`, `_assertWrites(expected)` (exact set of net changed slots with values),
  `Write`, `_key`, `_w`. The value snapshot stays for non-fuzz success tests.
- Changed: `contracts/test/helpers/Fixture.sol`: storage slot constants (from `forge inspect
  storageLayout`) moved here; the loan simulation writes them with `vm.store` instead of searching
  with `stdstore` (537,328 gas a call before).
- New: `contracts/test/helpers/StateDiff.t.sol`: 11 tests: every slot constant checked against its
  getter; `_assertNoChange` passes after a revert (including a write made before the revert) and
  fails after a write or an ETH move; `_assertWrites` passes on the exact set and fails on a
  missing, extra or wrong-valued write; a slot restored within the call and a write in a reverted
  inner call are not net changes. Each failing case checked to fail for its own reason.
- Changed: revert helpers in `AdminCredit`, `RegisterAsset`, `SignTerms`, `Spend`, `Pool` and
  `Pause` (`_assertDenied`) use `_revertsUnchanged`; the fuzz success paths in `AdminCredit`,
  `RegisterAsset`, `SignTerms`, `Spend`, `Membership` and `Pool` assert their exact net writes;
  `AdminCreditTest` builds its revoked user once in `setUp` instead of on every fuzz run.
- Changed: `INSTRUCTION.md` 1.4: a revert test proves nothing changed with `_revertsUnchanged` (or,
  non-fuzz, `_assertUnchanged`); every fuzz success path asserts its exact net writes.
- Changed: `contracts/.gas-snapshot`: 11 new `StateDiffTest` lines; 160 changed; none removed.
  107 over 10%, all from this change: revert tests 40% to 95% lower (for example
  `AdminCreditTest:test_nonAdmins_revert_bothFunctions` 13,113,438 to 625,962); two AdminCredit
  success tests about 12% higher, because `setUp` now adds one actor to every value snapshot.
- Changed (local, not pushed): `docs/decisions.md` D-43 (measurements, the Forge finding, scope).
Found while building, and why `_revertsUnchanged` uses a low-level call: under `vm.expectRevert`,
Forge 1.8.3's state diff reports the reverted frame as not reverted. Shown on `registerAsset`
(marks the hash, then the mint reverts on the cap): with `expectRevert` the write is reported as
surviving although `assetRegistered` is still false; with a low-level call it is reported as
reverted. A false alarm, never a false pass, but the helper avoids it.
Strictness proof (`docs/gate-logs/D-43/`):
- Every earlier G9 mutation rerun against the new tests: P0.1 reopen 5/5, P1.1 10/10, P1.2 10/10,
  P1.3 10/10, P1.4 12/12, P1.5 11/11, P1.6 12/12, P1.7 19/19: **89 of 89 caught**, sources
  restored byte-identical after each. Three (P1.4 M1, M2; P1.5 M7) were not applied on the first
  pass, because their old pattern now also matches `spend` and `requestLoan`; rerun with patterns
  scoped to their function (`G9-redo.log`), all three caught.
- New mutation the old check missed: `spend` also writes `assetRegistered[merchant]`, a slot the
  snapshot never read. Old tests: 308 passed, missed (`stray-slot-old.log`). New tests: caught,
  `unexpected write` in `testFuzz_spend_withinAvailable_conserves` (`stray-slot-new.log`).
Gas per fuzz run, same seed (`gas-compare.txt`), the three heaviest: rounding pump 2,424,273 to
2,006,590 (-17%; its 40-step loop of real calls is the remaining cost); admin-credit sequence
1,438,664 to 1,131,598 (-21%); direct transfer 1,345,800 to 312,461 (-77%). Revert fuzz tests
-80% to -94%; success fuzz tests +24% to +30% (the exact-write check).
New Deep estimate per shard (`deep-estimate.md`, run 37231202052 scaled by the gas ratio):
`Pool.t.sol` 268.5 to about 164 minutes (75% to 46%); `AdminCredit` 100 to about 56; every other
shard under 20. All shards about 620 to about 294 billed minutes.
Gate (logs in `docs/gate-logs/D-43/`, Forge 1.8.3):
- G1 pass: 350 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 145/145, branches 49/49 (`src/` unchanged).
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 350 passed each.
- G6 pass: three runs, 350 passed each.
- G7 pass: `ci` profile, 350 passed.
- G8 pass: `IndicoLedger` 8,771 B runtime, unchanged; snapshot check 316 passed.
- G9 pass: the strictness proof above.
- G13 pass.
- G10 pending: owner pushes. Slither: `src/` unchanged since C-040, same result.
Open items: closed O-037.
Commit: test: prove "nothing else changed" with the state diff instead of re-reading state (D-43)

### C-042 · P1.8 · requestLoan · 2026-10-05
Type: feature
Decisions: D-44, D-45, D-46 (owner approved), D-47 (owner decided: Option X); D-05, D-27, D-32,
D-34, D-40 applied
Session context: built on branch `p1.8` from `1e63f3d` (D-43, C-041) under the branch rule; D-43's
Deep fuzz run 37281472022 on `1e63f3d` is in progress, and `p1.8` merges only once it is green.
Correction to C-041: its commit line contains double quotes, which Windows PowerShell 5.1 split
when passing them to git, so that commit failed; it went in as `1e63f3d` "test: prove nothing
else changed with the state diff instead of re-reading state (D-43)".
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `requestLoan(principal)`: `nonReentrant`, `whenNotPaused`; reverts in order (D-45)
    `NotApprovedUser`, `TermsNotSigned`, `ZeroAmount`, `InsufficientAvailableCredit(collateral,
    available)`, `InsufficientLiquidity(principal, poolUsdc)`; collateral
    `LedgerMath.mulDivUp(principal, BPS, LTV_BPS)` (never a panic; above `uint128` it exceeds any
    user's credit, D-27); `loanId = ++nextLoanId` (D-44); stores the loan (due `now + TERM`,
    `SafeCast` for the three narrowed fields), `lockedCredit += collateral`, `totalLent +=
    principal`, `poolUsdc -= principal`; emits `LoanOpened` and `CollateralLocked`, then
    `usdc.safeTransfer` last (checks-effects-interactions).
  - Suppressions deleted, now that the state is written: D-34's Slither line on `lockedCredit`
    (O-028), D-40's Slither pair and D-18's lint line on `totalLent` (O-018), D-18's lint line on
    `nextLoanId` (O-019). Added D-46's two `reentrancy-events` lines on the events.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the `requestLoan` comment (order, ids,
  events, USDC last).
- New: `contracts/test/unit/RequestLoan.t.sol`: partition table, 32 tests: exact loan, events and
  only those two, exact net writes (state diff, D-43); one wei locks 2; collateral exactly
  available and one wei short; `maxBorrow` opens, one more reverts; above `uint128` and `uint256`
  max named; exactly the pool cash and one more; three loans lock exactly the sum, ids 1 to 3;
  many loans to the limit then one more wei; carried in from P1.5 and P1.6: locked credit can be
  neither spent nor debited (`InsufficientAvailableCredit(1, 0)`), a debit or spend of exactly the
  unlocked part succeeds; revoked user cannot borrow and revocation leaves the loan untouched;
  every caller class, paused, blacklisted borrower, re-entry, five check-order tests; fuzz: opens
  if and only if within credit and cash (exact writes on success, nothing on failure); collateral
  always 1.25x rounded up within one wei.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `requestLoan` column (O-025), 10 of 13,
  90 of 117 cells: only ApprovedAndSigned borrows; ApprovedNotSigned `TermsNotSigned`; the rest
  `NotApprovedUser`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 13 x 3 with `requestLoan`.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `requestLoan` (24
  calls).
- Changed: `contracts/test/unit/Pool.t.sol`: three tests on real loans (O-033, P1.8 part): a loan
  lowers `poolUsdc` by the principal and leaves the price alone; `withdraw` above the cash and
  `withdrawAll` with everything lent revert `InsufficientLiquidity`.
- Changed: `contracts/test/helpers/Fixture.sol` (`SLOT_LOANS = 20`) and `StateDiff.t.sol` (the
  `loans` slots checked against the getter).
- Changed: `contracts/.gas-snapshot`: 33 new lines (RequestLoan 30, Pool 3); 219 changed; none
  removed. Over 10%: participant matrix 98,793,820 to 112,520,116 (+13.9%, 90 cells instead of
  81) and pause matrix 44,982,177 to 51,083,135 (+13.6%, 39 cells instead of 36); all others at
  most +4.8%.
- Changed (local, not pushed): `docs/decisions.md` D-44 to D-47;
  `docs/lint-probes/reentrancy-events/RESULT-requestLoan.md`, `docs/lint-probes/slither-reentrancy/`.
Size: `IndicoLedger` runtime 8,771 B to 9,632 B (+861 B), margin 14,944 B.
Slither, CI step 7 body: exit 0, no IR error, 4 findings (`low-level-calls`, `naming-convention`,
`constable-states` now on `poolCredit` only); with D-34 and D-40's `totalLent` lines gone, no
`uninitialized-state` finding remains.
Gate (logs in `docs/gate-logs/P1.8/`, Forge 1.8.3; red phase `red.log`: 32 of 32 failing on the
missing function):
- G1 pass: 385 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 164/164, branches 54/54.
- G3 pass, G4 pass (with D-46's two lines): exit 0 each.
- G5 pass: seeds 1 and 2, 385 passed each.
- G6 pass: three runs, 385 passed each.
- G7 pass: `ci` profile, 385 passed.
- G8 pass: `IndicoLedger` 9,632 B; snapshot check 349 passed.
- G9 pass, `G9.log`: 18 of 18 caught (run on a scratch copy with the same source and tests).
- G13 pass.
- G10 pending: owner pushes `p1.8`.
Mutations (G9), each restored byte-identical by SHA-256:
- M1 approval removed; M2 terms removed; M3 zero accepted; M4 collateral rounds down; M5 equal lock
  (the reading D-05 rejected); M6 exactly-available rejected; M7 available ignores locked credit;
  M8 liquidity check removed; M9 liquidity before credit; M10 collateral not locked; M11 `totalLent`
  not raised; M12 `poolUsdc` not lowered; M13 ids from 0; M14 due date a second short; M15 borrower
  paid a wei less; M16 `nonReentrant` removed; M17 works while paused; M18 `CollateralLocked` loan
  id 0. All caught.
Open items: closed O-018, O-019, O-028; O-025 now 90 of 117; O-033 P1.8 part done (P1.9, P1.11
remain).
Commit: feat: requestLoan with 1.25x collateral rounded up, ids from 1, USDC sent last (P1.8)

### C-043 · D-43 Deep fuzz green; P1.8 CI; P1.8 may merge · 2026-10-05
Type: chore
Files: none changed.
- G10 for `1e63f3d` (D-43): CI run 37280156591 green. G10 for `bc1d493` (P1.8, branch `p1.8`): CI
  run 37283697382 green.
- Deep fuzz pass, `docs/gate-logs/D-43/deep-ci/`: run 37281472022 on `1e63f3d`, dispatched by
  hand on `main`: `check` green, **15 of 15 shards green, 350 tests passed, 0 failed, 0 skipped**.
  The guard printed `ok` on every shard; **all 34 fuzz tests ran 5,000,000 times**, including all
  11 `Math.t.sol` properties (`fuzz-runs.txt`). D-43 is done; `p1.8` may merge (branch rule).
- The scheduled nightly 37280242427 had already started a full run on the same commit at 07:53,
  twelve minutes before the dispatch, and also passed. The dispatch duplicated it, about 470 billed
  minutes wasted. From now on the run list is checked before any manual dispatch.
- Shard times (job wall minutes) against the D-43 estimate and the run before D-43 (C-040):

  | Shard | Before | Estimate | Actual | % of 360 |
  |---|---|---|---|---|
  | `Pool.t.sol` | 268.5 | 164 | 153.3 | 43% |
  | `AdminCredit.t.sol` | 100.0 | 56 | 62.4 | 17% |
  | `RegisterAsset.t.sol` | 57.1 | 18 | 63.4 | 18% |
  | `SignTerms.t.sol` | 65.2 | 17 | 59.2 | 16% |
  | `Membership.t.sol` | 5.4 | 7 | 52.3 | 15% |
  | `Spend.t.sol` | 56.5 | 12 | 50.2 | 14% |
  | `Pause.t.sol` | 45.5 | 3 | 13.6 | 4% |
  | `Math.t.sol` | 10.7 | 11 | 6.5 | 2% |
  | the other 7 | under 6 each | | under 5 each | under 2% |

  About 470 billed minutes in all, against about 620 before and the 294 estimated.
- Why the estimate missed: it scaled each shard's time by its gas, but the state-diff cheatcodes
  (`vm.startStateDiffRecording`, `vm.stopAndReturnStateDiff`) cost wall time without costing gas.
  Revert-heavy shards therefore gained less than their gas fell, and `Membership.t.sol`, whose two
  fuzz success paths now record a diff (one of them twice), got slower. Future estimates use
  measured shard times, not gas. The goal that mattered holds: `Pool.t.sol` is at 43%, far from
  D-42's 80% split line, and no shard is above 45%.
Commit: docs: record D-43 Deep fuzz green; P1.8 CI green

### C-044 · P1.8 done · Deep fuzz green on P1.8; repository public · 2026-10-06
Type: chore
Files: none changed.
- `p1.8` merged to `main` by fast-forward; `2573a15` (the `.gitignore` line moved out of the
  repository) on top.
- CI runs 37301601202 (`p1.8`) and 37301622247 (`main`) on `ad2d81d` failed in seconds with no
  step run: the account's Actions minutes were used up. Not a code failure. The owner made the
  repository public, which has no minutes limit. G10 for `2573a15` (same code plus `.gitignore`): CI run
  37302230961 green, `docs/gate-logs/P1.8/G10-main.log`.
- Deep fuzz pass, `docs/gate-logs/P1.8/deep-ci/`: run 37303144897 on `2573a15`, dispatched on
  `main` after checking the run list (no run existed for this code): `check` green, **16 of 16
  shards green, 385 tests passed, 0 failed, 0 skipped**. The guard printed `ok` on every shard;
  **all 36 fuzz tests ran 5,000,000 times**, the two `RequestLoan.t.sol` properties included
  (`fuzz-runs.txt`). P1.8 is done (INSTRUCTION 1.2).
- Shard times (job wall minutes) against the previous run (C-043):

  | Shard | C-043 | Actual | % of 360 |
  |---|---|---|---|
  | `Pool.t.sol` | 153.3 | 84.1 | 23% |
  | `AdminCredit.t.sol` | 62.4 | 33.3 | 9% |
  | `Spend.t.sol` | 50.2 | 30.3 | 8% |
  | `SignTerms.t.sol` | 59.2 | 30.1 | 8% |
  | `Membership.t.sol` | 52.3 | 29.4 | 8% |
  | `RequestLoan.t.sol` | new | 21.9 | 6% |
  | `RegisterAsset.t.sol` | 63.4 | 17.8 | 5% |
  | `Math.t.sol` | 6.5 | 5.8 | 2% |
  | the other 8 | under 5 each | under 6 each | under 2% |

  The whole run took 84 minutes. Every shard ran about 1.8 times faster than on the private
  repository: GitHub's standard runner for a public repository has 4 cores instead of 2. The same
  tests, seeds and run counts; only the hardware changed. Estimates from here use these times.
Commit: docs: record P1.8 Deep fuzz green and the switch to a public repository

### C-045 · P1.9 · repay · 2026-10-06
Type: feature
Decisions: D-48 (proposed, for approval at this gate); D-09, D-38, D-43, D-47 applied
Session start (INSTRUCTION 1.2): Deep fuzz run 37303144897 on P1.8's code green (C-044), so P1.9
was built straight on `main`, with no branch.
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `repay(loanId)`, `nonReentrant`, `whenNotPaused`;
  reverts in order (D-48) `LoanNotFound` (no borrower stored), `LoanNotActive`, `NotBorrower`; no
  approval or terms check, so a revoked borrower repays; after the due date allowed until
  liquidated (D-09). Effects: status Repaid (principal, collateral, due date kept as a record),
  `lockedCredit -= collateral`, `totalLent -= principal`, `poolUsdc += principal`; emits
  `LoanRepaid` and `CollateralReleased`; then `safeTransferFrom(msg.sender, ...)` and the
  balance-delta check, `RepaymentShort(principal, received)` below the principal. No lint or
  Slither suppression: `reentrancy-events` did not fire, and pulling from `msg.sender` instead of
  the stored borrower cleared Slither's `arbitrary-send-erc20` (high), found during the gate.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: error
  `RepaymentShort(uint256 principal, uint256 received)`; the `repay` comment (order, revoked
  borrower, approval, events, USDC last).
- New: `contracts/test/unit/Repay.t.sol`: partition table, 27 tests: exact repayment with both
  events, only those two, exact net writes (state diff); repay then borrow the same principal
  again; at the due date, one second after, 1000 days after; three loans, repay the middle, the
  other two byte-identical and available credit up by exactly its collateral; id 0, one past the
  end, `uint256` max (`LoanNotFound`); repaid twice (`LoanNotActive`); six non-borrowers
  (`NotBorrower`); revoked borrower repays; paused; allowance short, balance short, token returns
  false, blacklisted (full rollback); fee on transfer (`RepaymentShort(800e6, 792e6)`); re-entry;
  three check-order tests; fuzz: any principal gives exactly the repayment's writes and restores
  `lockedCredit`, `totalLent` and `poolUsdc`, then borrows again; any other caller
  `NotBorrower`; any unissued id `LoanNotFound`. A defaulted loan needs `liquidate`: in the
  P1.11 loan matrix.
- Changed: `contracts/test/unit/Pool.t.sol`: two tests on real loans (O-033, P1.9 part): a
  repayment raises `poolUsdc` by exactly the principal and leaves the price alone;
  `withdrawAll` short of cash, the loan repaid, a second `withdrawAll` pays the rest exactly.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `repay` column (O-025), 11 of 13, 99 of
  117 cells: ApprovedAndSigned repays its own loan; ApprovedThenRevoked borrowed before the
  revocation and repays (nothing trapped, TS 2.2); everyone else `NotBorrower` on alice's loan.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 14 x 3 with `repay`.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `repay` (25 calls).
- Changed: `INSTRUCTION.md` P1.11: before code, the owner decides O-038.
- Changed: `contracts/.gas-snapshot`: 26 new lines (Repay 24, Pool 2); 268 changed; none
  removed. Over 10%: participant matrix 112,520,116 to 127,907,910 (+13.7%, 99 cells instead of
  90) and pause matrix 51,083,135 to 57,610,611 (+12.8%, 42 cells instead of 39); all others at
  most +4.7%.
- Changed (local, not pushed): `docs/decisions.md` D-48.
Size: `IndicoLedger` runtime 9,632 B to 10,304 B (+672 B), margin 14,272 B.
Slither, CI step 7 body (on a scratch copy, since Slither runs `forge clean`): exit 0, no IR
error, 4 findings, the same as P1.8 (`slither.log`).
Gate (logs in `docs/gate-logs/P1.9/`, Forge 1.8.3; red phase `red.log`: 27 of 27 failing on the
missing function). The first gate run was stopped after the Slither fix and rerun in full:
- G1 pass: 414 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 183/183, branches 58/58.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 414 passed each.
- G6 pass: three runs, 414 passed each.
- G7 pass: `ci` profile, 414 passed.
- G8 pass: `IndicoLedger` 10,304 B; snapshot check 375 passed.
- G9 pass, `G9.log`: 16 of 16 caught (on a scratch copy of `contracts/` with the same source and
  tests, then confirmed byte-identical to the real source by SHA-256).
- G13 pass (grep finds nothing).
- G10 pending: owner pushes.
Mutations (G9): M1 `LoanNotFound` removed; M2 status check removed (repaid twice panics on
underflow instead of the named error); M3 borrower check removed; M4 status not set; M5 collateral
not released; M6 `totalLent` not lowered; M7 `poolUsdc` not raised; M8 short-delivery check
removed; M9 `<` to `<=`; M10 a wei less pulled; M11 `nonReentrant` removed; M12 works while
paused; M13 `CollateralReleased` loan id 0; M14 `LoanRepaid` principal 0; M15 borrower checked
before status; M16 a revoked borrower refused. All caught.
Open items: O-025 now 99 of 117; O-033 P1.9 part done (P1.11 remains); raised O-038.
Commit: feat: repay the exact principal, revoked borrowers included, short delivery reverts (P1.9)

### C-046 · chore · `main` restored after a force-push by a stolen credential · 2026-10-06
Type: chore (incident)
Files: none changed in this repository's content.
- 2026-10-06 00:50:23 UTC: `main` was force-pushed from `2573a15` to `74165d0` under the owner's
  account, not by the owner. Part of an automated sweep that rewrote 21 of the account's
  repositories between 00:48 and 00:56 UTC. `74165d0` kept the original message and timestamp and
  added `.vscode/tasks.json` (a hidden task, run when the folder is opened in VS Code, executing a
  file disguised as a font under `contracts/lib/forge-std/public/fonts/`, a path that does not
  exist in forge-std), `.vscode/settings.json` (`task.allowAutomaticTasks: true`) and two
  `.gitignore` lines (`config.bat`, `node_modules`). `contracts/` and `.github/` were untouched;
  CI run 37396085377 ran on it and passed, since CI never opens an editor. Nothing was pulled,
  opened or executed locally.
- Response: the owner rotated credentials (the GitHub CLI token is revoked); pushes now go over SSH
  with a passphrase-protected key on one machine, and every commit is SSH-signed.
- Restore: P1.9's commit re-signed as `6cf395c` (content identical to the unsigned `aa99320`), then
  `git push --force-with-lease=main:74165d0`, which could replace only that commit. `main` is now
  `6cf395c`, verified by GitHub, with no `.vscode`.
- Ruleset `protect-default-branch` (id 24552584) on the default branch: deletion and force pushes
  blocked, signed commits required, no bypass. A stolen token alone can no longer rewrite `main`.
- G10 for `6cf395c` (P1.9): CI run 37403284404 green.
Commit: docs: record the force-push incident and the restore of main

### C-047 · P1.10 · extend · 2026-10-06
Type: feature
Decisions: D-49, D-50, D-51, D-52 (owner decided), D-53 (proposed, for approval at this gate);
D-13, D-26 applied
Session context: built on branch `p1.10` from `005e62f` under the branch rule; P1.9's Deep fuzz
run 37414986410 on `005e62f` (dispatched by the owner; the 02:00 UTC nightly did not start) is in
progress, and `p1.10` merges only once it is green.
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `extend(loanId)`, `whenNotPaused`, no USDC so no
  `nonReentrant`; reverts in order (D-49) `LoanNotFound`, `LoanNotActive`, `NotBorrower`,
  `NotApprovedUser` (a revoked borrower cannot extend, D-50), `ExtensionWindowNotOpen(dueDate -
  EXTENSION_WINDOW)`, `ExtensionWindowClosed`; no terms check, any signed version is enough
  (D-52). New due date `dueDate + TERM` (from the due date, never from now) and count, both
  computed in `uint256` and narrowed with `SafeCast` (D-51); writes loan slot 0 only; emits
  `LoanExtended(loanId, newDueDate, countAfter)`. Two `block-timestamp` lint suppressions on the
  window comparisons (D-53, proposed); `EXTENSION_WINDOW` imported.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the `extend` comment (order, D-50, D-52,
  event).
- New: `contracts/test/unit/Extend.t.sol`: partition table, 31 tests: at the window's opening
  (due + TERM, never now + TERM) with the exact event, only that event, exactly one net write
  (loan slot 0); at the due date; one second before the window, one after the due date, straight
  after opening; twice in one block; a loop of 100 in one block, every later call refused with
  the same error; 40 extensions warping into each window, count and due date exact; repay after
  extending; ids 0, one past the end, `uint256` max; a repaid loan; six non-borrowers; D-50:
  revoked cannot extend and can repay, revoke then re-approve extends again, revoked and past due
  still repays; D-52: borrower on an old terms version and on the current one; paused; D-51:
  count at 65,535 and a due date near 2^64 revert `SafeCastOverflowedUintDowncast`; four
  check-order tests, including `NotBorrower` before `NotApprovedUser` and `NotApprovedUser`
  before both window errors; fuzz: 1 to 10 extensions at fuzzed moments in each window (exact
  due, count and writes), any moment outside the window (named error, nothing changed), any other
  caller. A defaulted loan needs `liquidate`: in the P1.11 loan matrix.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `extend` column (O-025), 12 of 13, 108
  of 117 cells: ApprovedAndSigned extends; ApprovedThenRevoked `NotApprovedUser` (D-50);
  everyone else `NotBorrower`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 15 x 3 with `extend`.
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `extend` (26 calls).
- Changed: `INSTRUCTION.md` P1.13: D-53's two lines join the allowed list.
- Changed: `contracts/.gas-snapshot`: 28 new `ExtendTest` lines; 240 changed; none removed. Over
  10%: participant matrix 127,907,887 to 143,928,686 (+12.5%, 108 cells instead of 99) and pause
  matrix 57,610,567 to 64,091,657 (+11.2%, 45 cells instead of 42); all others at most +4.4%.
- Changed (local, not pushed): `docs/decisions.md` D-49 to D-53.
Size: `IndicoLedger` runtime 10,304 B to 10,743 B (+439 B), margin 13,833 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 5 findings: P1.9's four plus
`timestamp` (low) on the same two comparisons D-53 covers.
Deep cost: the three new fuzz tests took 38 s for 50,000 runs each locally, so about 1 to 2 hours
for the new shard at 5,000,000 runs, within D-42's limits.
Gate (logs in `docs/gate-logs/P1.10/`, Forge 1.8.3; red phase `red.log`: 30 of 31 failing on the
missing function; the one passing, a revoked borrower repaying after the due date, never calls
`extend`):
- G1 pass: 445 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 199/199, branches 64/64.
- G3 pass, G4 pass (with D-53's two lines): exit 0 each.
- G5 pass: seeds 1 and 2, 445 passed each.
- G6 pass: three runs, 445 passed each.
- G7 pass: `ci` profile, 445 passed.
- G8 pass: `IndicoLedger` 10,743 B; snapshot check 403 passed.
- G9 pass, `G9.log`: 16 of 16 caught (scratch copy, then byte-identical to the real source). The
  first attempt never ran: the mutation list, written by a script, had its newline escapes turned
  into real line breaks and failed to parse (INSTRUCTION 2, escape sequences); the source was
  untouched. Rewritten with the lines joined in code and stored as JSON.
- G13 pass.
- G10 pending: owner pushes `p1.10`.
Mutations (G9): M1 `LoanNotFound` removed; M2 status check removed; M3 borrower check removed; M4
approval check removed (D-50); M5 approval before borrower; M6 window opening `<` to `<=`; M7 due
date `>` to `>=`; M8 opening check removed; M9 closing check removed; M10 extended from now; M11
count not incremented; M12 count by plain `uint16` add (panic, D-51); M13 due date not written;
M14 event carries the old due date; M15 works while paused; M16 window opens a second early. All
caught.
Open items: O-025 now 108 of 117; O-038 also covers `extend` (a pause spanning a loan's whole
window makes extending impossible).
Commit: feat: extend by 90 days from the due date inside its window, approved borrowers only (P1.10)

### C-048 · P1.9 done · Deep fuzz green on P1.9 · 2026-10-06
Type: chore
Files: none changed.
- The scheduled 02:00 UTC Deep fuzz did not start on 2026-10-06 (no run in the list at 03:50 UTC).
  The owner dispatched it by hand after the run list showed nothing for this code.
- Deep fuzz pass: run 37414986410 on `005e62f` (P1.9's `6cf395c` plus C-046, docs only): `check`
  green, **17 of 17 shards green**. Each shard ends with the D-42 guard, which fails the shard if
  any fuzz test ran under 5,000,000 times, so every fuzz test, `Repay.t.sol`'s three included,
  ran 5,000,000 times. P1.9 is done (INSTRUCTION 1.2); `p1.10` may merge (branch rule). The job
  logs were not downloaded: the logs endpoint needs a signed-in client even on a public
  repository, and the CLI is signed out since C-046.
- Shard times (job wall minutes), against C-044:

  | Shard | C-044 | Actual |
  |---|---|---|
  | `Repay.t.sol` | new | 69.8 |
  | `Pool.t.sol` | 84.1 | 61.4 |
  | `AdminCredit.t.sol` | 33.3 | 43.5 |
  | `Membership.t.sol` | 29.4 | 37.6 |
  | `RequestLoan.t.sol` | 21.9 | 36.0 |
  | `RegisterAsset.t.sol` | 17.8 | 34.6 |
  | `Spend.t.sol` | 30.3 | 30.4 |
  | `SignTerms.t.sol` | 30.1 | 30.1 |
  | the other 9 | under 6 each | under 7 each |

  The longest shard is 70 minutes, 19% of its 360-minute limit. Times vary by up to about 2x
  between runs of the same code on the shared runners; estimates keep a margin for that.
Commit: docs: record P1.9 Deep fuzz green

### C-049 · P1.10 done · CI and Deep fuzz green on P1.10 · 2026-10-06
Type: chore
Files: none changed.
- D-53 approved by the owner: both lines, permanent, on the P1.13 allowed list; `liquidate`'s
  due-date check (P1.11) falls under it.
- G10: CI run 37480450830 on `ff7a6a1` (branch `p1.10`) green; after the owner's `--ff-only`
  merge, CI run 37490090252 on `ff7a6a1` (`main`) green, `docs/gate-logs/P1.10/G10-main.log`.
  Every step passed, Slither included; only the designed skips.
- Deep fuzz pass: run 37490235276 on `ff7a6a1`, dispatched by the owner, its commit checked
  against `main` when it appeared: `check` green, **18 of 18 shards green**; each shard's D-42
  guard passed, so every fuzz test, `Extend.t.sol`'s three included, ran 5,000,000 times. P1.10
  is done (INSTRUCTION 1.2).
- `Extend.t.sol` took 29.9 minutes, inside the 1 to 2 hours estimated in C-047. Longest shard
  `Repay.t.sol`, 68.9 minutes (19% of 360).
- Reading run results: with the CLI signed out since C-046, run and job status are read from
  GitHub's public REST API without a token (the repository is public; 60 requests an hour).
  Job logs need a signed-in client, so per-test run counts are not downloaded; the shard guard
  covers them.
Commit: docs: record P1.10 CI and Deep fuzz green

### C-050 · P1.11 · liquidate, grace after unpause, late extension, full loan and pool matrices · 2026-10-07
Type: feature
Decisions: D-54, D-55, D-56, D-57, D-58 (owner decided), D-53 (four more lines, owner approved),
D-59 (proposed, for approval at this gate); D-07, D-09, D-26, D-38 applied
Reopens P1.1 (`pause`, `unpause`) and P1.10 (`extend`): their tests and G9 mutations rerun inside
this gate (INSTRUCTION 1.3). Built on `main` (P1.10's Deep fuzz green, C-049).
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `liquidate(loanId)`, `whenNotPaused`, permissionless, the borrower included (D-56); reverts in
    order `LoanNotFound`, `LoanNotActive`, `NotYetDue(dueDate)` until `now > dueDate`,
    `LiquidationGracePeriod(lastUnpausedAt + 7 days)` until that has passed too (D-54, D-55);
    effects: status Defaulted, `lockedCredit[b] -= k`, `credit[b] -= k`, `totalCredit -= k`,
    `poolCredit += k`, `totalLent -= p`; no USDC moves; emits only `LoanDefaulted` (D-57).
  - New state `lastPausedAt`, `lastUnpausedAt` (`uint64`, one slot, slot 21). `pause` records
    `lastPausedAt` unless the pause starts inside the previous grace (merge rule, D-58);
    `unpause` records `lastUnpausedAt`; both emit `PauseTimesSet(lastPausedAt, lastUnpausedAt)`
    (D-59, proposed).
  - `extend`: after the due date it is also allowed when `dueDate >= lastPausedAt` and
    `now <= lastUnpausedAt + 7 days` (private `_lateExtensionAllowed`, D-58); the new due date is
    still the old one + 90 days.
  - Lint: four more `block-timestamp` lines under D-53 (two in `liquidate`, one in
    `_lateExtensionAllowed`, one in `pause`); D-18's `poolCredit` suppression deleted (O-020).
- Changed: `contracts/src/lib/Constants.sol`: `LIQUIDATION_GRACE = 7 days`.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: error `LiquidationGracePeriod(uint256)`;
  event `PauseTimesSet(uint64, uint64)`; views `lastPausedAt()`, `lastUnpausedAt()`; comments on
  `liquidate`, `extend`, `pause`, `unpause`.
- New: `contracts/test/unit/Liquidate.t.sol`: partition table, 30 tests: exact effects and event,
  only that event, exactly six net writes; available credit unchanged and spending afterwards up
  to exactly the same amount (one more reverts); share price down by exactly the principal; other
  loans and users untouched; at the due date, right after opening, inside the window, after three
  extensions (the extended due date, both sides); same block, repay then liquidate and liquidate
  then repay (`LoanNotActive`, one set of effects); twice; extend after; ids 0, one past the end,
  max; eight callers including the borrower, the ledger and USDC addresses, each named in the
  event; a revoked borrower's loan; paused; the grace: blocks 7 days, still at its end exactly,
  through one second later; repay during the grace; a short pause long after the due date still
  graces (the accepted cost in D-54); no grace before the first unpause; in one block during the
  grace liquidate is refused and the late extension goes through; the last loan defaults with
  shares outstanding (deposit and withdraw work, no division by zero, the old holder's shares worth
  under 1 wei); the `_default` clock test (O-021); four check-order tests; fuzz: succeeds exactly
  when past the due date and past the grace (exact writes, else nothing changed), any caller,
  credit plus pool credit conserved and available credit unchanged. Credit >= lockedCredit for
  every actor after every liquidation.
- New: `contracts/test/unit/LoanMatrix.t.sol`: the 180-cell loan matrix (IT 2.1) on real loans,
  its expected table as code, plus a size check.
- New: `contracts/test/unit/PoolStateMatrix.t.sol`: the 24-cell pool-state matrix (IT 2.4, O-034)
  on real loans and a real default; `FullyLent` x withdraw is the named `InsufficientLiquidity`.
- Changed: `contracts/test/unit/Extend.t.sol`: 13 late-extension tests (D-58): through to the
  grace end, one second after, overdue before the pause, due inside the grace after the unpause,
  due after the grace, two merged pauses, two separate pauses, two in one block (short pause: the
  second reverts `ExtensionWindowNotOpen(due + 90 days)`), a 190-day pause (three catch-up
  extensions, then the normal window), revoked (D-50), an old terms version (D-52), paused again;
  and a fuzz over pause start, length and call time.
- Changed: `contracts/test/unit/Pause.t.sol`: five pause-timestamp tests (first pause ever with
  both timestamps 0, unpause, merge inside the grace up to its last second, a new disruption one
  second after, exact writes); `PauseTimesSet` asserted; the two "emits nothing else" tests now
  expect two events; pause matrix 16 x 3 with `liquidate`, whose paused-then-unpaused cell
  reverts `LiquidationGracePeriod` by design.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `liquidate` column; all 13 columns,
  117 of 117 cells (O-025).
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `liquidate` (27 calls).
- Changed: `contracts/test/unit/Pool.t.sol`: every simulated loan replaced by real ones
  (`_lendOut`, `_repayLoan`; O-033).
- Changed: `contracts/test/helpers/Fixture.sol`: `SLOT_PAUSE_TIMES`; `_lendOut(lent, lost)` and
  `_repayLoan` replace `_simulateLend`, `_simulateRepay`, `_simulateDefault`, `LOAN_SINK` and
  `_writeUint`, deleted.
- Changed: `contracts/test/helpers/StateSnapshot.sol`: records both pause timestamps;
  `_expectPaused` and `_expectUnpaused` model them, the merge rule included. Forge starts the
  clock at 1, so a first pause in a test at time 1 sits inside a "grace" ending at 7 days and does
  not set `lastPausedAt`; on Base the clock is about 1.8 billion, so the contract needs no special
  case (D-54) and the dedicated tests run at a realistic time.
- Changed: `contracts/test/helpers/StateDiff.t.sol`: the slot check uses a real loan and covers
  the pause-times slot.
- Changed: `contracts/test/helpers/Matrix.sol`, `Actors.sol`: `LOAN_STATES` moved into
  `Matrix.sol` and used by `_loanDims` (O-013; kept in `Matrix.sol` so `Helpers.t.sol` still tests
  it without a ledger); `_loanInState(NonExistent)` returns `nextLoanId + 1`, the first id not yet
  issued since D-44 (it returned `nextLoanId`, the newest loan).
- Changed: `INSTRUCTION.md` P1.11 (O-038) and P1.13: the allowed suppressions now include D-53's
  six `block-timestamp` lines; D-18's `poolCredit` line is gone.
- Changed: `contracts/.gas-snapshot`: 49 new lines (Liquidate 29, Extend 12, Pause 5, LoanMatrix
  2, PoolStateMatrix 1); 317 changed; none removed. Over 10%: eleven `Pool.t.sol` tests +104% to
  +171% (real loans instead of storage writes, O-033); the slot check +34.5% (a real loan and an
  unpause); `test_unpauseEmitsNothingElse` +33.1% and two paused `extend` tests about +24% (pause
  and unpause now write the timestamps slot and emit `PauseTimesSet`); pause matrix +12.7% (48
  cells) and participant matrix +11.6% (117 cells).
- Changed (local, not pushed): `docs/decisions.md` D-54 to D-59; `docs/event-catalogue.md`
  (`PauseTimesSet`, topic0 from `cast keccak`).
Size: `IndicoLedger` runtime 10,743 B to 11,578 B (+835 B), margin 12,998 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings (`timestamp` low on the
deadline checks, `low-level-calls`, `naming-convention`); `constable-states` is gone now that
`poolCredit` is written.
Deep cost (20,000 local runs scaled by the CI ratio measured in P1.10): `Pool.t.sol` about 110
minutes (was 57, real loans), `Liquidate.t.sol` about 42, `Extend.t.sol` about 36; all under 31%
of 360.
Gate (logs in `docs/gate-logs/P1.11/`, Forge 1.8.3; red phase `red.log`: 90 failing, the new
function and views missing):
- G1 pass: 498 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 228/228, branches 70/70.
- G3 pass, G4 pass (no lint beyond the approved lines): exit 0 each.
- G5 pass: seeds 1 and 2, 498 passed each.
- G6 pass: three runs, 498 passed each.
- G7 pass: `ci` profile, 498 passed.
- G8 pass: `IndicoLedger` 11,578 B; snapshot check 452 passed.
- G9 pass, `G9.log`: 41 of 41 caught, on a scratch copy, then byte-identical to the real source.
- G13 pass.
- G10 pending: owner pushes.
Mutations (G9): `liquidate` L1 to L16 (works while paused; each check removed or shifted by one;
the grace ignoring the unpause; each of the five effects dropped; the principal burned instead of
the collateral; status Repaid; the event naming the wrong caller); pause and late path L17 to L25
(merge rule removed or `>=`; `lastUnpausedAt` not written; no event on unpause; late path removed;
pause start ignored; grace `<`; P1.1's pause open to anyone and unpause calling pause); P1.10's
sixteen `extend` mutations E1 to E16 rerun on the new code. All caught.
Found while building: the new liquidate fuzz had an empty `bound` range when `t == START`; fixed
by starting `t` at `START + 1`. A test error, not a contract one.
Open items: closed O-013, O-020, O-021, O-025, O-033, O-034, O-038.
Commit: feat: liquidate after the due date and a 7-day grace after any unpause, late extension after a pause (P1.11)

### C-051 · P1.11 done · CI and Deep fuzz green on P1.11; D-59 approved · 2026-10-07
Type: chore
Files: none changed in code.
- D-59 approved by the owner (`PauseTimesSet` on every `pause` and `unpause`).
- G10: CI run 37553979384 on `1017b5e` (`main`) green, `docs/gate-logs/P1.11/G10.log`.
- Deep fuzz pass: run 37554194027 on `1017b5e`, dispatched by the owner, its commit checked
  against `main` when it appeared: `check` green, **21 of 21 shards green**; each shard's D-42
  guard passed, so every fuzz test ran 5,000,000 times. P1.11 is done (INSTRUCTION 1.2).
- Shard times (job wall minutes) against the C-050 estimates: `Pool.t.sol` 91.0 (estimate about
  110, was 57 before its tests moved to real loans), `Liquidate.t.sol` 40.4 (about 42),
  `Extend.t.sol` 39.8 (about 36), `Repay.t.sol` 68.6; the longest is 25% of 360. The two new
  matrix files take under half a minute each.
- Raised O-039 (P1.13): run every test on a realistic clock instead of Forge's default of 1.
Open items: raised O-039.
Commit: docs: record P1.11 CI and Deep fuzz green; O-039 for P1.13

### C-052 · P1.12 · Views · 2026-10-07
Type: feature
Decisions: none new; D-38, D-45 applied. D-60 (account link) approved by the owner, built next.
Session start (INSTRUCTION 1.2): Deep fuzz run 37554194027 on P1.11's code green (C-051), so
P1.12 was built on `main`.
Files:
- Changed: `contracts/src/IndicoLedger.sol`: the eight views the interface declares (contract-spec
  5): `available` (credit minus the lock; `public`, used by `maxBorrow`), `maxBorrow`
  (`mulDivDown(available, LTV_BPS, BPS)`, so no overflow even for a merchant above 2^128),
  `collateralFor` (`mulDivUp(principal, BPS, LTV_BPS)`, the computation `requestLoan` uses, D-45;
  `MathOverflow` near 2^256, never a panic), `poolTotalAssets` (`poolUsdc + totalLent`),
  `poolAvailable` (`poolUsdc`), `sharesToAssets` and `assetsToShares` (the pool's existing
  conversions, rounded down, D-38), `maxWithdraw` (the claim capped by `poolUsdc`, exactly what
  `withdrawAll` pays). `sharesToAssets` and `assetsToShares` were declared but not listed in
  INSTRUCTION's P1.12; built here because `maxWithdraw` uses one and P1.13 makes the ledger
  inherit the interface (O-014). No suppression.
- New: `contracts/test/unit/Views.t.sol`: partition table, 18 tests: `available` for an unknown
  address, with a lock, unchanged by a default; `maxBorrow` exact values (0, 1, 2, 999_999_999,
  1_000e6), `requestLoan(maxBorrow)` opens and one wei more reverts, a credit near 2^256 without a
  panic; `collateralFor` exact values and `MathOverflow` at `uint256` max; the pool figures empty,
  deposited, lent with a default, fully lent; `maxWithdraw` with no shares; a direct transfer moves
  no figure (with a loan out, so the cap must come from `poolUsdc`); both share conversions at
  `uint256` max (a value, and the named `MathOverflow`); every view works while paused and writes
  nothing; fuzz: `maxBorrow` is the exact boundary for any credit, `collateralFor` is 1.25x
  rounded up, monotonic and equal to the loan's lock, `assetsToShares` equals what a deposit mints
  and `maxWithdraw` equals what `withdrawAll` pays, after any loss.
- Changed: `contracts/.gas-snapshot`: 15 new `ViewsTest` lines; 371 changed by dispatch only, at
  most 1.81%; none removed.
- Changed: `DECISION.md` open items: O-040 rewritten with the owner's notes, O-041 raised.
- Changed (local, not pushed): `docs/decisions.md` D-60 (approved, built in the next change).
Size: `IndicoLedger` runtime 11,578 B to 12,045 B (+467 B), margin 12,531 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings, the same as P1.11.
Gate (logs in `docs/gate-logs/P1.12/`, Forge 1.8.3; red phase `red.log`: 17 of 17 failing on the
missing views):
- G1 pass: 516 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 245/245, branches 70/70.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 516 passed each.
- G6 pass: three runs, 516 passed each.
- G7 pass: `ci` profile, 516 passed.
- G8 pass: `IndicoLedger` 12,045 B; snapshot check 467 passed.
- G9 pass, `G9.log`: 10 of 10 caught. The first full run (`G9-first.log`) missed V10
  (`maxWithdraw` capped by `balanceOf` instead of `poolUsdc`): no test had a claim above the cash
  while stray USDC sat in the ledger. The direct-transfer test now lends first, and the whole
  gate and all ten mutations ran again on the final tests.
- G13 pass.
- G10 pending: owner pushes.
Mutations (G9): V1 `available` ignores the lock; V2 `maxBorrow` rounds up; V3 ratio inverted; V4
`collateralFor` rounds down; V5 `poolTotalAssets` ignores loans; V6 `poolAvailable` counts loans;
V7 `sharesToAssets` converts the wrong way; V8 `assetsToShares` rounds up; V9 `maxWithdraw`
uncapped; V10 `maxWithdraw` capped by `balanceOf`. All caught.
Also in this change: the full-history secret scan rerun on 44 commits, clean; the same three
exposures as before (the author email of the root commit, the line naming a local notes file,
the attacker's commits still served by id).
Open items: raised O-041; O-040 updated.
Commit: feat: read views for credit, borrowing limit, collateral, pool figures and withdrawable amount (P1.12)

### C-053 · P1.12 done · CI and Deep fuzz green on P1.12 · 2026-10-07
Type: chore
Files: none changed in code.
- G10: CI run 37571780220 on `b64c867` (`main`) green.
- Deep fuzz pass: run 37571802464 on `b64c867`, dispatched by the owner: **22 of 22 shards
  green**, each shard's D-42 guard passed. P1.12 is done (INSTRUCTION 1.2). Longest shard
  `Pool.t.sol`, 99.5 minutes (28% of 360).
- The scheduled run 37590096420 the same morning found `b64c867` already green and skipped its
  deep jobs in 0.4 minutes, as D-31 intends.
Commit: docs: record P1.12 CI and Deep fuzz green

### C-054 · P1.2 reopened · D-60 · Each approved user wallet linked to one app account · 2026-10-07
Type: feature
Decisions: D-60 (owner approved, with the owner's additions: the reference is random, never
derived from personal data, owned by the backend, O-041; the full case table); D-20, D-22, D-23,
D-24, D-30 applied
Reopens P1.2 (INSTRUCTION 1.3): `setUserApproved` changes, so P1.2's tests and mutations rerun
inside this gate. Built on `main` after P1.12 (C-052, C-053).
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `setUserApproved(user, approved, accountRef)`; after
  `_admit` (zero address, the ledger or USDC address, role conflict), the private `_link`: an
  approval reverts `ZeroAccountRef` for a zero reference, `WalletAlreadyLinked(user, linkedRef)` if
  the wallet is linked elsewhere, `AccountAlreadyLinked(ref, linkedWallet)` if the account is;
  the first approval links both ways, permanently; a repeat with the same reference writes
  nothing. A revoke must name the wallet's own link (0 if never linked), else
  `AccountRefMismatch(user, linkedRef)`. New public state `accountRefOf`, `walletOfAccount`
  (slots 22 and 23). `UserApprovalSet` carries the reference, indexed. Merchants unchanged. The
  email never reaches the chain.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the new signature and its comment (the
  reference must be random, O-041); the event `UserApprovalSet(address indexed, bool, bytes32
  indexed)`; errors `ZeroAccountRef()`, `WalletAlreadyLinked(address, bytes32)`,
  `AccountAlreadyLinked(bytes32, address)`, `AccountRefMismatch(address, bytes32)`; views
  `accountRefOf(address)`, `walletOfAccount(bytes32)`.
- New: `contracts/test/unit/AccountLink.t.sol`: partition table, 22 tests, every row of D-60's
  table with its exact net writes: first approval (four writes); repeat approval (emits again,
  no write); revoke then re-approve with the same reference (the flag only, each time); with a
  different reference (`WalletAlreadyLinked`); a new wallet with the reference of a revoked or an
  approved wallet (`AccountAlreadyLinked`); zero reference (`ZeroAccountRef`); revoke with the
  wallet's own reference (the flag only), with zero or another reference (`AccountRefMismatch`);
  revoke a wallet never linked with zero (allowed, no write) and with a non-zero reference
  (`AccountRefMismatch(user, 0)`); a merchant's wallet (`ParticipantRoleConflict`, no link); five
  check-order tests; non-admins; fuzz: a first approval with any wallet and any reference writes
  exactly four slots; any sequence of approvals and revokes keeps the link one-to-one, both
  directions agreeing, a link never changing once made.
- Changed: `contracts/test/helpers/Fixture.sol`: `SLOT_ACCOUNT_REF_OF`, `SLOT_WALLET_OF_ACCOUNT`;
  `_accountRef(wallet)`, a fixed per-wallet reference for tests only (production references are
  random); `_approveUser` passes it, `_revokeUser` passes the wallet's stored link, read before
  the prank (an argument that is itself a call would take the prank).
- Changed: `contracts/test/helpers/StateSnapshot.sol`: the value snapshot also records each
  actor's link, so a stray link write fails every snapshot test.
- Changed: `contracts/test/helpers/StateDiff.t.sol`: both new slot constants checked against the
  getters.
- Changed: `contracts/test/unit/Membership.t.sol`: the user setter's calls pass the test reference
  on approval and the stored link on revoke, read with `vm.load` so a caller's `vm.expectRevert`
  is not taken by a call; the role fuzz expects the two link writes on a user's first approval.
  No assertion weakened.
- Changed: `contracts/test/unit/SignTerms.t.sol`, `Pause.t.sol`, `ParticipantMatrix.t.sol`,
  `Constructor.t.sol`: every `setUserApproved` call passes a reference.
- Changed: `contracts/.gas-snapshot`: 19 new `AccountLinkTest` lines; 133 changed; none removed.
  29 over 10%, all from this change: a user approval writes two more slots (about 44,000 gas the
  first time) and reads two more on every approval and revoke, and every value snapshot reads
  each actor's link. The largest, `test_adminOwnAddress_canBeApproved` +53.9%, is one first
  approval.
- Changed: `INSTRUCTION.md`: none. `DECISION.md` open items O-040 and O-041 (C-052).
- Changed (local, not pushed): `docs/decisions.md` D-60 approved with the case table;
  `docs/event-catalogue.md` `UserApprovalSet(address,bool,bytes32)`, topic0
  `0x813b7aca89556c5c342506e8b0d03b31ddf51fe9ac7f2b76de084c121324f3ce` (`cast keccak`), with the
  note that the reference is never derived from personal data.
Size: `IndicoLedger` runtime 12,045 B to 12,422 B (+377 B), margin 12,154 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings, the same as P1.12.
Found while building (test errors, none in the contract): the fixture's revoke passed
`ledger.accountRefOf(user)` as an argument after `vm.prank`, so the read took the prank; a
"not linked" assertion compared `walletOfAccount(0)` to the wallet; the exact-writes fuzz drew a
reference the fixture had already linked, now remapped (INSTRUCTION 1.2).
Gate (logs in `docs/gate-logs/D-60/`, Forge 1.8.3; red phase `red.log`: every suite that approves
a user in its setup failing on the missing three-argument function):
- G1 pass: 537 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 258/258, branches 76/76.
- G3 pass, G4 pass: exit 0 each (no new lint).
- G5 pass: seeds 1 and 2, 537 passed each.
- G6 pass: three runs, 537 passed each.
- G7 pass: `ci` profile, 537 passed.
- G8 pass: `IndicoLedger` 12,422 B; snapshot check 486 passed.
- G9 pass, `G9.log`: 20 of 20 caught, on a scratch copy, then byte-identical to the real source.
- G13 pass.
- G10 pending: owner pushes.
Mutations (G9): A1 zero reference accepted; A2 wallet-linked check removed; A3 account-linked
check removed; A4 revoke mismatch removed; A5 a repeat approval not recognised; A6 and A7 either
link not written; A8 the event without the reference; A9 the link checked before the role rules;
A10 the account checked before the wallet. P1.2's M1 to M10 rerun on the reopened code. All
caught.
Open items: none raised (O-040 and O-041 in C-052).
Commit: feat: link each approved user wallet to one app account by an opaque reference, one-to-one (D-60, P1.2 reopen)

### C-055 · D-60 done · CI and Deep fuzz green on the account link · 2026-10-08
Type: chore
Files: none changed in code.
- G10: CI run 37624857311 on `c16d796` (`main`, signed) green.
- Deep fuzz pass: run 37624883608 on `c16d796`, dispatched by the owner: `check` green, **23 of 23
  shards green**, each shard's D-42 guard passed. D-60 and the P1.2 reopen are done
  (INSTRUCTION 1.2). New shard `AccountLink.t.sol` 66.8 minutes; longest `Pool.t.sol` 78.5
  minutes (22% of 360).
Commit: docs: record D-60 CI and Deep fuzz green

### C-056 · P1.13 · Close-out: interface inherited, negative space, re-entry, realistic clock · 2026-10-08
Type: feature (tests, one inheritance line, CI clean-up)
Decisions: D-61, D-62 (owner decided); D-63, D-64 recorded for the two changes that follow
Session start (INSTRUCTION 1.2): Deep fuzz run 37624883608 on D-60's code green (C-055). Built on
`main`. The interface freeze is not part of this change: it waits for D-63 and D-64 (INSTRUCTION
P1.13, freeze step).
Files:
- Changed: `contracts/src/IndicoLedger.sol`: inherits `IIndicoLedger` (O-014), so the compiler
  proves every interface function is implemented with the same signature and mutability; header
  comment updated. Runtime size unchanged (12,422 B).
- Changed: `contracts/src/lib/Math.sol`: the dead `slither-disable-next-line unused-return` line
  deleted (D-61, O-029); comment only, bytecode identical. Probe in
  `docs/lint-probes/slither-unused-return/` (local); the code change to use if a newer Slither flags
  it is written in D-61.
- New: `contracts/test/unit/NegativeSpace.t.sol`: partition table, 8 tests (IT 5): a list of one
  call for each of the ledger's 68 functions, checked against the compiled ABI's
  `methodIdentifiers`, so a function added later fails until listed; unknown selectors, an ERC-20
  selector, a `rescueTokens` selector and a 3-byte call revert empty, nothing changed; raw ETH
  reverts; every function one byte short reverts empty, nothing changed; every function with 100
  bytes appended, the last 20 the admin's address, gives the same success, return data and net
  writes (an ERC-2771-style suffix never changes who acts); every function sent 1 wei reverts; a
  stray ERC-20 sent to the ledger writes no ledger slot and no function moves it; the re-entry cross
  product, 5 USDC functions (`deposit`, `withdraw`, `withdrawAll`, `requestLoan`, `repay`) x 18
  targets re-entered by the token: the guard on the five guarded functions, the target's own
  refusal as the token address on the rest, the outer call rolled back whole; inside `repay` loan 1
  is already Repaid and inside `requestLoan` loan 2 already exists (effects before the transfer);
  `signTerms` is the one target the token may call, and the outer call then completes.
- Changed: `contracts/foundry.toml`: `fs_permissions` read on `./out`, for the ABI check.
- Changed: `contracts/test/helpers/Fixture.sol`: `FixtureBase.setUp` warps to `1_700_000_000`
  first (D-62, O-039).
- Changed: `.github/workflows/ci.yml`, `.github/workflows/deep.yml`: the Phase-0 skip step deleted
  (O-023); both parse.
- Changed: `INSTRUCTION.md` P1.13: the handover list in full (the owner's items, the memo rule
  O-043); the freeze step blocked on O-040, O-008, O-042; the tag `interface-v1.0.0` closes O-003.
- Changed: `contracts/.gas-snapshot`: 8 new `NegativeSpaceTest` lines; 37 changed; none removed.
  18 over 10%, every one by exactly +20,144 gas: the first pause now records `lastPausedAt` (D-62).
  The largest, `PauseTest:test_pauseEmitsNothingElse`, +30.6%.
- Changed (local, not pushed): `docs/decisions.md` D-61 to D-64.
- Checked, already present: `adminDebitCredit` cannot reach locked credit at the exact boundary,
  `RequestLoanTest.test_partlyLocked_debitExactlyUnlocked_succeeds` (available + 1 reverts
  `InsufficientAvailableCredit(500e6 + 1, 500e6)`, nothing changed; exactly available succeeds and
  leaves credit equal to the lock).
Suppressions: `grep -rnE "forge-lint: disable|slither-disable" src/` finds 14 lines, exactly the
allowed list: D-30 (2), D-40 (4), D-46 (2), D-53 (6).
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings, the same as P1.12.
Gate (logs in `docs/gate-logs/P1.13/`, Forge 1.8.3):
- G1 pass: 545 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 258/258, branches 76/76.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 545 passed each.
- G6 pass: three runs, 545 passed each.
- G7 pass: `ci` profile, 545 passed.
- G8 pass: `IndicoLedger` 12,422 B; snapshot check 494 passed.
- G9 pass, `G9.log`: 7 of 7 caught by `NegativeSpace.t.sol`, plus one refused by the compiler; on a
  scratch copy, then byte-identical to the real source.
- G13 pass.
- G10 pending: owner pushes.
Mutations (G9): N1 a `receive` (raw ETH accepted); N2 a `fallback` (unknown selectors and short
calldata accepted); N3 a `rescueTokens` function (69 functions against a list of 68); N5 `repay`
without `nonReentrant`; N6 `repay` marks the loan Repaid after the transfer; N7 `requestLoan`
pays out before storing the loan; N8 `spend` reading the payer from trailing calldata. All caught.
N4 (`deposit` made payable) does not compile: an override cannot change an interface function's
mutability, which O-014 now enforces.
Open items: closed O-014, O-023, O-029, O-039, O-042 (owner confirmed: `adminIssueCredit` with a
payment memo, no new function); raised O-043; O-008 and O-040 decided (D-63, D-64), closed by the
changes that build them.
Commit: test: P1.13 close-out, ledger inherits its interface, negative space and re-entry cross product, realistic test clock

### C-057 · P1.13 done, freeze pending · CI and Deep fuzz green on P1.13 · 2026-10-08
Type: chore
Files: none changed in code.
- G10: CI run 37723805647 on `99018f8` (`main`, signed) green.
- Deep fuzz pass: run 37723815035 on `99018f8`, dispatched by the owner: **25 of 25 shards
  green**, each shard's D-42 guard passed. P1.13 is done except the freeze step, which waits for
  D-63 and D-64. New shard `NegativeSpace.t.sol` under a minute; longest `Pool.t.sol` 89.1
  minutes (25% of 360).
Commit: part of the D-63 commit.

### C-058 · P1.5 reopened · D-63 · `adminDebitCredit` may debit a merchant · 2026-10-08
Type: feature
Decisions: D-63 (owner decided, O-008: Cash Reconciliation); D-32 changed for the debit only;
D-27, D-33 unchanged (issuing stays users only)
Reopens P1.5 (INSTRUCTION 1.3): its mutations rerun in this gate. Built on `main` after P1.13's
Deep fuzz run went green (C-057). A freeze blocker (INSTRUCTION P1.13).
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `_checkCreditTarget(user, amount, merchantAllowed)`;
  `adminDebitCredit` passes `true`, so a merchant, approved or revoked, may be debited up to its
  balance (a merchant never has locked credit); `adminIssueCredit` passes `false`, unchanged. Any
  other address still reverts `NotAUser(account)`; error, check order and `CreditBurned`
  unchanged, so the backend's error map and indexer need no change.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the two functions' comments (merchant on
  debit; the memo is public and opaque, O-043).
- Changed: `contracts/test/unit/AdminCredit.t.sol`: partition table updated; the "not a user"
  test keeps both merchants refused on issue and drops them from debit; new: a target matrix over
  all nine participant states (IT 2.2) for both functions (issue succeeds for the three user
  states only; debit passes the role check for user and merchant states, then
  `InsufficientAvailableCredit(1, 0)` on an empty balance, and is `NotAUser` otherwise); a merchant
  debit with exact state and exactly one exact `CreditBurned`; the whole balance; the balance plus
  one (`InsufficientAvailableCredit(b + 1, b)`, nothing changed); a revoked merchant; issue to a
  merchant holding credit still `NotAUser`; fuzz: any merchant debit within the balance writes
  exactly its credit and `totalCredit`, any amount above it is the named revert.
  The participant matrix (IT 2.2) is by caller and only the admin may call either function, so its
  cells do not change; the new target matrix covers the change.
- Changed: `contracts/.gas-snapshot`: 6 new `AdminCreditTest` lines; 83 changed; none removed. One
  over 10%: `test_user_notAUser_bothFunctions` -12.0%, two fewer refused calls. The rest move by
  dispatch only.
- Changed (local, not pushed): `docs/decisions.md` D-63; `docs/event-catalogue.md`
  (`CreditBurned` may name a merchant).
Found while building (test errors, none in the contract): the target matrix built the revoked user
a second time (`AlreadySigned`); the event test mixed `expectEmit` with `recordLogs`, which
counted the event twice. Both fixed before the gate.
Size: `IndicoLedger` runtime 12,422 B to 12,495 B (+73 B), margin 12,081 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings, unchanged.
Gate (logs in `docs/gate-logs/D-63/`, Forge 1.8.3; red phase `red.log`: 7 failing, every one on
`NotAUser` for a merchant debit, after the test error above was fixed):
- G1 pass: 553 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 260/260, branches 76/76.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 553 passed each.
- G6 pass: three runs, 553 passed each.
- G7 pass: `ci` profile, 553 passed.
- G8 pass: `IndicoLedger` 12,495 B; snapshot check 500 passed.
- G9 pass, `G9.log`: 16 of 16 caught, on a scratch copy, then byte-identical to the real source.
- G13 pass.
- G10 pending: owner pushes.
Mutations (G9): P1.5's M1 to M11 rerun on the new code; B1 issue accepts a merchant; B2 debit
refuses a merchant (D-32 as before); B3 debit accepts any address; B4 debit refuses a revoked
merchant; B5 a merchant debit skips the balance check. All caught.
Open items: closed O-008 (for this contract: the admin may debit a merchant's credit; no
redemption path is built).
Commit: feat: adminDebitCredit may debit a merchant for cash reconciliation, issuing stays users only (D-63, P1.5 reopen)

### C-059 · D-63 done · CI and Deep fuzz green on the merchant debit · 2026-10-09
Type: chore
Files: none changed in code.
- G10: CI run 37745111746 on `68ea7d3` (`main`, signed) green.
- Deep fuzz pass: run 37745144839 on `68ea7d3`, dispatched by the owner: **25 of 25 shards
  green**, each shard's D-42 guard passed. D-63 and the P1.5 reopen are done. Longest
  `Pool.t.sol` 101.8 minutes (28% of 360).
- The scheduled run 37747914866 also ran in full on the same commit and passed: it started while
  the dispatched run was still going, so no green run existed yet for D-31 to skip on.
- Correction to C-058: closing O-008 dropped its owner column in the open-items table; restored.
Commit: part of the D-64 commit.

### C-060 · D-64 · The admin can move a user's account to a new wallet · 2026-10-09
Type: feature
Decisions: D-64 (owner decided, O-040: option B, no delay); D-22, D-23, D-24, D-30, D-32, D-60,
D-63 applied
Built on `main` after D-63's Deep fuzz run went green (C-059). The last freeze blocker
(INSTRUCTION P1.13).
Files:
- Changed: `contracts/src/IndicoLedger.sol`: `adminMoveAccount(oldWallet, newWallet,
  accountRef)`, `ADMIN_ROLE`, not `whenNotPaused` (D-24). Reverts, in order, `ZeroAddress` (either
  wallet), `NotAUser(oldWallet)` (not a user, approved or revoked), `AccountRefMismatch(oldWallet,
  linkedRef)`, `AccountHasLockedCredit(oldWallet, locked)`, `InvalidParticipant(newWallet)` (the
  ledger or USDC), `WalletNotFresh(newWallet)` (ever approved in any role). Moves the whole credit
  balance (`totalCredit` unchanged), the link both ways and the approval; the old wallet loses all
  three and its role becomes `ROLE_RETIRED`, so `_admit` refuses every later approval of it with
  `ParticipantRoleConflict` and `_checkCreditTarget` refuses it with `NotAUser`. No terms
  signature moves. Emits `AccountMoved(oldWallet, newWallet, accountRef, creditMoved)`. One D-30
  `missing-events-access-control` suppression on `approvedUser[oldWallet] = false`, for the
  owner's approval (D-64 "as built").
- Changed: `contracts/src/lib/Constants.sol`: `ROLE_RETIRED = 3`.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the function and its comment; event
  `AccountMoved(address indexed, address indexed, bytes32 indexed, uint256)`; errors
  `AccountHasLockedCredit(address, uint256)`, `WalletNotFresh(address)`.
- New: `contracts/test/unit/AccountMove.t.sol`: partition table, 29 tests: exact net writes of a
  move (nine slots with credit, seven without; `approvedUser[old]` not written when already
  revoked), exactly one exact `AccountMoved`; credit at the cap; revoked old wallet; while paused;
  after a repaid loan (the old loan keeps its borrower) and after a default (the rest moves); a
  second move; zero on either side; five non-users as the old wallet, a retired one included;
  zero, another user's and a random reference; locked credit, then the same move once repaid; the
  ledger and USDC as the new wallet; six non-fresh new wallets (user, revoked user, merchant,
  revoked merchant, retired, the old wallet itself); six non-admins; five check-order tests; the
  retired wallet can never be approved (either role, any reference), credited or debited, can
  still be revoked with its empty link, and cannot spend or borrow; the reference cannot link a
  third wallet; the new wallet cannot spend or borrow before signing, can after, and a signature
  it made on its own stands; the new wallet can be revoked and re-approved with the reference;
  fuzz: any balance up to the cap and any fresh wallet, exact writes and `totalCredit` unchanged.
- Changed: `contracts/test/unit/ParticipantMatrix.t.sol`: `adminMoveAccount` column, 14 x 9 = 126
  cells: only Admin moves bob's account, everyone else is denied `ADMIN_ROLE`.
- Changed: `contracts/test/unit/Pause.t.sol`: pause matrix 17 x 3 with `adminMoveAccount`, which
  works while paused (D-24).
- Changed: `contracts/test/unit/Constructor.t.sol`: the no-USDC sweep gains `adminMoveAccount`
  (28 calls).
- Changed: `contracts/test/unit/NegativeSpace.t.sol`: the call list has 69 functions (the ABI check
  forces it); the re-entry cross product is 5 x 19, the token re-entering `adminMoveAccount`
  denied `ADMIN_ROLE`.
- Changed: `INSTRUCTION.md` P1.13: D-30's allowed lines are three (`setUserApproved`,
  `setMerchantApproved`, `adminMoveAccount`).
- Changed: `contracts/.gas-snapshot`: 28 new `AccountMoveTest` lines (its 28 non-fuzz tests); 399
  changed; none removed; none over 10% (dispatch, the two larger matrices and the
  longer sweep).
- Changed (local, not pushed): `docs/decisions.md` D-64 "as built"; `docs/event-catalogue.md`
  `AccountMoved(address,address,bytes32,uint256)`, topic0
  `0x665a0aa1ae60afd89772604854caec2b29731be5cd08d00f66cdd7e7c6a25d09` (`cast keccak` and
  `forge inspect ... events`), with what it changes in state.
Suppressions: 15 lines in `src/`, the allowed list: D-30 (3), D-40 (4), D-46 (2), D-53 (6).
Size: `IndicoLedger` runtime 12,495 B to 13,042 B (+547 B), margin 11,534 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 7 findings, unchanged.
Gate (logs in `docs/gate-logs/D-64/`, Forge 1.8.3; red phase `red.log`: 29 of 29 failing against a
reverting stub, the only way to compile now that the ledger inherits the interface):
- G1 pass: 582 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 283/283, branches 82/82.
- G3 pass, G4 pass (with the D-30 line): exit 0 each.
- G5 pass: seeds 1 and 2, 582 passed each.
- G6 pass: three runs, 582 passed each.
- G7 pass: `ci` profile, 582 passed.
- G8 pass: `IndicoLedger` 13,042 B; snapshot check 528 passed.
- G9 pass, `G9.log`: 18 of 18 caught, on a scratch copy, then byte-identical to the real source.
- G13 pass.
- G10 pending: owner pushes.
Incident (INSTRUCTION 2, crash rule): the session ended while G9 ran, after X8. The real source
matched its backup by SHA-256 (mutations run only on a scratch copy); no blank files; no forge
process left. The scratch copy still held X9 and was restored from the backup and checked before
G9 ran again from the start; the interrupted log is kept as `G9-interrupted.log` (8 of 8 caught).
Mutations (G9): X1 open to anyone; X2 zero new wallet accepted; X3 old wallet need not be a user;
X4 reference not checked; X5 locked credit not checked; X6 the ledger or USDC accepted; X7 USDC
accepted; X8 new wallet need not be fresh; X9 old credit not zeroed; X10 credit not moved; X11 old
wallet stays approved; X12 old wallet not retired; X13 old link not cleared; X14 the account still
points at the old wallet; X15 new wallet gets no role; X16 event carries no amount; X17 retired
means none (the old wallet approvable again); X18 blocked while paused. All caught.
Open items: closed O-040. With O-008 (C-058) and O-042 (C-056) closed, nothing blocks the freeze.
Commit: feat: admin moves a user account to a fresh wallet for a lost wallet, old wallet retired for good (D-64)

### C-061 · D-64 done · CI and Deep fuzz green on the account move · 2026-10-09
Type: chore
Files: none changed in code.
- G10: CI run 37902219553 on `de1984d` (`main`, signed) green.
- Deep fuzz pass: run 37902270802 on `de1984d`, dispatched by the owner: **25 of 25 shards
  green**, each shard's D-42 guard passed. D-64 is done; nothing blocks the freeze. New shard
  `AccountMove.t.sol` 55.8 minutes; longest `Pool.t.sol` 90.1 minutes (25% of 360).
- The scheduled run 37903112682 again ran in full on the same commit (green), starting eight
  minutes after the dispatch, before any green run existed for D-31 to skip on. The second time
  in a row (C-059): a dispatch shortly before the nightly doubles the run.
Commit: part of the freeze commit.

### C-062 · P1.13 freeze · Backend handover, interface 1.0.0 · 2026-10-09
Type: docs (handover generated from the ABI; `src/` and `test/` unchanged)
Decisions: D-64's D-30 lint line approved by the owner (2026-10-09); D-19, D-38, D-54, D-58, D-60,
D-63, D-64 described for the backend
Session start (INSTRUCTION 1.2): Deep fuzz run 37902270802 on D-64's code green (C-061). The
three freeze blockers are settled (O-040 C-060, O-008 C-058, O-042 C-056).
Files:
- New: `handover/build.py`: generates the four files below from `forge inspect IndicoLedger
  abi|errors|events`, so they cannot drift from the contract. Every ABI error must have a
  plain-English message and every event an effect, and every entry must be in the ABI, or it
  exits 1. `--check` exits 1 if a written file differs from what the contract gives; `--gas`
  also writes `gas.md`.
- New: `handover/abi/IndicoLedger.json`: the full ABI (69 functions, 28 events, 50 errors).
- New: `handover/client/indicoLedger.ts`: `INTERFACE_VERSION`, `indicoLedgerAbi` (`as const`, so
  viem infers every argument and return type) and `indicoLedgerErrors` (selector to name and
  message). No wrapper: viem's `encodeFunctionData`, `decodeErrorResult` and `decodeEventLog` take
  the ABI directly.
- New: `handover/errors.json`: 52 entries, selector, name, signature, arguments, message: the 50
  ABI errors (`DivisionByZero` and `MathOverflow` are declared twice with one selector each) plus
  `Error(string)` and `Panic(uint256)`, since Circle's USDC reverts with strings and a panic must be
  reported, never shown.
- New: `handover/events.json`: 28 events, topic0, indexed and data fields, read-model effect.
- New: `handover/gas.md`: per-function gas from `forge test --gas-report`, median and worst seen,
  with what those numbers do and do not mean (refused calls included; not an upper bound; always
  `eth_estimateGas` before the user signs, U-11). Not covered by `--check`: fuzz inputs move it.
- New: `handover/README.md`: version and freeze rule; how to use the client; deployment parameters
  (Circle's native USDC on Base `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` and Base Sepolia
  `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, checked on Circle's page 2026-10-09; the Safes
  and ledger addresses at P3.1); the 3-day two-step admin transfer and what an unexpected
  `DefaultAdminTransferScheduled` means (D-19); the views to call; the backend rules (random
  `accountRef` O-041, opaque memo O-043, two-step merchant deposit, direct transfers lost D-38,
  permanent roles, revocation never traps money, the account move D-64, merchant terms O-031);
  what the pause blocks and the grace and late-extension dates from `PauseTimesSet` (D-54, D-58,
  D-59); loan timing; the invariants I1 to I14 plus L1, L2 (the account link) and C1 (the credit
  cap), for the indexer to check itself.
- Changed: `.github/workflows/ci.yml`: step 2b, `python3 ../handover/build.py --check` after the
  build, so a contract change without a regenerated handover fails CI.
- Changed: `INSTRUCTION.md` P1.13: the freeze step's blockers settled; the handover's location.
- Changed (local, not pushed): `docs/decisions.md` D-64, the D-30 line approved.
Checks:
- `build.py` then `--check`: current. Three negative checks, each exit 1 for its own reason: a
  stale `errors.json` (one byte appended), a missing message (`WalletNotFresh` removed), a missing
  effect (`AccountMoved` removed); restored and current again.
- The CI step body run locally with `FOUNDRY_PROFILE=ci`: current. YAML parses.
- Spot check: `NotAUser` selector `0x9c363e25` equals the revert bytes the tests see;
  `AccountMoved` topic0 equals C-060's two computations.
- Not done: the TypeScript file was not type-checked (no viem installed locally, and nothing was
  downloaded for it); it is the ABI as a literal plus one record, and the backend's build checks it.
- `forge fmt --check` exit 0; `contracts/` unchanged, so the D-64 gate (C-060) stands.
Open items: closed O-041, O-043 (both in the README's backend rules). O-003 closes when the owner
tags `interface-v1.0.0`.
Commit: docs: backend handover for interface 1.0.0, generated from the ABI and checked in CI (P1.13 freeze)

### C-063 · P1.13 done · Interface 1.0.0 frozen and tagged · 2026-10-10
Type: chore
Files: none changed in code.
- G10: CI run 37980867757 on `c24f5a1` (`main`, signed) green, step 2b (handover current) included;
  CI run 37980873995 for the tag push, same commit, green.
- The owner tagged `c24f5a1` `interface-v1.0.0` (signed tag, ED25519 key verified locally) and
  pushed it. From here the interface is frozen: a change needs a decision entry and a version bump
  (INSTRUCTION P1.13). Level 1 is complete.
- No Deep fuzz run needed: `contracts/` unchanged since `de1984d`, green in run 37902270802 (C-061).
Open items: closed O-003 (`interface-v1.0.0` replaces the lost `interface-v0.2.0`).
Commit: part of the O-012 commit.

### C-064 · chore · O-012 · checkout v5, runners pinned to Ubuntu 24.04 · 2026-10-10
Type: chore
Decisions: none (owner's instruction: its own change, before GitHub moves `ubuntu-latest` on
2026-10-19)
Files:
- Changed: `.github/workflows/ci.yml` (one job), `.github/workflows/deep.yml` (`check` and `deep`):
  `actions/checkout@v4` to `@v5`; `runs-on: ubuntu-latest` to `ubuntu-24.04`, so the image change
  cannot alter the toolchain without a commit. Moving to Ubuntu 26 is a later, separate change.
- Checked: `checkout@v5`, `setup-python@v6` and `foundry-toolchain@v1` all declare `node24` in their
  `action.yml`, so no step runs on the deprecated Node 20. `checkout` has newer majors (v7); v5 is
  the version the owner chose.
Gate (`docs/gate-logs/O-012/gate.log`): both workflows parse; `deep-should-run.test.sh` and
`deep-runs-guard.test.sh` all `ok`, exit 0; `forge fmt --check` exit 0; `forge build --deny
warnings` exit 0; `handover/build.py --check` current. `contracts/` unchanged, so the D-64 gate
(C-060) stands.
- G10 pending: owner pushes. `deep.yml` changed, so by D-31 the next nightly runs the full deep job
  on unchanged contracts; nothing needs dispatching by hand.
Open items: closed O-012.
Commit: ci: actions/checkout v5 and runners pinned to ubuntu-24.04 (O-012)

### C-065 · P2.1 · Invariant handler and permissive invariants · 2026-10-10
Type: feature (tests, Deep workflow and guard; `src/` unchanged)
Decisions: D-65 (owner decided: I11 stated exactly), D-66 (proposed: I12 includes liquidation, for
approval at this gate); D-38, D-42 applied
Session start (INSTRUCTION 1.2): G10 for C-064, CI run 37994095680 on `498278f` green, on the
`ubuntu-24.04` runner. Last finished Deep fuzz run 37903112682 on `de1984d` green; `contracts/` is
unchanged since, apart from this change.
Files:
- New: `contracts/test/invariant/Handler.sol`: 20 actions over 5 app accounts, 3 merchants, 2
  outsiders and 10 fresh wallets: `registerAsset` (types 0 to 7, the cap, a reused hash),
  `adminIssue`, `adminDebit` (users and merchants, D-63), `spend`, `deposit`, `withdraw`,
  `withdrawAll`, `donate` (a direct USDC transfer, D-38), `requestLoan`, `repay`, `extend`,
  `liquidate` (any caller), `setUser` and `setMerchant` (approve or revoke, sometimes the wrong
  reference or address), `newTermsVersion`, `signTerms`, `moveAccount` (D-64), `togglePause`, `warp`
  (up to 120 days) and `warpToEdge` (a loan's window opening, due date, due date + 1, grace end, grace
  end + 1, due date + 90 days). Callers come mostly from the right set and 1 time in 8 from anyone;
  amounts are tilted to the edges (exactly available, available + 1, the whole credit, maxBorrow,
  the pool's cash). Refused calls are not swallowed: the revert reaches Forge, which counts it per
  action. After every successful call the handler records, never asserts (an assert would be an
  ignored revert): every tracked address's credit changed by exactly the action's own amount and
  nothing else (I8, I12, D-66); spend and debit never below locked credit (I9); no withdrawal above
  `poolUsdc` (I10); the share-price rules of D-65 (I11).
- New: `contracts/test/invariant/Invariants.t.sol`: I1, I2, I3, I4 with I5, I6 with I13, I7, the
  per-call rules (I8 to I12), I14, L1, L2, C1, one `invariant_` function each (I4/I5 and I6/I13
  share a loop).
- Changed: `contracts/test/unit/Pool.t.sol`: `test_withdrawAll_shortOfCash_afterLoss_burnRoundsUp`,
  found by this gate's G9: with the burn for a short-of-cash `withdrawAll` rounded down (P7), no
  test failed, unit or invariant. Now an inexact case asserts the burn is exactly `mulDivUp`.
- Changed: `contracts/foundry.toml`: `[profile.deep.invariant] runs = 5_000`, depth 256: Deep runs
  the invariant file as two shards of 5,000 with different seeds, 10,000 runs in all.
- Changed: `.github/workflows/deep.yml`: the shard list gives each `test/invariant/` file twice,
  `<file>@1` and `<file>@2`; the deep step runs such an entry with `--fuzz-seed`, and its guard step
  passes the invariant minimums.
- Changed: `.github/scripts/deep-runs-guard.sh`: optional `<minimum invariant runs> <depth>`; with
  them, each invariant campaign line must show at least those runs and runs x depth calls, and a
  missing one fails. Without them, unchanged.
- Changed: `.github/scripts/deep-runs-guard.test.sh`: 5 new cases, 14 in all, all `ok`. On the real
  measurement log the guard passes at `100 256` and fails at `101 256`, naming the campaign.
- Changed: `.github/workflows/ci.yml` step 6 and its comment: the gas snapshot excludes invariant
  tests (`--no-match-test 'testFuzz|invariant'`), whose revert counts change from run to run;
  without this, CI's gas check would fail on every run.
- Changed: `handover/README.md`: the I11 and I12 rows (D-65, D-66).
- Changed: `contracts/.gas-snapshot`: one new line (the Pool test); 26 Pool lines +22 gas each, the
  test contract has one more function. Nothing else.
- Changed (local, not pushed): `docs/decisions.md` D-65, D-66; `docs/contract-spec.md` section 9
  (I8, I11, I12).
Measured (`docs/gate-logs/P2.1/measure-*.log`), local, depth 256: 50 runs 75.9 s, 100 runs
124.6 s, so about 1 s a run once warm and about 2.7 hours for 10,000 runs in one process (each
campaign is single-threaded: CPU time equals wall time). Two seed shards of 5,000 are about 1.4
hours each locally, the D-42 estimate with CI margin under 40% of 360 minutes each; one shard of
10,000 could reach 70% to 80%.
Per-action calls and refusals (`G1-rerun.log`, 256 runs x depth 128, 32,768 calls): registerAsset
1,570 / 1,008; adminIssue 1,631 / 479; adminDebit 1,590 / 1,358; spend 1,606 / 1,438; deposit
1,636 / 604; withdraw 1,627 / 1,407; withdrawAll 1,626 / 1,302; donate 1,645 / 0; requestLoan 1,652
/ 1,500; repay 1,608 / 1,541; extend 1,644 / 1,634; liquidate 1,638 / 1,607; setUser 1,720 / 657;
setMerchant 1,608 / 332; newTermsVersion 1,658 / 0; signTerms 1,679 / 590; moveAccount 1,661 / 850;
togglePause 1,715 / 52; warp 1,625 / 0; warpToEdge 1,629 / 0. Every action succeeds; extend
(10) and liquidate (31) are the rarest, so time does cross the 90-day term and the grace. A probe
of 6,000 calls showed the refusals are the intended ones (pause, closed loans, missing approval,
credit or cash).
Gate (logs in `docs/gate-logs/P2.1/`, Forge 1.8.3):
- G1 pass: 583 passed, 0 failed, 0 skipped, exit 0; after the Pool test, `G1-rerun.log` 584 passed.
- G2 pass: src lines 283/283, branches 82/82.
- G3 pass, G4 pass: exit 0 each (G3 rerun after the Pool test, exit 0).
- G5 pass: seeds 1 and 2, 583 passed each.
- G6 pass: three runs, 583 passed each.
- G7 pass: `ci` profile, 583 passed.
- G8 pass: `IndicoLedger` 13,042 B, unchanged; snapshot check 529 passed after regeneration.
- G9 pass, `G9.log`: 11 mutations of `src/IndicoLedger.sol`, run against `test/invariant/` only at
  64 runs: P1 repay forgets `totalLent` (I2); P2 liquidate does not burn credit (I6, credit delta);
  P3 liquidate forgets `totalLent` (I2, I11); P4 locks the principal (I4); P5 spend ignores the lock
  (I3, I9); P8 move leaves the old link (L1, L2); P9 deposit books 1 wei extra (I14, I11); P10 debit
  forgets `totalCredit` (I6); P11 withdrawal leaves `poolUsdc` (I14). All caught. P6 (withdraw burns
  rounded down) was caught at 256 runs (`G9-p67`); P7 (short-of-cash burn rounded down) was missed by
  every test, hence the new Pool test, which catches both (`P2.1-p7unit/G9.log`). P5 was missed on
  the first run and caught once the handler tried available + 1. Scratch copies restored
  byte-identical to the real source each time.
- G13 pass. Handover `--check` current. Slither (scratch copy): exit 0, 7 findings, no IR error,
  unchanged.
- G10 pending: owner pushes. Deep: the next run includes the two invariant shards; P2.1 is done when
  it is green.
Open items: none raised.
Commit: test: invariant handler and permissive invariants I1 to I14, L1, L2, C1; deep invariant shards by seed (P2.1)

### C-066 · P2.2 · Strict invariants · 2026-10-10
Type: feature (tests, Deep workflow; `src/` unchanged)
Decisions: none new. A strict action with no valid call in the current state returns without
calling (a skip); the reachability test below shows no action always skips.
Session start (INSTRUCTION 1.2): G10 for P2.1, CI run 38026936981 on `fc55903` green, step 4 (the
invariant suite) run for the first time. Its Deep run is the next nightly; P2.2 merges only after it
is green (branch rule).
Files:
- New: `contracts/test/invariant/StrictHandler.sol`: extends `Handler` with 17 strict actions
  (`s_registerAsset` ... `s_togglePause`) plus the two warps. Each works out from the written rules
  (CS 6 and the decisions: approval and terms, roles, caps, available credit, pool cash and shares,
  the loan window, D-58's late extension, the grace, the account link) whether its call must
  succeed, then makes it or skips. The same per-call rules as `Handler` are recorded.
- New: `contracts/test/invariant/StrictInvariants.t.sol`: the same 11 invariant functions, run on the
  strict handler with `fail-on-revert` set inline for the default, `ci` and `deep` profiles, so a
  valid call refused fails the run; and `test_everyStrictActionMakesValidCalls`, 4,000 seeded random
  strict actions, none reverting, every ledger action making at least one call.
- Changed: `contracts/test/invariant/Invariants.t.sol`: the invariant functions move into
  `abstract InvariantsBase`; `InvariantsTest` supplies the permissive handler. No rule changed.
- Changed: `contracts/test/invariant/Handler.sol`: fix, `_loan` computed `seed + k`, which overflows
  for a seed near 2^256; the strict suite failed on it (a test error, not the contract), the
  permissive one had counted it as a refusal. Now `seed % n + k`. Also `made[selector]`, successful
  ledger calls per action, for the reachability test.
- Changed: `.github/workflows/deep.yml`: each invariant file is N shards with different seeds,
  `<file>@<seed>@<N>`, each run with `FOUNDRY_INVARIANT_RUNS = 10,000 / N` and guarded at that many
  runs and runs x 256 calls; N is 8 for the strict suite, 2 otherwise. 35 shards in all.
- Changed: `contracts/foundry.toml`: `[profile.deep.invariant] runs = 10_000` again (per file; the
  workflow sets each shard's share). Checked: the environment variable overrides the deep profile
  (3 runs, 768 calls at depth 256, `env-override.log`).
- Changed: `contracts/.gas-snapshot`: one new line, the reachability test (deterministic seed).
Measured (`docs/gate-logs/P2.2/measure-*.log`), depth 256: strict 20 runs 82.9 s, 40 runs 157.9 s,
about 3.75 s a run (every call succeeds, so more state per run than the permissive suite); 10,000
runs would take about 10.4 hours in one process, so 8 shards of 1,250, about 1.3 hours each locally.
Strict suite at 256 runs x depth 128 (`G1.log`): 32,768 calls, 0 reverts; every strict action made
between 1,633 and 1,775 calls.
Gate (logs in `docs/gate-logs/P2.2/`, Forge 1.8.3):
- G1 pass: 586 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 283/283, branches 82/82.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 586 passed each.
- G6 pass: three runs, 586 passed each.
- G7 pass: `ci` profile, 586 passed.
- G8 pass: `IndicoLedger` 13,042 B, unchanged; snapshot check 530 passed.
- G9 pass, `G9.log`: 7 of 7 caught by the strict suite at 64 runs, each a valid call wrongly
  refused: S1 spend of exactly available; S2 debit of exactly available; S3 a loan whose collateral
  is exactly available; S4 withdraw of exactly the cash; S5 extend at the due date; S6 withdraw of
  exactly the shares held; and S7, the strict handler itself spending 1 wei above available, which
  proves `fail-on-revert` is in force. Scratch copies restored byte-identical to the real files.
- G13 pass. Handover `--check` current. Slither (scratch copy): exit 0, 7 findings, no IR error,
  unchanged.
- G10 pending: owner pushes. Deep: P2.2 is done when a Deep run on its code is green.
Open items: none raised.
Commit: test: strict invariant suite, valid calls only, any refusal fails; deep invariant shards per file (P2.2)

### C-067 · P2.3 · Differential model · 2026-10-10
Type: feature (tests, Deep workflow; `src/` unchanged)
Decisions: none new
Session start (INSTRUCTION 1.2): Deep fuzz run 38035955376 on `fc55903` green, 28 of 28 shards,
both invariant shards included (5,000 runs at depth 256 each, the first in 29 minutes): **P2.1 is
done**. G10 for P2.2, CI run 38036701674 on `6447919` (branch `p2.2`) green. P2.2 merges once its own
Deep run is green; P2.3 goes on a branch after it.
Files:
- New: `contracts/test/model/LedgerModel.sol`: a second ledger written from the rules (CS 6 and the
  decisions), not from the contract: plain mappings and arithmetic, each action taking the caller and
  returning the exact revert data the real ledger must give (empty on success), state changed only on
  success. Share maths uses OpenZeppelin's full-width `mulDiv`, not the ledger's `LedgerMath`, and
  reports `MathOverflow` when a result does not fit: the first version used plain multiplication and
  overflowed where the real ledger, correctly, did not (after repeated defaults the share count grows
  very large, D-38).
- New: `contracts/test/model/Differential.t.sol`: 12 actors, 6 account references, onboarding through
  the same comparison path. `testFuzz_realAndModelAgreeAfterEveryCall`: 1 to 40 random calls per
  sequence over every action (assets, admin credit and debit, spend, deposit, withdraw, withdrawAll,
  loans, repay, extend, liquidate, approvals with right and wrong references, terms versions and
  signatures, account moves, pause and unpause in the right and wrong state, direct USDC transfers,
  time jumps and loan-edge jumps), callers mostly of the right role and 1 in 6 anyone, amounts tilted
  to the edges. After every call: the same revert decision and the exact same revert data, then every
  tracked address's flags, terms, role, credit, lock, shares and link, every loan, every total, the
  pause times and the USDC held. `test_mix_everyActionAcceptedAndRefused`: over 2,000 seeded steps
  every action is both accepted and refused (accepted 7 to 68 times each), so agreement is never only
  on refusals. `test_graceEdges_agree`: the grace's last second and the next for liquidation (D-54)
  and for a pause (D-58), scripted, since random clocks rarely land on them.
- Changed: `.github/workflows/deep.yml`: `test/model/` files run as 8 seed shards like the strict
  suite; their guard checks 125,000 runs. 43 shards in all.
- Changed: `contracts/.gas-snapshot`: two new lines (the mix test reports metering paused).
- Changed: `.gitignore`: `.env` at any level, so a local RPC URL or key can never be committed from
  the repository root (`contracts/.gitignore` already covered `contracts/.env`, where Forge reads it).
Runs: default 200 and `ci` 2,000 sequences (inline); Deep 125,000 per shard, 8 shards with
different seeds, 1,000,000 sequences in all (IT 4). The inline `deep` line is needed: an inline
`default` pin applies to every profile (O-036); checked by setting it to 300 and running under
`--profile deep`, which ran 300 (`deep-inline-probe.log`). Measured: about 27 ms a sequence locally,
so about 56 minutes a shard.
Result: no disagreement in any run, on state or on any refusal.
Gate (logs in `docs/gate-logs/P2.3/`, Forge 1.8.3):
- G1 pass: 589 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 283/283, branches 82/82.
- G3 pass, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 589 passed each.
- G6 pass: three runs, 589 passed each.
- G7 pass: `ci` profile, 589 passed (2,000 sequences).
- G8 pass: `IndicoLedger` 13,042 B, unchanged; snapshot check 532 passed.
- G9 pass: 9 mutations, each caught by `test/model/` alone: D1 extend from now (loan due date
  differs); D4 deposit rounds up (`totalShares` differs); D5 move leaves the old account link; D6
  re-approval with another reference accepted (real accepts, model refuses); D7 registerAsset checks
  the hash before the amount (a different refusal); D8 a refused loan reports the wrong cash (a
  different refusal argument); D9 the whole claim leaves one share (`G9.log`, 7 of 9); D2 the grace
  one second short and D3 the pause merge at `>=` were missed by random sequences and caught once the
  scripted grace test existed (`P2.3-grace/G9.log`, 2 of 2). Scratch copies byte-identical to the real
  source.
- G13 pass. Handover `--check` current. Slither (scratch copy): exit 0, 7 findings, no IR error,
  unchanged.
- G10 pending: owner pushes. Deep: P2.3 is done when a Deep run on its code is green.
Open items: none raised.
Commit: test: differential model, a naive second ledger agreeing on every state and refusal after every call (P2.3)

### C-068 · P2.3 reopened · Deep run red: the admin and guardian ran out of test USDC · 2026-10-11
Type: fix (test only; `src/` unchanged)
Decisions: none
What happened: Deep run 38082628515 on `030a46d` (P2.3, dispatched): 36 shards green, all 8
`test/model/Differential.t.sol` shards red at the test step after about 2 minutes of testing. The job
logs need a signed-in client (C-049), so the failure was reproduced locally with the same profile and
seed (`docs/gate-logs/P2.3-reopen/repro-seed1.log`): at sequence 26,121, `real refused what the model
accepts`, with `ERC20InsufficientBalance(sender, 1,000,000e6, 8,036,996.70194e6)`, the token's own
error.
Root cause (a test error, not the contract or the model): the differential test lets the admin and the
guardian act, and be approved as a user or merchant, like any actor. Every other actor holds 10^30
USDC so that the token is never what refuses a call (the model deliberately does not model token
balances), but the admin and guardian held only the fixture's `FUND`, 10^12. After enough deposits or
loans one of them ran short, the real token refused, and the model, correctly for its scope, accepted.
Default (200), `ci` (2,000) and the local probe (300) runs never got that far.
Fix: `contracts/test/model/Differential.t.sol` `setUp` mints the same 10^30 USDC to the admin and the
guardian, with a comment saying why. No assertion, model rule or action changed.
Proof: the same shard locally, `--profile deep --fuzz-seed 1`, now passes all 125,000 sequences
(`fixed-seed1.log`, 3,836 s). G1 601 passed, 0 failed (the working copy also holds the uncommitted
P2.4 tests); G3, G4 and G13 pass (`G1.log`, `G3-G4-G13.log`). G9 for P2.3 stands: the mutations are in
`src/`, and the change only adds USDC to two actors.
Process note: the deep profile is the first to run this test past a few thousand sequences, so a
setup assumption broke only there. The next Deep run on this commit is the CI proof for all 8 seeds;
P2.3 is done when it is green.
Commit: fix: give the admin and guardian enough test USDC in the differential test, so the token never refuses a call (P2.3 reopen)

### C-069 · P2.4 · Fork tests on Base and the five integration journeys · 2026-10-11
Type: feature (tests, CI filter; `src/` unchanged)
Decisions: none new
Session start (INSTRUCTION 1.2): Deep fuzz run 38072759024 on `6447919` green: **P2.2 is done**. G10
for P2.3, CI run 38073329484 on `030a46d` (branch `p2.3`) and 38082603691 on `main` green. P2.3's
Deep run 38082628515 went red; fixed in C-068 (`e6b2ee7`), whose Deep run 38109641700 is in progress.
P2.4 goes on a branch until that run is green.
Files:
- New: `contracts/test/fork/BaseFork.t.sol`: 8 tests on a copy of Base mainnet at block 52,432,000
  with Circle's USDC (`0x8335...2913`): the ledger deploys on it (D-16); the full journey (deposit,
  register, borrow the maximum, repay, withdraw everything) with every amount exact; a borrower
  Circle has blacklisted cannot receive a loan (USDC's own error, nothing changed in the ledger); a
  borrower blacklisted after borrowing cannot repay, the loan stays Active and is liquidated after
  its due date as usual; a blacklisted merchant can neither withdraw (both functions, shares and pool
  unchanged) nor deposit; a direct transfer on the real token is counted nowhere (D-38); and every
  other action once (credit issued and debited, spend, extend, account move), so the real-token gas
  table covers every function the app sends. USDC is
  minted through its real master minter and addresses blacklisted through its real blacklister,
  impersonated on the fork. The RPC URL comes from `BASE_RPC_URL`, in the environment or in
  `contracts/.env` (git-ignored, read by Forge); without it every test is skipped (`vm.skip`), so CI,
  which has no URL, stays green. Checked both ways: all passed with the URL, skipped without it.
- New: `contracts/test/integration/Journeys.t.sol`: the five journeys of TS 2.5, each asserting the
  end state of every actor (USDC, credit, lock, shares) and the pool's books: (1) deposit, register,
  borrow, spend the rest, repay, withdraw everything; (2) two users, two merchants, overlapping loans,
  one default, both merchants withdraw and share the 2,000 loss 60/40 within 1 wei; (3) borrow the
  maximum, extend four times, repay 449 days after borrowing; (4) direct payment issued, spent, then
  cash settlements debited from the user and the paid merchant (D-63); (5) a pause mid-journey
  refuses every user action while the admin's setters work, the loan falls due during it, the grace
  blocks liquidation and the late extension goes through (D-54, D-58), then the journey finishes.
- Changed: `.github/workflows/ci.yml` step 6 and its comment: the gas snapshot also excludes the fork
  tests (`test_fork`), which skip on CI.
- Changed: `contracts/.gas-snapshot`: 5 new lines, the journeys. Nothing else.
Found during the gate: G4 failed on `environment-read-across-mutation`, `vm.warp(block.timestamp + ...)`
in the new tests (under `via_ir` the read can be reused after a warp); now `vm.getBlockTimestamp()`.
G1, G3, G4 and G8 rerun after the fix.
- Changed: `handover/build.py` and `handover/gas.md` (TS 2.4, gas on the real token): `--gas` now
  writes two tables, one from the fork tests on Circle's USDC (when `BASE_RPC_URL` is set; otherwise
  it says it was not measured) and one from the rest of the suite on the test token, so the two never
  mix. On the real token: `deposit` 157,960, `requestLoan` 184,347, `repay` 90,867, `withdrawAll`
  70,937 to 75,585 (the `withdraw` row is a refused call, from the blacklist test). `--check` (CI step
  2b) is unchanged: `gas.md` is measured, not generated from the ABI.
Gate (logs in `docs/gate-logs/P2.4/`, Forge 1.8.3, with the RPC URL set, so the fork tests ran):
- G1 pass: 601 passed, 0 failed, 0 skipped, exit 0 (`G1-rerun.log` after the G4 fix, the same);
  602 after the eighth fork test (`G1-final.log`).
- G2 pass: src lines 283/283, branches 82/82.
- G3 pass. G4 pass after the fix (`G4.log`).
- G5 pass: seeds 1 and 2, 601 passed each.
- G6 pass: three runs, 601 passed each.
- G7 pass: `ci` profile, 601 passed.
- G8 pass: `IndicoLedger` 13,042 B, unchanged; snapshot check 537 passed (`G8-rerun.log`).
- G9 pass, `G9.log`: 6 of 6 caught by `test/integration/` and `test/fork/` alone: J1 extend from now
  (journey 3); J2 a 1 wei fee on spend (journeys 1 and 4); J3 liquidate forgets the pool credit
  (journey 2 and the fork liquidation test); J4 no late extension (journey 5); J5 merchant approval
  blocked while paused (journey 5); J6 the loan paid to the ledger itself (every journey). Scratch
  copies restored byte-identical; the scratch copy of `contracts/` no longer includes `.env`.
- G13 pass. Handover `--check` current. Slither (scratch copy): exit 0, 7 findings, no IR error,
  unchanged.
- G10 pending: owner pushes. Deep: the journeys run as a shard; the fork file runs as one and skips
  there, since the Deep workflow has no RPC URL.
Open items: none raised.
Commit: test: fork tests on Base against real USDC, blacklisted borrower and merchant, and the five integration journeys (P2.4)

### C-070 · P2.5 · A second analyser, Aderyn, on every push · 2026-10-11
Type: chore (CI; `src/` and `test/` unchanged)
Decisions: owner's choice (2026-10-11): Aderyn as the second analyser (TS 5, P2.5), run on GitHub's
runner, since v0.6.8 ships no Windows build and this machine has no WSL distribution or Docker.
Files:
- Changed: `.github/workflows/ci.yml`: step 7b downloads Cyfrin's official Linux release
  `aderyn-x86_64-unknown-linux-gnu.tar.xz` (6.3 MB, tag `aderyn-v0.6.8`), checks it against the
  published SHA-256 `ffd6ca65...691e46`, runs it on `src/` (`--src src`) and writes the Markdown
  report to the job summary and the finding titles to the log. Aderyn always exits 0, so the step
  reads `issue_count.high` from its JSON report and fails on any high-severity finding.
Result: pending, the first CI run on this commit. Every finding is fixed or triaged in writing in the
entry that follows; a high-severity finding fails CI until then.
Commit: ci: aderyn v0.6.8 as a second analyser on src/, checksum-verified, fails on a high finding (P2.5)

### C-071 · P2.5 · Aderyn's findings triaged; Level 2 complete · 2026-10-11
Type: chore (CI; `src/` and `test/` unchanged)
Decisions: D-67 (for the owner's approval at this entry)
First Aderyn run (CI on branch `p2.5`, step 7b, after `f3f5807` and the line-printing change):
1 high, 5 low, 88 detectors over the 4 source files.
- High, `reentrancy-state-change`, `deposit` lines 368 and 370: triaged in D-67 (deliberate, D-38;
  not exploitable: Circle's USDC, `nonReentrant`, the P1.13 re-entry cross product).
- Low, kept as designed, each reason in D-67: `centralization-risk` (8 admin and guardian functions),
  `unchecked-return` (the constructor's `_grantRole` lines 111 and 112), `unused-error`
  (`DivisionByZero`, `MathOverflow`, kept for the ABI), `large-numeric-literal` (`BPS`),
  `internal-function-used-once` (`mulDivDown`).
Slither on the same run: exit 0, 7 findings, all informational or low (`timestamp` on the loan
deadlines under D-53, `low-level-calls` on the D-16 decimals read, `naming-convention` on the role
getters), unchanged since P1.12.
Files:
- Changed: `.github/workflows/ci.yml` step 7b: prints every finding with its file and line; fails on
  any high not in the allowlist (D-67).
- New: `.github/aderyn-allowed-highs.txt`: the two triaged lines, with the reason.
Checks: the allowlist comparison tested locally in three cases: today's findings pass, an invented
new high fails naming it, the listed finding on a moved line fails. Both workflows parse.
Level 2 (P2.1 to P2.5): the invariant suites, the differential model and the fork and integration
tests run green; Deep runs every invariant file at 10,000 runs at depth 256 and the model at
1,000,000 sequences; two analysers clean or triaged in writing. P2.5 is done, and Level 2 with it,
when CI on this commit is green and P2.4's and this commit's Deep run is green.
Commit: ci: aderyn high on deposit triaged by an allowlist, every other high still fails; lows triaged (P2.5, D-67)

### C-072 · Level 2 complete; D-67 approved; release order · 2026-10-11
Type: chore
Files: none changed in code.
- D-67 approved by the owner (2026-10-11): Aderyn's high on `deposit` stays triaged by the CI
  allowlist; every other high fails.
- G10 for P2.5: CI run 38122099042 on `d985d22` (branch `p2.5`) green, step 7b included. P2.5 changed
  only CI files, not `contracts/`, so it needs no Deep run of its own (D-31).
- Deep run 38118501733 on `20f5471` (P2.4, dispatched) green: **P2.4 is done**. With P2.1 to P2.3
  done (C-065 to C-068), **Level 2 is complete.**
- Release order, the owner's decision: deploy to Base Sepolia (P3.1, P3.2); build the backend against
  the Sepolia deployment; Base mainnet (P3.3) only after the backend works on testnet, and after every
  box in TS 5.
Commit: part of the P3.1 commit.

### C-073 · P3.1 · Deploy script and Base Sepolia testnet deployment · 2026-10-13
Type: feature
Decisions: D-68
Files:
- New: `contracts/script/Deploy.s.sol`: deploys IndicoLedger with Circle USDC pinned per chain id, Safe admin/guardian checks, testnet EOA override (D-68), post-deploy role verification.
- New: `contracts/test/script/Deploy.t.sol`: 10 tests covering Base Sepolia Circle USDC, Base mainnet USDC, same Safe for both, EOA admin on Base Sepolia (D-68), refusal of EOA on mainnet, wrong chains, zero address, wrong roles, wrong USDC.
- Changed: `docs/deployments.md`: Base Sepolia deployment record (address 0xa51D54BAe8431f4c6f0dd644D2fCeb498CE5eeF0, tx 0x21c2e6a82928830bbaaa74ee6c5e76b2e6e603ac397d1f9a34bf7e8c573f8fac, block 48046317, verified on BaseScan).
- Changed: `docs/decisions.md`: D-68 documenting single EOA admin allowance on Base Sepolia testnet only.
- Changed: `contracts/.gas-snapshot`: 10 new snapshot lines for DeployTest.
Gate (logs in `docs/gate-logs/P3.1/`, Forge 1.8.3):
- G1 pass, `G1.log`: 612 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 283/283 (100.0%), branches 82/82 (100.0%), exit 0.
- G3 pass, `G3.log`: `forge fmt --check` exit 0, no diff.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G8 pass, `G8.log`: IndicoLedger 13,042 B runtime (margin 11,534 B); snapshot check 547 passed, exit 0.
- G9 pass, `G9.log`: 4 mutations on `Deploy.s.sol` (M1 swap mainnet USDC, M2 delete admin contract check, M3 swap Sepolia USDC, M4 remove mainnet EOA check), all 4 caught by `DeployTest`. Byte-identical restoration confirmed.
- G11 pass: IndicoLedger deployed on Base Sepolia at `0xa51D54BAe8431f4c6f0dd644D2fCeb498CE5eeF0`, verified on BaseScan, on-chain roles and USDC confirmed.
- G12: this entry.
- G13 pass, `G13.log`: grep for vm.assume and assumeNot in test/ returns nothing, exit 1.
- G10 pass, `G10.log`: CI run 38344398363 (commit 6d3e993) passed all steps in 17m30s, exit 0.
Open items: none raised.
Commit: deploy: Base Sepolia deployment of IndicoLedger and deploy script with testnet EOA support (P3.1)

### C-074 · P3.2 · Liquidation keeper script · 2026-10-13
Type: feature
Decisions: none
Files:
- New: `contracts/script/LiquidateKeeper.s.sol`: liquidation keeper script, inspects active loans, checks dueDate and unpause grace period, calls liquidate idempotently with safe concurrency handling.
- New: `contracts/test/script/LiquidateKeeper.t.sol`: 18 tests covering unopened loans, active loans, overdue loans, grace periods, paused state, repaid loans, already liquidated loans, range queries, idempotent and concurrency-safe liquidations, batch runs, Base Sepolia target resolution.
- Changed: `contracts/.gas-snapshot`: updated with snapshot entries for LiquidateKeeperTest.
Gate (logs in `docs/gate-logs/P3.2/`, Forge 1.8.3):
- G1 pass, `G1.log`: 565 passed, 0 failed, 0 skipped, exit 0.
- G2 pass, `G2.log`: src lines 283/283 (100.0%), branches 82/82 (100.0%), exit 0.
- G3 pass, `G3.log`: `forge fmt --check` exit 0, no diff.
- G4 pass, `G4.log`: `forge build --deny warnings` exit 0.
- G8 pass, `G8.log`: IndicoLedger 13,042 B runtime (margin 11,534 B); snapshot check 565 passed, exit 0.
- G9 pass, `G9.log`: 4 mutations on `LiquidateKeeper.s.sol` (M1 status check, M2 pause check, M3 dueDate check, M4 grace check), all 4 caught by `LiquidateKeeperTest`. Byte-identical restoration confirmed.
- G11 pass: dry-run on Base Sepolia (`0xa51D54BAe8431f4c6f0dd644D2fCeb498CE5eeF0`) queried on-chain state, found 0 overdue loans, exited cleanly with return code 0.
- G12: this entry.
- G13 pass, `G13.log`: grep for vm.assume and assumeNot in test/ returns nothing, exit 1.
- G10 pass, `G10.log`: CI run 38365432024 (commit a23ba6a) passed all 9 steps in 26m14s, exit 0.
### C-075 · P4.1 & P4.2 · Backend Core foundation, schema, auth, and profile modules · 2026-10-17
Type: feature
Decisions: none
Files:
- New: `backend/package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`: Backend project configuration (Fastify, TypeScript, Prisma, Viem, Vitest, pg-boss).
- New: `backend/prisma/schema.prisma`: Full relational database schema with Web2 application models and blockchain read models.
- New: `backend/prisma/audit_log_trigger.sql`: Engine-level append-only PostgreSQL trigger on `audit_logs`.
- New: `backend/src/app.ts`: Fastify app factory with Swagger OpenAPI `/docs` and 20MB body limit.
- New: `backend/src/config/env.ts`: Runtime Zod environment validation.
- New: `backend/src/lib/amount.ts`: Exact 6-decimal string amount parser and formatter (zero floats, strict rejection of scientific notation, hex, NaN, negative, unicode digits).
- New: `backend/src/lib/crypto.ts`: Password hashing (bcrypt 12 rounds), secure token generation, document SHA-256 byte hashing, and EIP-191 personal signature verification.
- New: `backend/src/lib/errors.ts`: Structured error classes and global error handler preventing 500s and database stack traces from reaching clients.
- New: `backend/src/lib/prisma.ts`: Prisma database client singleton.
- New: `backend/src/lib/viem.ts`: Base Sepolia viem public client, contract simulation, and gas shortfall calculations.
- New: `backend/src/middleware/auth.ts`: `authenticate` and `requireApproved` middleware enforcing user waiting states (PRD §4.1 U-02).
- New: `backend/src/modules/auth/*`: Registration, email verification, session login/logout, password reset, and session rotation.
- New: `backend/src/modules/profile/*`: Profile view, credential updates, on-chain wallet status, and cryptographic wallet binding with one-wallet-per-account constraint (PRD §4.1 U-04, U-05, U-09, U-10).
- New: `backend/test/unit/*`: 8 test suites (amount parser with 10k property runs, auth schemas, auth service, profile schemas, profile service, middleware, crypto, and HTTP route injection).
- Changed: `.gitignore`: Added node_modules, dist, and coverage ignores for backend.
- Changed: `.github/workflows/ci.yml`: Added Backend CI job (Node.js 22, Prisma generation, typecheck, Vitest).
- Changed: `INSTRUCTION.md`: Documented Level 4 Backend portions P4.1–P4.7, G1–G12 gate rules, and GitHub CLI CI checks.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 184 tests passed across 8 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags.
- G3 pass: DTO partition tables verified for all Auth and Profile input fields.
- G4 pass: `fast-check` 10,000 property runs passed on amount round-tripping.
- G5 pass: 15 adversarial HTTP injection cases returned 400 Bad Request, zero 500s.
- G6 pass: Error isolation verified (database connection errors caught and transformed into structured JSON).
- G7 pass: 3 consecutive test runs passed with zero flakes.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
Commit: feat: backend core foundation, schema, auth, and profile modules (P4.1, P4.2)

### C-076 · CI · Fix forge coverage stack-too-deep in live test scripts · 2026-10-17
Type: chore
Decisions: none
Files:
- Changed: `contracts/script/ExecuteRemainingLiveTests.s.sol`: Decomposed monolithic `run()` function into internal helper methods (`_testBorrowLimits`, `_testExtensionWindow`, etc.) to prevent EVM stack-too-deep errors when compiled without `via_ir` during `forge coverage`.
- Changed: `contracts/script/ExecuteSepoliaLiveTest.s.sol`: Decomposed monolithic `run()` function into internal phase helper methods (`_phase1Deposit`, `_phase2Mint`, etc.) and formatted with `forge fmt`.
Gate:
- G1 pass: `forge fmt --check` exit 0, clean formatting.
- G2 pass: `forge coverage --report lcov --no-match-coverage "(test|script)/"` compiles without `via_ir` cleanly with 0 stack errors, exit 0.
- G10 pass: GitHub Actions CI run 39041955894 passed all jobs (Backend in 34s, Contracts in 31m25s), exit 0.
Commit: chore: refactor live test scripts to fix coverage stack-too-deep and format

### C-077 · P4.3 · Terms & Asset Document Upload Modules · 2026-10-18
Type: feature
Decisions: none
Files:
- New: `backend/src/lib/storage.ts`: Encrypted storage service supporting AES-256-GCM encryption/decryption at rest and presigned upload session management.
- New: `backend/src/modules/terms/terms.schemas.ts`: Zod request/response validation schemas for Terms endpoints.
- New: `backend/src/modules/terms/terms.service.ts`: Terms text query, termsSigned on-chain status, and calldata preparation for `signTerms(bytes32)` with pre-flight simulation and gas shortfall calculation.
- New: `backend/src/modules/terms/terms.routes.ts`: `GET /terms/current`, `GET /terms/status`, and `POST /terms/prepare-sign`.
- New: `backend/src/modules/assets/assets.schemas.ts`: Boundary schemas for asset types (1..5), 6-decimal USDC declared values, docHash 66-character 0x-hex strings, and upload validation.
- New: `backend/src/modules/assets/assets.service.ts`: Presigned upload session creation, server-side SHA-256 byte recomputation, 1-byte tamper detection, global duplicate hash rejection (DB and on-chain), AES-256-GCM encryption at rest, calldata preparation for `registerAsset(bytes32,uint8,uint256)`, and asset listing/detail.
- New: `backend/src/modules/assets/assets.routes.ts`: `POST /assets/presigned-upload`, `POST /assets/upload/:uploadId`, `POST /assets/submit`, `POST /assets/:id/prepare-register`, `GET /assets`, `GET /assets/:id`, `GET /assets/:id/document`.
- New: `backend/test/unit/terms.test.ts`: 9 unit tests for terms viewing, on-chain signature status, and calldata preparation.
- New: `backend/test/unit/assets.test.ts`: 15 unit tests covering DTO boundary partitions, upload verification, 1-byte file tamper rejection, duplicate hash conflicts, and calldata preparation.
- Changed: `backend/src/app.ts`: Registered `@fastify/multipart`, `termsRoutes`, and `assetsRoutes`.
- Changed: `backend/src/lib/crypto.ts`: Added `encryptAes256Gcm` and `decryptAes256Gcm`.
- Changed: `backend/src/lib/errors.ts`: Added `PayloadTooLargeError` (413).
- Changed: `backend/src/lib/viem.ts`: Added `assetRegistered` to ABI and exported `simulatePreparedTransaction` and `calculateGasShortfall`.
- Changed: `backend/src/lib/amount.ts`: Exported `parseAmount` and `formatAmount` aliases.
- Changed: `backend/test/unit/crypto.test.ts`: Added 5 unit tests for AES-256-GCM encryption, decryption, IV randomness, and auth tag tamper rejection.
- Changed: `backend/test/unit/routes.inject.test.ts`: Added 6 route injection tests for Terms and Assets endpoints.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 219 tests passed across 10 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified for all assetType (1..5 valid, 0 and >5 rejected) and declaredValueUsdc boundary values.
- G4 pass: `fast-check` 10,000 property runs passed on amount round-tripping.
- G5 pass: Adversarial route injection sweep returned structured 4xx responses, zero 500s.
- G6 pass: Error isolation verified for database, RPC, and storage errors.
- G7 pass: 3 consecutive test runs passed with 219/219 tests and zero flakes.
- G8 pass: Prepared calldata for `signTerms` and `registerAsset` decodes back to exact ABI arguments.
- G9 pass: Deliberate-bug checks: 1-byte file tampering detected and rejected with 400 Bad Request; double docHash rejected with 409 Conflict.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pass: GitHub Actions CI run 39107630430 passed all jobs (ci in 32m4s, Backend in 37s), exit 0.
Commit: feat: terms and asset document upload modules with aes-256 encryption at rest (P4.3)

### C-078 · P4.4 · Loans & Credit Spending Calldata Preparation · 2026-10-18
Type: feature
Decisions: D-05, D-08, D-09, D-13, D-36, D-37, D-48, D-50
Files:
- New: `backend/src/modules/loans/loans.schemas.ts`: Zod schemas and TypeScript types for `POST /loans/prepare-borrow`, `POST /loans/prepare-repay`, and `POST /loans/prepare-extend`.
- New: `backend/src/modules/loans/loans.service.ts`: Business logic for loan calldata preparation, over-collateralised math (1.25x rounding up in pool favour), allowance and balance pre-flights (generating 2-step approval sequence if USDC allowance < principal), extension window validation (30-day window, 90-day term extension), and Base ETH gas shortfall estimation.
- New: `backend/src/modules/loans/loans.routes.ts`: Fastify route handlers with OpenAPI Swagger documentation and authentication/approval guards.
- New: `backend/src/modules/credit/credit.schemas.ts`: Zod schemas and TypeScript types for `POST /credit/prepare-spend`.
- New: `backend/src/modules/credit/credit.service.ts`: Business logic for credit spending calldata preparation, merchant approval and terms signature verification (`MerchantTermsNotSigned` / O-031), self-spend prohibition, and Base ETH gas shortfall estimation.
- New: `backend/src/modules/credit/credit.routes.ts`: Fastify route handler for credit spending with Swagger schemas.
- New: `backend/test/unit/loans.test.ts`: 21 comprehensive unit tests covering parameter partitions, rounding boundaries, pool liquidity, collateral sufficiency, 2-step repayment approvals, and loan extension time boundaries.
- New: `backend/test/unit/credit.test.ts`: 9 unit tests covering merchant address partitions, self-spend prohibition, merchant unsigned terms checks, and spend calldata decoding.
- Changed: `backend/src/app.ts`: Registered `loansRoutes` under `/api/v1/loans` and `creditRoutes` under `/api/v1/credit`.
- Changed: `backend/src/lib/amount.ts`: Exported Zod `amountSchema` validator ensuring canonical 6-decimal string amount format across endpoints.
- Changed: `backend/src/lib/viem.ts`: Added `loans`, `poolAvailable`, and `nextLoanId` view definitions to `INDICO_LEDGER_ABI`.
- Changed: `backend/test/unit/routes.inject.test.ts`: Added adversarial injection and unauthenticated guard tests for loan and credit endpoints.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 255 tests passed across 12 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified for principal (0, 1 wei, typical, limits, rounding), loanId, and merchant addresses.
- G4 pass: `fast-check` 10,000 property runs passed on amount round-tripping.
- G5 pass: Adversarial route injection sweep returned structured 4xx responses, zero 500s.
- G6 pass: Error isolation verified for contract errors, custom reverts, and RPC failures.
- G7 pass: 3 consecutive test runs passed with 255/255 tests and zero flakes.
- G8 pass: Prepared calldata for `requestLoan`, `repay`, `approve`, `extend`, and `spend` decodes back to exact ABI arguments.
- G9 pass: Deliberate-bug checks: 1 wei rounding in pool favour verified; insufficient credit and liquidity caught; unsigned merchant spend rejected; revoked borrower extension rejected; 2-step approval sequence verified.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pass: GitHub Actions CI run 39116710605 passed all jobs (ci in 31m8s, Backend in 42s), exit 0.
Commit: feat: loans and credit spending calldata preparation (P4.4)

### C-079 · P4.5 · Merchants & Read-Model History · 2026-10-19
Type: feature
Decisions: D-06, Rule 9 (read-model immutability)
Files:
- New: `backend/src/modules/merchants/merchants.schemas.ts`: Zod schemas and TypeScript types for `GET /merchants` and `GET /merchants/:id`.
- New: `backend/src/modules/merchants/merchants.service.ts`: Query service for admin-approved merchants and services with formatted 6-decimal pricing.
- New: `backend/src/modules/merchants/merchants.routes.ts`: Fastify route handlers with OpenAPI Swagger schemas.
- New: `backend/src/modules/history/history.schemas.ts`: Zod schemas and TypeScript types for `GET /history/balance`, `GET /history/loans`, and `GET /history/loans/:loanId`.
- New: `backend/src/modules/history/history.service.ts`: Read-only queries against `read_credit_balances` and `read_loans` read-models with empty-state handling and borrower isolation.
- New: `backend/src/modules/history/history.routes.ts`: Fastify route handlers for user balance and loan history.
- New: `backend/test/unit/merchants.test.ts`: 6 unit tests covering merchant directory partitions, search queries, pagination, and unapproved merchant isolation.
- New: `backend/test/unit/history.test.ts`: 11 unit tests covering read-model balance computations, multi-loan pagination, status filters, borrower isolation, and the Rule 9 read-only invariant.
- Changed: `backend/src/app.ts`: Registered `merchantsRoutes` under `/api/v1/merchants` and `historyRoutes` under `/api/v1/history`.
- Changed: `backend/test/unit/routes.inject.test.ts`: Added unauthenticated guard tests for merchants and history endpoints.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 277 tests passed across 14 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified for merchant queries, balance states, and multi-loan pagination.
- G4 pass: `fast-check` 10,000 property runs passed on amount round-tripping.
- G5 pass: Adversarial route injection sweep returned structured 4xx responses, zero 500s.
- G6 pass: Error isolation verified for database, RPC, and route errors.
- G7 pass: 3 consecutive test runs passed with 277/277 tests and zero flakes.
- G8 pass: Calldata validation passes across existing loan and credit endpoints.
- G9 pass: Deliberate-bug checks: unapproved merchants hidden from directory; non-owned loans isolated; Rule 9 write prohibition verified.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pass: GitHub Actions CI run 39189712574 passed all jobs (ci in 26m16s, Backend in 39s), exit 0.
Commit: feat: merchants directory and read-model history modules (P4.5)

### C-080 · P4.6 · Admin Operations & Audit Logs · 2026-10-19
Type: feature
Decisions: AD-01 (Admin token domain isolation), AD-02 / AD-04 / D-22 (Role permanence warnings), AD-21 (Overdue loan liquidation flag), AD-22 (Safe gas monitoring alert)
Files:
- New: `backend/src/modules/admin/admin.schemas.ts`: Zod schemas and TypeScript types for admin login, user approval/rejection, merchant creation, service CRUD, arbitration agreement workflows, pool metrics, loans dashboard, Safe status, and audit log queries.
- New: `backend/src/modules/admin/admin.auth.service.ts`: Admin JWT generation (`domain: "admin"`, `role: "ADMIN"`) and authentication verifying SHA-256 / bcrypt passwords against the database or secure environment fallback.
- New: `backend/src/modules/admin/admin.operations.service.ts`: Business logic for user approvals/rejections (with D-22 role permanence warning), merchant creation, service catalog CRUD, arbitration agreement status tracking, pool metric aggregations, overdue loans monitoring with liquidation readiness flag (`canLiquidate: true`), Safe Base ETH gas alerts (<0.01 ETH threshold), and audit logging.
- New: `backend/src/modules/admin/admin.routes.ts`: Fastify route handlers with OpenAPI Swagger schemas and strict admin authorization guards.
- New: `backend/test/unit/admin.auth.test.ts`: 6 unit tests covering admin login, bad credentials rejection, and non-admin RBAC token rejection.
- New: `backend/test/unit/admin.operations.test.ts`: 11 unit tests covering user approvals, merchant service CRUD, agreement flows, pool dashboard metrics, and Safe ETH gas balance alerts.
- Changed: `backend/src/middleware/auth.ts`: Added `AuthenticatedAdmin` interface and `authenticateAdmin` guard rejecting non-admin tokens with 403 Forbidden.
- Changed: `backend/src/app.ts`: Registered `adminRoutes` under `/api/v1/admin`.
- Changed: `backend/test/unit/routes.inject.test.ts`: Added injection and non-admin RBAC guard tests for `/api/v1/admin/*`.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 301 tests passed across 16 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified for admin approval, rejection, merchant creation, service CRUD, arbitration signing, and audit queries.
- G4 pass: `fast-check` 10,000 property runs passed on amount round-tripping.
- G5 pass: Adversarial route injection sweep returned structured 4xx responses, zero 500s.
- G6 pass: Error isolation verified for database, RPC, and route errors.
- G7 pass: 3 consecutive test runs passed with 301/301 tests and zero flakes.
- G8 pass: Calldata validation passes across existing loan and credit endpoints.
- G9 pass: Deliberate-bug checks: normal user token accessing `/api/v1/admin/*` rejected with 403; bad admin credentials return 401; approval response contains D-22 role permanence warning; Safe low gas threshold (<0.01 ETH) correctly flags warning.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pass: GitHub Actions CI run 39208389442 passed all jobs (ci in 24m48s, Backend in 47s), exit 0.
Commit: feat: admin operations and immutable audit logs (P4.6)

### C-081 · P4.7 · Generic No-500 Adversarial Sweep & Integration · 2026-10-19
Type: feature
Decisions: G5, Zero-500 Policy, Strict Error Envelope
Files:
- New: `backend/src/lib/routeCrawler.ts`: Generic route crawler discovering routes dynamically, parameter extraction and substitution, fast-check adversarial generators, and security leak assertion (`assertNo500AndNoLeaks`).
- New: `backend/test/unit/adversarial.sweep.test.ts`: Automated dynamic route crawler test executing 1,000 structurally random adversarial payloads per route using `fast-check` across all discovered routes, parameterized injection tests, and non-JSON body boundary tests.
- Changed: `backend/src/app.ts`: Added `onRoute` hook support to `buildApp`, Fastify v5 `routerOptions: { maxParamLength: 1000 }` to permit parameterized fuzzing, and registered `setNotFoundHandler` guaranteeing the Indico standard error envelope on 404s.
- Changed: `backend/src/lib/errors.ts`: Sanitized all Prisma errors (`PrismaClientInitializationError`, `PrismaClientUnknownRequestError`, `PrismaClientRustPanicError`, `PrismaClientValidationError`) preventing raw query/credential leakage, and sanitized Fastify internal error messages.
- Changed: `backend/test/unit/routes.inject.test.ts`: Updated 404 assertion to expect Indico structured error envelope (`body.error.code === "NOT_FOUND"`).
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 306 tests passed across 17 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified across all routes for parameter variations and body shapes.
- G4 pass: `fast-check` 10,000 property runs on amount and 1,000 adversarial payloads per discovered route.
- G5 pass: Generic dynamic crawler sweep across all API routes returned structured 4xx responses, zero 500s.
- G6 pass: Error isolation verified for database, RPC, and route errors; zero Prisma diagnostics leaked.
- G7 pass: 3 consecutive test runs passed with 306/306 tests and zero flakes.
- G8 pass: Calldata validation passes across existing loan and credit endpoints.
- G9 pass: Deliberate-bug checks: unhandled database error sanitization verified; non-existent route structured 404 verified; adversarial path param injection verified.
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pass: GitHub Actions CI run 39231208668 passed all jobs (ci in 33m6s, Backend in 48s), exit 0.
Commit: feat: generic no-500 adversarial route crawler and error isolation (P4.7)

### C-082 · Real-Time On-Chain Event Indexer & State Replayer · 2026-10-20
Type: feature
Decisions: PRD §2 (Option B: Web2 DB replica deterministically rebuilt from chain events), Rule 9 (Read-model immutability)
Files:
- New: `backend/src/modules/indexer/indexer.schemas.ts`: Types and schemas for decoded chain logs, checkpoints, and sync status.
- New: `backend/src/modules/indexer/indexer.projector.ts`: Pure state transition functions projecting on-chain events (`CreditMinted`, `CreditBurned`, `Spent`, `LoanOpened`, `LoanExtended`, `LoanRepaid`, `LoanDefaulted`, `Deposited`, `Withdrawn`, `AccountMoved`, `UserApprovalSet`) into PostgreSQL read models (`read_credit_balances`, `read_loans`, `read_pool_deposits`) and immutable `chain_events` table with exact BigInt amount arithmetic.
- New: `backend/src/modules/indexer/indexer.service.ts`: Block range synchronization using Viem `getLogs`, atomic transaction commits, checkpoint tracking (`indexer_checkpoints`), lag status, and full deterministic event replayer (`replayAllEvents`) reconstructing PostgreSQL state from empty tables.
- New: `backend/test/unit/indexer.test.ts`: 11 unit tests covering all event projections, borrower collateral locking/releasing, loan lifecycle transitions, pool deposits/withdrawals, duplicate event idempotency, and the PRD §2 state replay determinism test.
- Changed: `backend/src/lib/viem.ts`: Added canonical event signatures to `INDICO_LEDGER_ABI` matching `contracts/src/interfaces/IIndicoLedger.sol` and `docs/event-catalogue.md`.
Gate (Vitest v2.1.9, TypeScript 5.8):
- G1 pass: 317 tests passed across 18 test suites, 0 failed, 0 skipped, exit 0.
- G2 pass: `npx tsc --noEmit` exit 0, clean build with strict flags (0 errors, 0 warnings).
- G3 pass: DTO partition tables verified for all on-chain events and projected state tables.
- G4 pass: `fast-check` 10,000 property runs on amount and 1,000 adversarial payloads per discovered route.
- G5 pass: Adversarial route crawler sweep verified zero 500s across all API routes.
- G6 pass: Error isolation verified for database, RPC, and route errors; zero Prisma diagnostics leaked.
- G7 pass: 3 consecutive test runs passed with 317/317 tests and zero flakes.
- G8 pass: Calldata validation passes across existing loan and credit endpoints.
- G9 pass: Deliberate-bug checks: duplicate `(txHash, logIndex)` event execution rejected (idempotency verified); replay from `chain_events` matches pre-wipe state bit-for-bit (PRD §2 verified).
- G11 pass: Fastify route table and OpenAPI Swagger schemas verified at `/docs`.
- G12: this entry.
- G10 pending: owner pushes, then CI verification via GitHub Actions.
Commit: feat: real-time on-chain event indexer and state replayer

### C-083 · Interactive Web Test Frontend & Confirmed Scope Verifier · 2026-10-20
Type: feature
Decisions: Confirmed Feature List (docs/feature-list.md §1, §2, §3), D-22 (Permanence warning modal), Rule 9 (Zero-ABI architecture)
Files:
- New: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/index.html`: Vite + Vanilla TypeScript SPA project configuration with zero Flutter dependencies required for local testing.
- New: `frontend/src/api.ts`: Typed REST client connecting to all Fastify v1 endpoints (`/auth`, `/profile`, `/terms`, `/assets`, `/loans`, `/credit`, `/merchants`, `/history`, `/admin`).
- New: `frontend/src/wallet.ts`: Dual-mode Web3 wallet supporting EIP-1193 browser wallets (MetaMask/Brave/Coinbase) and an in-memory Viem simulated wallet for automated local testing without browser extensions.
- New: `frontend/src/style.css`: Obsidian & neon dark theme with glassmorphism, responsive cards, modals, toast alerts, and metric widgets.
- New: `frontend/src/ui.ts`: Toast system, D-22 modal alerts, Base Sepolia block explorer links, currency formatters.
- New: `frontend/src/views/userView.ts`: Interactive User Portal verifying auth, wallet binding, terms review & on-chain signature, asset upload with browser SHA-256 computation, credit balances (1 credit = 1 USDC), merchant spending, 80% borrowing ratio, 90-day loan repayment & extension, and Indico AI Assistant.
- New: `frontend/src/views/adminView.ts`: Interactive Admin Portal verifying separate admin auth, user list with D-22 role permanence modal, merchant onboarding, services cataloging, arbitration agreement transmission and execution, shared pool & loan dashboard, Safe Base ETH gas alerts, and audit log CSV export.
- New: `frontend/src/views/checklistView.ts`: Automated Feature List Verifier covering 100% of confirmed features from `docs/feature-list.md` (all 21 items across User, Platform, and Admin) with real-time pass/fail reporting, timing, and JSON payload inspection.
- New: `frontend/src/main.ts`: Application shell, navigation router, API health heartbeat indicator, and wallet switcher.
Gate:
- G1 pass: `npm run build` in `frontend/` succeeds with zero TypeScript errors and produces optimized production bundles in `frontend/dist/`.
- G2 pass: All 317 backend unit tests across 18 test suites in `backend/` pass with zero failures.
- G3 pass: Zero ABI leakage to frontend: all transactions consume prepared calldata from the backend.
- G4 pass: Strict 6-decimal string amount representation preserved across all frontend views and forms.
- G12: this entry.
- G10 pending: owner commits and pushes to GitHub repository.
Commit: feat: interactive web test frontend and 100% confirmed feature list verifier

### C-084 · D-69, D-70 · Merchant onboarding with its signed agreement; per-merchant deposit box; `syncDeposit` removed · 2026-11-12
Type: fix and feature (reopens the frozen interface: version 1.1.0)
Decisions: D-69, D-70 (owner approved, 2026-11-12); D-22, D-38, D-40, D-41, D-67 applied
Root cause: two changes reached `main` after the `interface-v1.0.0` freeze with no decision entry
and no gate: `setMerchantApproved` wrote `termsSigned` and emitted `TermsSigned` for a merchant
whose wallet never signed (D-69), and `syncDeposit` credited unbooked USDC to whoever called first,
which made the keeper key hold `ADMIN_ROLE` (D-70). Both are replaced here.
Files:
- Changed: `contracts/src/IndicoLedger.sol`:
  - `setMerchantApproved(m, approved, agreementHash)` (D-69): approval reverts `ZeroAgreementHash`
    after `_admit`'s checks, records `merchantAgreement[m]`, emits `MerchantAgreementRecorded(m,
    termsHash, agreementHash)`; a revoke with a non-zero hash reverts `AgreementHashOnRevoke`. It
    never writes a terms signature. The merchant terms checks in `spend` and `deposit` are deleted:
    an approved merchant always has a recorded agreement, so they could no longer fail.
  - The first approval assigns `depositBoxOf[m]`, a CREATE2 address from the ledger with salt =
    the merchant and the immutable `boxCodeHash`, and emits `DepositBoxAssigned(m, box)`; no
    external call (D-70).
  - `sweep(merchant)`: permissionless, `nonReentrant`, `whenNotPaused`; reverts
    `NotApprovedMerchant`, deploys the box on the first sweep, calls its `release()`, mints the
    shares to the merchant on the change in the ledger's balance (`ZeroShares` if none). `deposit`
    and `sweep` share the private `_mintShares`. `Create2.deploy`'s return value is assigned to
    `box` (Slither `unused-return` otherwise, medium).
  - `syncDeposit` deleted.
- New: `contracts/src/MerchantDepositBox.sol`: holds a merchant's USDC; `release()` sends its whole
  balance to the ledger and reverts `NotLedger` for any other caller; no ETH, no other function.
- Changed: `contracts/src/interfaces/IIndicoLedger.sol`: the new signature, `sweep`,
  `merchantAgreement`, `depositBoxOf`, the two events, `ZeroAgreementHash`,
  `AgreementHashOnRevoke`; `syncDeposit` and `MerchantTermsNotSigned` removed.
- New: `contracts/test/unit/MerchantOnboarding.t.sol`: 26 tests: the agreement rules and exact
  writes, no `TermsSigned`; the box address assigned once and kept on re-approval; sweep from any
  caller credits only the box's merchant (exact writes, fuzz over amount and caller); two boxes
  never mix; a direct transfer to the ledger is not swept; only the ledger can release; revoked,
  paused, empty, unknown merchant; fee on transfer; no role can redirect a box.
- Changed tests, mechanically for the new signature and the deleted checks: `Fixture.sol`,
  `StateDiff.t.sol`, `Membership`, `Spend`, `Pool` (the `syncDeposit` and merchant-terms tests
  deleted), `Pause`, `ParticipantMatrix`, `Constructor`, `NegativeSpace` (the call list and the
  re-entry cross product gain `sweep`), `SignTerms`, `AccountMove`, `Journeys`, `BaseFork`, the
  invariant handlers (sweep added) and the differential model (sweep and the agreement rules).
- Changed: `contracts/script/OnboardParticipants.s.sol`: passes an agreement hash.
- Changed: `handover/` regenerated, `INTERFACE_VERSION` 1.1.0; `build.py` gains messages and effects
  for the new errors and events; `README.md`: merchant onboarding, the deposit box, the role-less
  keeper key.
- Changed: `backend/src/lib/viem.ts` (ABI), `config/env.ts` (the keeper key holds no role),
  `modules/indexer/indexer.service.ts` (the keeper sweeps boxes holding USDC instead of calling
  `syncDeposit`), `modules/admin/admin.operations.service.ts` (onboarding takes the agreement's
  SHA-256), `modules/credit/credit.service.ts` (no merchant terms check); tests `indexer.test.ts`,
  `credit.test.ts` (the D-69 spend test mocks the simulation, so it no longer reaches the network).
  `frontend/src/views/adminView.ts`: onboarding asks for the signed agreement and shows the box.
- Changed (local, not pushed): `docs/decisions.md` D-69, D-70; `docs/event-catalogue.md`
  (`MerchantAgreementRecorded`, `DepositBoxAssigned`, topic0 checked against `handover/events.json`).
- Changed: `.github/aderyn-allowed-highs.txt`: the D-67 finding's two `balanceOf` lines in
  `deposit` moved to 410 and 412 (owner approved, 2026-11-12). Aderyn has no Windows build, so this
  is checked on CI only; if it also reports `sweep` (424, 426, the same pattern around
  `release()`), that is a new triage for the owner, not added here.
Size: `IndicoLedger` runtime 15,265 B (margin 9,311 B); `MerchantDepositBox` 466 B.
Slither, CI step 7 body on a scratch copy: exit 0, no IR error, 9 findings, none medium or high:
the earlier 7 plus `reentrancy-benign` on `sweep` (writes after `release()`, `nonReentrant`, the box
is the ledger's own contract) and `too-many-digits` on `_boxCode` (the creation code literal).
Gas snapshot: 27 new lines, 12 removed (the `syncDeposit` and merchant-terms tests), 477 changed.
Over 10%: the re-entry cross product +45.2% (one more function to re-enter and into), the grace
edges in the model +19.0%, four `Membership` merchant tests +12.5% to +18.2% and the pause matrix
+11.5% (a first merchant approval now writes the agreement and the box address), five `Deploy`
tests and one `Spend` test about +10% (a larger ledger to deploy).
Gate (logs in `docs/gate-logs/D-69-70/`, Forge 1.8.3):
- G1 pass: 655 passed, 0 failed, 0 skipped, exit 0.
- G2 pass: src lines 310/310, branches 88/88.
- G3, G4 pass: exit 0 each.
- G5 pass: seeds 1 and 2, 655 passed each.
- G6 pass: three runs, 655 passed each.
- G7 pass: `ci` profile, 655 passed.
- G8 pass: snapshot check 588 passed after regeneration.
- G9 pass, `G9.log`: 16 of 16 caught, sources restored byte-identical: K1 approval without a hash;
  K2 revoke accepts a hash; K3 agreement not recorded; K4 a new box on every approval; K5 approval
  writes a wallet signature; K6 agreement event without the terms version; K7 sweep credits the
  caller; K8 sweep without the merchant check; K9 sweep while paused; K10 sweep not
  `nonReentrant`; K11 sweep never deploys the box; K12 box address with the wrong salt; K13 deposit
  without the merchant check; K14 anyone may release a box; K15 release sends half; K16 release
  pays `tx.origin`.
- G13 pass. Handover `--check` current.
- Backend: `tsc --noEmit` exit 0; 361 tests passed, 0 failed.
- G10 pending: owner pushes. Deep run on this code, then the tag `interface-v1.1.0` and the Sepolia
  redeploy with a keeper key that holds no role (and `ADMIN_ROLE` revoked from the old keeper on the
  current deployment).
Open items: none raised.
Commit: feat: merchant onboarding records the signed agreement, per-merchant deposit box with permissionless sweep, syncDeposit removed (D-69, D-70)

### C-085 · D-69, D-70 done · CI and Deep fuzz green · 2026-11-13
Type: chore
Files: none changed in code.
- G10: CI run 43256189858 on `5925a36` (`main`) green, step 7b (Aderyn) included, so the allowlist
  lines 410 and 412 match and `sweep` raised no new high.
- Deep fuzz pass: run 43265659531 on `5925a36`, dispatched by the owner: 49 of 49 jobs green, each
  shard's D-42 guard passed. D-69 and D-70 are done. Longest shard `Pool.t.sol`, 108.1 minutes (30%
  of 360).
- Next, the owner: tag `interface-v1.1.0`; revoke `ADMIN_ROLE` from the old keeper on the current
  Sepolia ledger; redeploy to Sepolia with a keeper key that holds no role.
Commit: docs: record D-69 and D-70 CI and Deep fuzz green

### C-086 · P3.1 redeploy · Base Sepolia ledger for interface 1.1.0 · 2026-11-13
Type: chore (deployment; `src/` unchanged)
Decisions: D-68, D-69, D-70
- Deployed by the owner from the `deployer` keystore: `0xBB1925cf6E5D6C66255B1B13a0430E7643b990D3`,
  block 57981793, tx `0x10233b1d…90ac70`; source verified on BaseScan and Sourcify. Checked on chain:
  runtime 15,265 B (the gated build), Circle's Sepolia USDC, exactly three `RoleGranted` events, all
  to the admin EOA (D-68), not paused.
- Terms hash set by the owner to the SHA-256 of the terms text the backend serves,
  `0x632842…98fb3df`; the backend's fallback constant matches no text and is not used once set.
- Keeper `0x43D8Df89c908c47f06BD2A4246f954B8208b8d49`: holds no role (D-70), funded with gas.
- Found: `0x422D36E2198863C5b2A6B8E2865fBf5196de96cF` (block 50090895), the post-freeze build the
  backend was pointed at, was never recorded in `docs/deployments.md`; its only role grants went to
  the admin EOA, and no keeper key was ever configured, so nothing needed revoking. It and the P3.1
  ledger `0xa51D…eEF0` are recorded as retired.
- First attempt stopped before broadcasting (`Failed to decode constructor arguments`) on stale build
  artifacts; nothing was sent (deployer nonce unchanged); `forge clean`, then the deploy above.
- The Infura URL in `contracts/.env` returns HTTP 402; the deploy used the public
  `https://sepolia.base.org`.
Files:
- Changed: `docs/deployments.md`: the new ledger, keeper and terms hash; both earlier ledgers retired.
- Changed: `contracts/script/OnboardParticipants.s.sol`: the ledger comes from `LEDGER_ADDRESS`
  instead of a hard-coded address. `forge fmt --check` and `forge build --deny warnings` exit 0.
Merchant and user onboarding: by the owner from the admin frontend, not this script.
Commit: deploy: Base Sepolia ledger for interface 1.1.0, keeper with no role, terms hash of the served text

### C-087 · AD-07, D-69 · Signed merchant agreement stored and checked against the chain · 2026-11-13
Type: feature (backend, admin)
Decisions: D-69 applied; admin audit D3 partly closed
Why: D-69 records the signed agreement's SHA-256 on-chain, but the backend could not store the file
itself: `agreement/sign` took only a path string, and `createMerchant` invented a path to a file that
never existed. The signed list requires "upload the signed copy" (AD-07).
Files:
- Changed: `backend/src/modules/admin/admin.operations.service.ts`: `uploadMerchantAgreementFile`
  (404 unknown merchant; 400 empty; 413 over 20 MB; 400 unless PDF, PNG or JPEG by content; stored
  encrypted at `agreements/<merchantId>/<sha256>.enc`; merchant set SIGNED, agreement row and audit
  `AGREEMENT_FILE_UPLOADED` in one transaction; returns the SHA-256 and whether it equals
  `merchantAgreement(wallet)` on the ledger, `null` when nothing is recorded or the RPC fails);
  `getMerchantAgreementFile` (404 when none stored; returns the decrypted file and its SHA-256).
  `createMerchant` no longer invents a storage key or an agreement row.
- Changed: `backend/src/modules/admin/admin.routes.ts`: `POST /admin/merchants/:id/agreement/file`
  (multipart field `file`, 201) and `GET` (download, header `X-Agreement-SHA256`), admin only.
- Changed: `backend/src/lib/storage.ts`: `saveEncryptedAt(relativeKey, bytes)`, which
  `saveEncryptedFile` now uses; `detectFileType`, moved from `assets.routes.ts`, which imports it.
- Changed: `backend/test/unit/admin.operations.test.ts`: partition table and 12 tests (11 for the file,
  one for the invented key); `routes.inject.test.ts`: 401 and 403 on both routes, 400 for a JSON body.
- Changed: `frontend/src/api.ts`, `frontend/src/views/adminView.ts` (local test tool): uploads the file
  after creating the merchant and refuses to approve on-chain if the stored hash differs; the six
  hard-coded ledger addresses point at the new ledger.
- Changed: `admin_api_audit.md` (section 0, for the admin dashboard team) and new
  `FLUTTER_UPDATE_1.1.md` (for the Flutter developer).
Gate (backend):
- G1 pass: 375 passed, 0 failed (red phase: the 12 new service tests failed on the missing methods).
- G2 pass: `tsc --noEmit` exit 0 (backend and frontend).
- G5 pass: the adversarial route sweep covers both new routes, no 500.
- G9 pass: 6 of 6 caught, source restored byte-identical: B1 file-type check removed; B2 size limit off
  by one; B3 storage key not by hash; B4 always reports a match; B5 storage key not recorded; B6
  download without a stored file.
- G10 pending: owner pushes.
Open items: none raised. Storage is the local disk (`STORAGE_DRIVER=local`): on a host without a
persistent disk, uploaded agreements and asset documents are lost on redeploy.
Commit: feat: admin uploads and downloads the merchant's signed agreement, stored encrypted and checked against the hash on-chain (AD-07, D-69)

### C-088 · Fresh start and end-to-end interface test on Base Sepolia, ledger 1.1.0 · 2026-11-14
Type: chore (test run, test tooling, docs)
Decisions: none new
- Both databases emptied at the owner's request (local, and the Neon database Render uses), keeping
  `admin_users`; the indexer checkpoint set to the ledger's deployment block 57981793.
- Full journey through the interface, the owner confirming every wallet prompt: merchant onboarded
  with a signed PDF (agreement hash recorded, deposit box assigned, no wallet terms signature); user
  registered, wallet bound, approved on-chain with the backend's account reference; terms signed;
  asset registered (1,000 credit); 50 credit paid to the merchant (no fee); 20 USDC sent to the
  merchant's deposit box and swept by Render's role-less keeper into 20 USDC of shares; 10 USDC
  borrowed (12.5 locked); 10 USDC repaid (exact allowance). Refusals checked with no wallet prompt:
  borrow above pool cash, spend above unlocked credit, extend before the window. The live
  dashboard's indexer showed every event.
- Found and not yet fixed (owner's call): the dashboard sends transactions to the retired ledger
  `0x422D…` with the old two-argument approval; no email delivery exists (verification and reset
  impossible with `NODE_ENV=production`); with `NODE_ENV=development` the API returns raw
  verification and reset tokens (Render runs development); `DOCUMENT_ENCRYPTION_KEY` on Render is the
  public placeholder; the indexer starts 50 blocks back when no checkpoint exists; the local Infura
  RPC returns 402. Secrets pasted during the session must be rotated (Neon, keeper key, JWT secret).
Files:
- New: `backend/scripts/reset-db.mjs`: shows row counts, empties every table but `admin_users` only
  with `--yes`, sets the indexer checkpoint, deletes stored files.
- Changed: `frontend/src/api.ts` (logout clears the session even when the server rejects it),
  `frontend/src/views/userView.ts` (asset types 0 to 5 as on the ledger; the old list sent
  "Promissory note" as 3, recorded on-chain as a bond). Local test tool; `tsc --noEmit` exit 0.
- New: `ADMIN_DASHBOARD_UPDATE_1.1.md`: what the admin dashboard must change, by priority.
- Changed: `FLUTTER_UPDATE_1.1.md`: section 6, the app-level findings of this test.
Commit: chore: database reset script, test frontend fixes, dashboard and Flutter update guides from the Sepolia interface test

### C-089 · AD-19 · Admin AI console: amount parsing, random memo, pre-check, merchant commands · 2026-11-14
Type: fix and feature (backend)
Decisions: D-27, D-63 applied; O-043 (memo opaque); admin audit D3 (signed agreement re-sent)
Root causes, found in C-088's test:
- The credit commands took the first number in the prompt as the amount, so "Issue credit to 0x…
  amount 1000" prepared a transaction for 0 (the "0" of "0x").
- The on-chain memo was a fixed text (`ADMIN_MANUAL_ISSUE`, `CASH_SETTLEMENT`), so no two issuances
  could be told apart and no payment reference could be recorded.
- Nothing checked the ledger before the preview, so a transaction that would revert (not a user,
  paused, cap, above available) was handed to the admin to sign.
- `sendMerchantAgreement` overwrote a SIGNED agreement with SENT, losing the signed state; the
  shared function is fixed, so the REST route and the console both refuse it (409).
- Adding or updating services and sending an agreement (AD-05, AD-06, AD-19) were missing.
Files:
- Changed: `backend/src/modules/ai/ai.service.ts`: `prepareAdminCredit` for issue and debit: the
  amount is read after removing addresses and the reference; 0, missing or over 6 decimals is
  refused; the ledger is read (`participantRole`, `paused`, `credit` or `available`) and every
  reverting case returns ERROR with no transaction; the memo is 32 random bytes; the admin's
  `ref …` stays off-chain, saved with the memo in an `AI_CREDIT_PREPARED` audit row.
  `handleMerchantCommand`: add service, update a service's price, mark agreement sent; merchant by
  wallet or exact name, unknown or ambiguous refused; service errors returned as ERROR. Menu lists
  the new commands.
- Changed: `backend/src/modules/admin/admin.operations.service.ts`: `sendMerchantAgreement` throws
  `ConflictError` for a SIGNED agreement, before any write.
- Changed: `backend/src/lib/viem.ts`: `participantRole` and `paused` views in the ABI.
- Changed: `backend/test/unit/ai.test.ts`: two partition tables and 19 tests (amount in either
  order, missing, zero, 7 decimals, reference and memo, each refusal, the cap and available on both
  sides of the boundary, merchant debit, ledger unreadable, the three merchant commands with their
  refusals, the menu); the two existing preview tests mock the ledger reads.
  `admin.operations.test.ts`: a signed agreement is not re-sent.
- Changed: `ADMIN_DASHBOARD_UPDATE_1.1.md` item 10: the new commands, what the backend now
  guarantees, the limitations removed.
Gate (logs in `docs/gate-logs/C-089/`):
- Red phase: 17 new tests failed on the old code.
- G1 pass: 394 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 14 of 14 caught, sources restored byte-identical: A1 amount read with the
  address; A2 zero accepted; A3 fixed memo; A4 reference digits read as amount; A5 pause ignored;
  A6 issue to a merchant; A7 cap off by one; A8 available ignored; A9 RPC failure ignored; A10 no
  audit row; A11 ambiguous merchant accepted; A12 service match case-sensitive; A13 signed agreement
  re-sent; A14 debit of exactly available refused. A7 was missed on the first run; the cap test now
  checks both sides of the boundary, and the debit test likewise (A14).
- G10 pending: owner pushes.
Commit: fix: admin AI console reads the amount in any order, uses a random memo with an off-chain reference, checks the ledger before a preview, adds merchant service and agreement commands (AD-19)

### C-090 · AI-03, L-04 · User AI assistant: repay with its USDC approval, max borrow capped by pool cash · 2026-11-14
Type: fix (backend)
Decisions: none new
Root causes, found reviewing the Flutter debug APK against the PRD:
- `REPAY_LOAN` returned only the repay transaction and dropped the USDC approval that
  `prepareRepayCalldata` builds when the allowance is short, so a client signing it would send a
  repay that reverts.
- The balance answer's "Max Borrowable Now" was 80% of available credit only; a loan is also
  refused above the pool's cash (L-04), so it overstated what could be borrowed.
Files:
- Changed: `backend/src/modules/ai/ai.schemas.ts`: `preparedTxs`, every transaction to sign in
  order; `preparedTx` stays, set only when there is exactly one (so an older client can never send
  a repay without its approval).
- Changed: `backend/src/modules/ai/ai.service.ts`: repay returns `[approvalTx?, repayTx]` and
  `preview.walletApprovals`; the balance answer reads `poolAvailable` and reports the smaller of
  the limit and the pool's cash, says when the pool is the limit, and falls back to the limit,
  marked "before pool liquidity", if the ledger cannot be read (`preview.poolAvailable` null).
- Changed: `backend/test/unit/ai.test.ts`: a partition table and 4 tests for the maximum (pool
  above, exactly at, below the limit, empty, unreadable); a repay needing approval returns both
  transactions in order with no single `preparedTx`; the existing repay and balance tests assert
  the new fields.
- Changed: `FLUTTER_UPDATE_1.1.md` section 7.8: sign `preparedTxs` in order; the repay workaround
  removed; loan numbers are the on-chain id (the API sends no `loanNumber`, so the app already
  shows the on-chain id).
Gate (logs in `docs/gate-logs/C-090/`):
- Red phase: 5 tests failed on the old code.
- G1 pass: 399 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 6 of 6 caught, source restored byte-identical: R1 approval dropped; R2 order
  reversed; R3 a single `preparedTx` always sent; P1 pool ignored; P2 pool limit `<=`; P3 an RPC
  failure read as an empty pool.
- G10 pending: owner pushes.
Commit: fix: user AI repay returns the USDC approval before the repay, max borrowable capped by pool cash (AI-03, L-04)

### C-091 · U-01, U-03 · New passwords need an uppercase letter, a number and a symbol · 2026-11-14
Type: feature (backend)
Decisions: owner's choice, 2026-11-14: 8 or more characters with at least one uppercase letter,
one number and one symbol, for registration, reset and change.
Files:
- New: `backend/src/lib/password.ts`: `newPasswordSchema(label)`, one rule for every new password:
  8 to 128 characters, an uppercase `A-Z`, a digit `0-9`, a symbol (anything not a letter, digit
  or whitespace, so an accented letter or a space is not one); each broken part reported, so the
  message lists everything missing. `PASSWORD_RULE`, the sentence for the apps.
- Changed: `backend/src/modules/auth/auth.schemas.ts` (register, reset confirm) and
  `backend/src/modules/profile/profile.schemas.ts` (change password) use it. Login is unchanged
  (any non-empty password), so accounts created under the old 8-character rule still sign in.
- New: `backend/test/unit/password.test.ts`: a 16-row partition table run against all three
  schemas, each refusal checked to name exactly the broken parts; each of 31 symbols accepted; the
  rule sentence; login still accepting an old-rule password.
- Changed: `backend/test/unit/auth.schemas.test.ts`, `profile.schemas.test.ts`: the boundary rows
  use passwords that meet the rule; `12345678` is now a refused row.
- Changed (local, not pushed): `FLUTTER_UPDATE_1.1.md` section 7.8, the rule for the app.
Gate (logs in `docs/gate-logs/C-091/`):
- Red phase: the new file failed to load (no rule module) and `12345678` was still accepted.
- G1 pass: 547 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G5 pass: the adversarial route sweep runs over the three routes, no 500.
- G9 pass, `G9.log`: 9 of 9 caught, source restored byte-identical: W1 minimum 7; W2 maximum 129;
  W3 to W5 each requirement removed; W6 a space counted as a symbol; W7 an accented letter
  counted as a symbol; W8 any Unicode digit counted as a number; W9 a lowercase letter also
  required.
- G10 pending: owner pushes.
Commit: feat: new passwords need 8 or more characters with an uppercase letter, a number and a symbol (U-01, U-03)

### C-092 · AD-19 · Admin AI console: lookup wording, merchant lookups, natural add-service wording · 2026-11-14
Type: fix (backend)
Decisions: none new
Found by the owner testing the new admin dashboard's AI console:
- "look up 0x…" showed the command menu: the lookup matched only "lookup" written as one word or
  the word "user".
- "Lookup user 0x7b4C…" answered "User not found": that wallet is TestMerchant's (an approved
  merchant holding 50 credit, read from the ledger), and the lookup searched users only.
- "Add service x service for merchant TestMerchant to 70" showed the menu: add-service accepted
  only "… price N".
Files:
- Changed: `backend/src/modules/ai/ai.service.ts`:
  - A lookup is any of "look up", "lookup", "find", "show", "who is", "details", "info" or "user"
    with an email, a wallet, or "merchant <name>". "Show active and overdue loans" (no target) stays
    the loans answer.
  - A wallet or name that is not a user's but a merchant's returns `ADMIN_LOOKUP_MERCHANT`: name,
    wallet, on-chain approval, agreement status, deposit address, credit received, pool position
    (`maxWithdraw`), number of services. The database fields still show, and the on-chain figures
    read "unavailable", when the ledger cannot be read. Neither: "User not found. No user or merchant
    matches …". `ADMIN_LOOKUP_USER` is unchanged for users.
  - Add-service takes the price after "price", "price of", "at", "for" or "to", with an optional
    "USDC" or "credit" after it; the form naming "merchant" is tried first, so a service name may
    contain "for". "Add service …" with no price answers with the correct wording instead of the
    menu. The menu lists "Lookup merchant [name or wallet]".
- Changed: `backend/src/lib/viem.ts`: `maxWithdraw` in the ABI.
- Changed: `backend/test/unit/ai.test.ts`: two partition tables, 17 tests: six lookup verbs; the
  loans answer kept; merchant record by wallet and by name; the ledger unreadable; neither; five
  add-service wordings; the missing price; the menu line.
- Changed (local, not pushed): `ADMIN_DASHBOARD_UPDATE_1.1.md` item 10.
Gate (logs in `docs/gate-logs/C-092/`):
- Red phase: 14 tests failed on the old code.
- G1 pass: 564 passed, 0 failed, three runs alike, and again after the menu line (`G1-final.log`).
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 10 of 10 caught, source restored byte-identical: K1 "look up" not recognised;
  K2 "show" alone always a lookup; K3 no merchant fallback; K4 name match case-sensitive; K5 a ledger
  failure hides the merchant; K6 pool position read from credit; K7 the "merchant"-first wording
  removed; K8 "to" not accepted before the price; K9 a unit suffix not accepted; K10 a missing price
  shows the menu.
- G10 pending: owner pushes, then Render redeploys.
Commit: fix: admin AI console understands look up and find, looks up merchants, accepts natural add-service wording (AD-19)

### C-093 · Indexer and keeper fit a free RPC plan · 2026-11-15
Type: fix (backend)
Decisions: owner's choice, 2026-11-15: Alchemy's free plan for mainnet, with the backend tuned to stay
inside it.
Root cause: the worker checked the chain every 3 s and, inside every `syncBlockRange`, read each
approved merchant's `depositBoxOf` and its USDC balance: about 300 million Alchemy compute units a
month with 5 merchants, against 30 million free (about $150 a month pay-as-you-go). This is also why
Infura's free tier answered 402 on testnet. Alchemy's free plan also limits `eth_getLogs` to 10
blocks per call; the worker asked for up to 2,000 when catching up.
Files:
- Changed: `backend/src/config/env.ts`: `POLL_INTERVAL_MS` (default 15,000, at least 1,000),
  `SWEEP_INTERVAL_MS` (default 60,000, at least 5,000), `LOG_BLOCK_RANGE` (default 10, 1 to 10,000).
  The defaults fit the free plan: a check every 15 s on Base's 2-second blocks asks for about 7
  blocks. A provider without the 10-block limit can raise `LOG_BLOCK_RANGE` for faster catch-up.
- Changed: `backend/src/modules/indexer/indexer.service.ts`: `nextRange` (at most `LOG_BLOCK_RANGE`
  blocks, null when caught up); `sweepIfDue` (the deposit-box sweep on its own timer, nothing read
  without a keeper key, a failed merchant lookup logged and retried next round); each assigned box
  address read once and cached (a box never changes once assigned, D-70; an unassigned one is read
  again); `syncBlockRange` no longer sweeps; "no keeper" is `null`, not `undefined`.
- Changed: `backend/src/worker.ts`: uses `nextRange`, `sweepIfDue` and `POLL_INTERVAL_MS`.
- Changed: `backend/test/unit/indexer.test.ts`: range partition table (7 rows), box cache, sweep
  timer and its boundary, no keeper, failed lookup, `syncBlockRange` without a sweep. Fix to an
  existing test: "does nothing without a keeper key" passed `undefined`, which JavaScript replaces by
  the default keeper, so with a local keeper key it reached a real wallet and passed only because
  that call failed; it now passes `null`.
- New: `backend/test/unit/env.test.ts`: defaults, accepted and refused values for the three settings.
Estimate after the change (5 merchants): about 15 million units for indexing, about 5 million for
the sweep, under 1 million for about 100 user actions a day: about 21 million a month, inside the
free 30 million. New transactions reach the read model within about 15 s, deposits within a minute.
Live check: the worker run for 30 s against Base Sepolia indexed exactly 10 blocks, swept once, and
waited for the next check.
Gate (logs in `docs/gate-logs/C-093/`):
- Red phase: 29 tests failed on the old code.
- G1 pass: 593 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 12 of 12 caught, sources restored byte-identical: Q1 range one block too long;
  Q2 caught-up check off by one; Q3 range past the head; Q4 box never cached; Q5 empty box cached; Q6
  sweep timer ignored; Q7 timer boundary `<=`; Q8 sweeps without a keeper; Q9 lookup failure
  escapes; Q10 default poll 3 s; Q11 default range 2,000; Q12 no minimum poll.
- G10 pending: owner pushes, then Render redeploys.
Commit: fix: indexer and keeper fit a free RPC plan: 15 s checks, at most 10 blocks per log query, deposit boxes swept once a minute with cached addresses

### C-094 · AD-02 · User approval in one step: the Approve button prepares the on-chain approval · 2026-11-15
Type: feature (backend)
Decisions: owner's request, 2026-11-15; D-22, D-60, D-64, CLAUDE.md rule 6 and rule 9 applied
Why: approving a user took two separate admin actions, `POST /admin/users/:id/approve` (database
only) and then `setUserApproved` sent by the dashboard, so a user could be approved in one place and
not the other. The backend holds no key with a role (rule 6), so it cannot send the on-chain approval
itself; one button now means one wallet signature, and the database follows the chain (rule 9),
through the indexer, which already sets `isApproved` from `UserApprovalSet`.
Files:
- Changed: `backend/src/modules/admin/admin.operations.service.ts`: `approveUser` no longer writes
  `isApproved`. It refuses a user with no bound wallet (400, before any read), reads
  `participantRole`, `approvedUser` and `accountRefOf`, and refuses what the ledger would refuse:
  already approved, a merchant wallet (D-22), a retired wallet (D-64), a wallet linked to another
  reference (D-60) (409 each); an unreadable ledger is 503. Otherwise it records
  `USER_APPROVAL_PREPARED` in the audit log and returns `approvalTx` =
  `setUserApproved(wallet, true, accountRef)` to the ledger, with the D-22 warning.
- Changed: `backend/src/modules/admin/admin.schemas.ts`, `admin.routes.ts`: the approve response is
  `{ user, walletAddress, accountRef, rolePermanentWarning, approvalTx }`.
- Changed: `backend/src/lib/viem.ts`: `accountRefOf` in the ABI.
- Changed: `backend/test/unit/admin.operations.test.ts`: partition table and 8 tests replacing the
  old "approves user" test, which asserted the database write this change removes.
- Changed (local, not pushed): `ADMIN_DASHBOARD_UPDATE_1.1.md` item 11.
Not changed: `reject` still writes the database only; revoking on-chain stays the dashboard's
separate transaction. The local test frontend (`frontend/`) still shows its two buttons.
Gate (logs in `docs/gate-logs/C-094/`):
- Red phase: the 8 new tests failed on the old code.
- G1 pass: 600 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 9 of 9 caught, source restored byte-identical: V1 no wallet check; V2 already
  approved ignored; V3 merchant allowed; V4 retired allowed; V5 link mismatch ignored; V6 approve
  false; V7 zero reference; V8 ledger failure read as a fresh wallet; V9 wrong audit action.
- G10 pending: owner pushes, then Render redeploys.
Commit: feat: admin approves a user in one step, the backend prepares setUserApproved and the database follows the chain (AD-02)

### C-095 · L-04 · `GET /loans/pool-available`, so the borrow screen stops asking the AI assistant · 2026-11-15
Type: feature (backend)
Decisions: none new
Why: the app's borrow screen learnt the pool's cash by sending "What is my balance?" to
`POST /ai/user/prompt` each time it opened (one AI request and several ledger reads), because no
endpoint returned it.
Files:
- Changed: `backend/src/modules/loans/loans.service.ts`: `getPoolAvailable()`, one `poolAvailable()`
  read on the ledger, returned as `{ poolAvailable: "20.000000", poolAvailableUnits: "20000000" }`;
  an unreadable ledger is 503 `LEDGER_UNAVAILABLE`.
- Changed: `backend/src/modules/loans/loans.routes.ts`: `GET /loans/pool-available`, signed-in users.
- Changed: `backend/test/unit/loans.test.ts`: partition table and 5 tests (0, 1 unit, 20 USDC,
  2^128 exact, ledger unreadable); `routes.inject.test.ts`: 401 without a session.
Gate (logs in `docs/gate-logs/C-095/`):
- Red phase: the 6 new tests failed on the old code.
- G1 pass: 606 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 4 of 4 caught, sources restored byte-identical: P1 wrong view read; P2 ledger
  failure answered as an empty pool; P3 float formatting; P4 no authentication.
- G10 pending: owner pushes, then Render redeploys. The app switches to it in its next build.
Commit: feat: GET /loans/pool-available returns the pool's lendable USDC for the borrow screen (L-04)

### C-096 · AI-01, AI-05, C-04 · User assistant: everyday wording, no guessed amounts or merchants · 2026-11-15
Type: fix (backend)
Decisions: none new; AI-05 (never guess an amount or recipient), C-04 (any amount), S-06 (no transfer between users)
Root causes, found by running 45 everyday phrasings through `parseUserIntent`:
- The first number in a message was taken for whatever was being parsed: "pay back 500" prepared a
  repayment of loan #500, "extend my loan by 90 days" loan #90, "pay 50 to TestMerchant and borrow
  100" a loan of 50; "borrow -50" dropped the minus sign; "pay off loan 2" became a payment of 2.
- A merchant was the first whose name contained the words typed ("pay 50 to Test"), a guess at the
  recipient, and a service could come from another merchant than the one named.
- A merchant listing services could not be paid an amount (C-04).
- Common wordings were not understood ("I need a loan of 500", "pay loan 2", "when is my loan due"),
  history was unreachable, and questions about interest, cashing out or sending credit to a person
  got an unrelated answer (the merchant list or the balance).
- Replies carried `**` markers the app shows as plain text.
Files:
- Changed: `backend/src/modules/ai/ai.service.ts`:
  - `parseUserIntent`: two new results, `MULTIPLE` (two commands or two loans: refused, one at a
    time) and `INFO` (help, no interest or fees, no cash-out, no transfer to a person: fixed answers).
    `amountsIn` reads every amount (commas, decimals, a leading minus) and skips durations and numbers
    inside words or addresses; one amount is used, two or more is none. A loan number counts only
    after "loan", "#", "number" or "id", or alone after repay or extend. More wordings for borrowing,
    repaying, loan questions and history. A wallet address names the merchant.
  - `resolveMerchant`: a merchant by wallet, full name, or the first whole words of exactly one name;
    two candidates are listed and nothing is prepared.
  - `handleUserSpendCredit`: rewritten on it; a named service is looked up at the named merchant only,
    a service offered by two merchants is a question, any amount can be paid to a merchant, a
    negative amount is refused, replies are plain text.
  - `handleUserReadStatus`: history from `HistoryService.getUserTransactions`, newest first, 8 lines.
  - Reply texts for a missing loan number or amount ask the question directly.
- Changed: `backend/test/unit/ai.test.ts`: partition table, 47 phrasings and 18 behaviour tests. Two
  existing tests changed with the behaviour they encoded: the payment test names its merchant in full
  (partial names are no longer matched), and the no-amount borrow reply has new wording.
Gate (logs in `docs/gate-logs/C-096/`):
- Red phase: 44 of the new tests failed on the old code.
- G1 pass: 670 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 16 of 16 caught, source restored byte-identical: U1 partial merchant name
  accepted; U2 ambiguous merchant picks the first; U3 two commands allowed; U4 durations read as
  amounts; U5 minus sign dropped; U6 negative payment accepted; U7 negative loan accepted; U8 any
  number read as a loan; U9 two loans allowed; U10 service from any merchant; U11 ambiguous service
  picks the first; U12 typed amount ignored for a merchant with services; U13 credit sent to a person;
  U14 history unreachable; U15 wallet address ignored; U16 markdown back.
- G10 pending: owner pushes, then Render redeploys. The app needs no change.
Commit: fix: user AI assistant understands everyday wording and never guesses an amount, loan or merchant (AI-01, AI-05, C-04)

### C-097 · AI-01, AI-03 · User assistant: tap-to-answer suggestions · 2026-11-15
Type: feature (backend)
Decisions: none new; AI-04 (a suggestion only fills in a command, money still needs the preview and the
wallet)
Why: when the assistant needed more (which loan, which merchant, which service), the user had to type
the whole command again.
Files:
- Changed: `backend/src/modules/ai/ai.schemas.ts`: optional `suggestions`, at most 6 `{ label, prompt }`;
  the app sends `prompt`, or puts it in the input box when it ends with a space. Older apps ignore it.
- Changed: `backend/src/modules/ai/ai.service.ts`: suggestions for: which loan to repay (each active
  loan with its amount); which loan to extend (loans inside their 30-day window or overdue); which
  merchant (the same command with each full name, keeping the amount); which service (each merchant's);
  a merchant's services; the directory and a merchant not found (each merchant); help and not
  understood (four starter questions); a loan with no amount ("Borrow " to fill in); the balance answer
  (repay and extend each loan in its window, and "Borrow" when something can be borrowed). Repay or
  extend with no active loan now says so. `activeLoans` reads the read model and returns none when
  unbound or unreadable.
- Changed: `backend/test/unit/ai.test.ts`: partition table and 14 tests. One C-096 test now gives the
  user an active loan, since with none the reply rightly says there is no loan instead of asking which.
Gate (logs in `docs/gate-logs/C-097/`):
- Red phase: 12 of the new tests failed on the old code.
- G1 pass: 684 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 10 of 10 caught, source restored byte-identical: S1 extend offers loans outside the
  window; S2 window a day early; S3 merchant button drops the amount; S4 repay button without the loan
  number; S5 borrow button with nothing to borrow; S6 no cap on the balance answer; S7 no cap on the
  directory; S8 no starters when not understood; S9 long amounts in labels; S10 service button without
  its merchant. S2 and S6 were missed on the first run; a loan just outside the window and a balance
  answer with 9 candidates now catch them.
- G10 pending: owner pushes, then Render redeploys.
Commit: feat: user AI assistant replies carry tap-to-answer suggestions for loans, merchants and services (AI-01, AI-03)

### C-098 · fix · C-093 corrected: the indexer keeps up with Base's 0.2-second blocks · 2026-11-16
Type: fix (backend)
Decisions: none new
Root cause: C-093 assumed a block every 2 seconds and set `LOG_BLOCK_RANGE` to 10 by default. Measured
on 2026-11-16, Base Sepolia and Base mainnet both make 10,000 blocks in 2,000 seconds, a block every 0.2
seconds. Ten blocks is 2 seconds of chain, and one round of the worker (head, checkpoint, log query,
database transaction, sweep check, overdue query, 500 ms pause) takes longer than that on Render, so the
indexer fell further behind every round. Found when two spends from `0x2D70...8314` (blocks 59472332 and
59475223, 50 credit each, both on-chain) did not reach the read model, and the app and dashboard showed
the balance before them. The spends went through MetaMask's EIP-7702 relayer, which the indexer handles:
it reads logs by the ledger's address, not by sender.
Files:
- Changed: `backend/src/config/env.ts`: `LOG_BLOCK_RANGE` defaults to 200, the public Base RPC's
  `eth_getLogs` limit; the comment states the block time and the rule (one query must cover a poll
  interval's blocks, 5 a second).
- Changed: `backend/test/unit/env.test.ts`: the default is 200; a new test that by default one log query
  covers more than a whole poll interval of 0.2-second blocks.
Correction to C-093: its cost estimate (about 21 million Alchemy units a month) is wrong. With 0.2-second
blocks and Alchemy's free 10-block log limit, no polling interval keeps up within the free 30 million;
mainnet needs a provider that allows larger log ranges, or a paid plan. To be priced again before P3.3.
Gate (logs in `docs/gate-logs/C-098/`):
- Red phase, `red.log`: the 2 changed tests failed on the old default.
- G1 pass: 685 passed, 0 failed, three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass, `G9.log`: 3 of 3 caught, source restored byte-identical: M1 default back to 10; M2 default
  70, under one poll interval; M3 poll default 60 s.
- G10 pending: owner pushes, then Render redeploys. Until then, `LOG_BLOCK_RANGE=200` on Render applies
  the fix; an existing value of 10 there overrides the new default and must be changed or removed.
Commit: fix: indexer reads 200 blocks per log query by default, so it keeps up with 0.2-second Base blocks (C-093 corrected)

### C-099 · Mainnet launch A1 to A4 · Admin from settings, network and key checks, email · 2026-12-14
Type: fix and feature (backend, test frontend)
Decisions: none new; D-38, C-086, C-098 applied
Root causes:
- A1: `prisma/seed.ts` created two admin accounts with one fixed password, printed it, and the test
  frontend logged in with it; the repository is public, so any server seeded this way had a known
  admin login.
- A2: every network setting had a testnet default (the retired ledger `0x422D...` included), and the
  RPC fallbacks were Sepolia whatever `CHAIN_ID` said, so a mainnet server missing one variable would
  quietly read testnet. The worker logged the full RPC URL, API key included.
- A3: `DOCUMENT_ENCRYPTION_KEY` defaulted to the example key printed in the repository.
- A4: no email was ever sent, so with `NODE_ENV=production` nobody could verify an account or reset
  a password.
Files:
- New: `backend/src/lib/seedAdmin.ts`: `seedAdmin` creates the one admin named by `ADMIN_EMAIL` and
  `ADMIN_PASSWORD` (new-password rule), nothing if either is missing, never twice, never prints the
  password; `assertMockDataAllowed` refuses `SEED_MOCK_DATA=true` with `NODE_ENV=production`.
- Changed: `backend/prisma/seed.ts`: uses both; the fixed accounts and password are gone.
- Changed: `frontend/src/views/checklistView.ts` (local test tool): admin email and password typed
  into two fields, never a constant.
- New: `backend/src/lib/network.ts`: chains 8453 and 84532, Circle's USDC per chain, RPC fallbacks
  per chain (mainnet never falls back to Sepolia), `rpcHost` (logs never show a URL),
  `assertRpcChains` (any RPC on another chain stops startup; at least one must answer).
- Changed: `backend/src/config/env.ts`: with `NODE_ENV=production`, `RPC_URL`, `CHAIN_ID`,
  `INDICO_LEDGER_ADDRESS`, `USDC_ADDRESS` and `DOCUMENT_ENCRYPTION_KEY` are required; the key must be
  64 hex characters and not the example key; `CHAIN_ID` must be 8453 or 84532; `USDC_ADDRESS` must be
  Circle's for the chain; chain 8453 has no ledger default. Outside production the defaults stay, the
  ledger default now the current Sepolia ledger `0xBB19...90D3` and the RPC and USDC defaults chosen
  by chain. Email settings: `EMAIL_DRIVER` (`log` or `resend`; production requires `resend`),
  `RESEND_API_KEY` and `EMAIL_FROM` (required with `resend`), `PUBLIC_API_URL` (production requires
  https; default `http://localhost:PORT`).
- Changed: `backend/src/lib/viem.ts`: fallbacks from `rpcUrlsFor`; `verifyNetwork()`, checked once
  per process. `backend/src/index.ts` and `backend/src/worker.ts` run it before starting; the worker
  no longer logs the RPC URL and exits if the check fails when run on its own.
- New: `backend/src/lib/email.ts`: `createEmailSender` (`log`, or one POST to Resend's API with no
  new dependency), `linkEmail`, `escapeHtml`.
- Changed: `backend/src/modules/auth/auth.service.ts`: registration emails a verification link,
  a reset request emails a reset link, both under `PUBLIC_API_URL`; new `resendVerification` (fresh
  link, same answer for any email). A failed send is logged without the link and never undoes the
  account change. Tokens are still returned in the response only outside production.
- New: `backend/src/modules/auth/auth.pages.ts`: the verified, link-not-valid and reset-form pages;
  the token is never written into a page; `no-store`, `no-referrer`, a strict CSP.
- Changed: `backend/src/modules/auth/auth.routes.ts`: `GET /auth/verify-email/:token` (HTML page,
  400 page for an unknown or expired token), `GET /auth/reset-password/:token` (HTML form posting to
  the existing `POST /auth/reset-password/confirm`), `POST /auth/resend-verification`. Token at most
  256 characters. The app needs no change.
- Changed: `backend/src/lib/routeCrawler.ts`: the no-500 sweep accepts HTML only from those two
  page routes, and only as `text/html`.
- Changed: `backend/.env.example`: the new settings and the production rules.
- New tests: `seedAdmin.test.ts` (18), `network.test.ts` (12), `email.test.ts` (33); `env.test.ts`
  gains the A2, A3 and A4 partition tables (37).
Gate (backend):
- G1 pass: 785 passed, 0 failed (685 before), three runs alike.
- G2 pass: `tsc --noEmit` exit 0 for the backend, the test frontend and `prisma/seed.ts`.
- G5 pass: the adversarial sweep covers the three new routes, no 500.
- G9 pass: 19 of 19 caught, sources restored byte-identical: seed skip check removed; weak password
  accepted; existing admin not checked; mock data allowed in production; production requirements
  off; example key accepted; key length 63 to 64; USDC chain check off; mainnet falling back to
  Sepolia; wrong chain ignored; RPC URL logged in full; no API key sent; registration sends nothing;
  resend to verified users; send failure thrown; referrer sent; failed verification answering 200;
  http link base in production; HTML allowed on any route. The last was missed on the first run; a
  test of the sweep's format check now catches it.
- Live: the chain check passed on the three Sepolia RPCs, and refused `CHAIN_ID=8453` with a Sepolia
  RPC. The local `.env` and `.env.example` both load.
- The old admin password: `git grep` finds it in no tracked file.
- G10 pending: owner pushes, then Render redeploys.
Still to do on testnet: delete the two old default admins from the Render database (the seed no
longer creates them, but rows already there stay), after setting `ADMIN_EMAIL` and `ADMIN_PASSWORD`
and seeding a new admin.
Commit: fix: admin from settings, production refuses testnet defaults and the example key, startup checks the chain, verification and reset emails with link pages (mainnet launch A1 to A4)

### C-100 · Mainnet launch A6 · CI step 7b builds Aderyn from source · 2026-12-14
Type: fix (CI; `src/` and `test/` unchanged)
Decisions: owner approved, 2026-12-14; D-67 unchanged
Root cause: CI had been red at step 7b since `4446684` (three commits on `main`, then `96f21ad`): the
download of `aderyn-x86_64-unknown-linux-gnu.tar.xz` answers 404. Cyfrin removed the prebuilt binaries
from the `aderyn-v0.6.8` release; its assets are now only the `.sha256` files, an installer script and
`source.tar.gz`. Not a finding and not a code change: the analyser could no longer be installed.
Files:
- Changed: `.github/workflows/ci.yml`:
  - New step 7a: `actions/cache@v5` (Node 24, as O-012) on `~/aderyn-bin`, keyed by the version, the
    source checksum and the runner image.
  - Step 7b: when the cache is empty, downloads `source.tar.gz` from the same release, checks it
    against SHA-256 `2d4afdb52bae30f8488e5d9470a281d284c0b286455b61b474e6c2e7dafe343a` (the value in
    the release's own `source.tar.gz.sha256`, and the same on two downloads), installs the toolchain
    pinned in its `rust-toolchain.toml` (`nightly-2025-09-20`), builds with
    `cargo build --release --locked -p aderyn` (dependencies exactly as in its `Cargo.lock`) and caches
    the binary. Then prints `--version`. The analysis, the report and the D-67 allowlist check are
    unchanged.
Checks: the YAML parses; the step's script passes `bash -n`; the toolchain line read from the real
archive gives `nightly-2025-09-20`; the archive's only submodules are test fixtures, not needed to
build. No Rust toolchain on this machine, so the build itself is proven on CI only.
- G10 pending: owner pushes. Pass condition: step 7b builds Aderyn, reports the same 1 high (the D-67
  `deposit` lines, allowlisted) and 5 lows as before, and the run is green. The first run builds (several
  minutes); later runs use the cache.
Commit: ci: build Aderyn v0.6.8 from its checksum-verified source and cache it, since the release binaries were removed (mainnet launch A6)

### C-101 · Mainnet launch A5 · Documents stored on S3 · 2026-12-14
Type: fix and feature (backend)
Decisions: owner's choice, 2026-12-14: AWS S3 (the client bought AWS), not Cloudflare R2
Root cause: documents and signed merchant agreements lived only on the server's disk, which Render
wipes on every deploy. `STORAGE_DRIVER=s3` was accepted by the settings but nothing implemented it,
so setting it would still have written to that disk.
- G10 for C-100 (A6): CI run #152 on `a3c8fef` green, step 7b included.
Files:
- New: `backend/src/lib/s3.ts`: `signV4` (AWS Signature Version 4, no query string) and
  `createS3Client` (PUT and GET of one object; virtual-hosted URLs on AWS, path-style with
  `S3_ENDPOINT` for an S3-compatible store; each path segment RFC 3986 encoded; the body's SHA-256
  signed; a 404 read is `null`; any other failure throws with the status only, never a key). No new
  dependency.
- Changed: `backend/src/lib/storage.ts`: `BlobStore` (`put`, `get`), `localBlobStore` (a missing
  file is `null`, other errors thrown), chosen from the settings; `StorageService.store`. Encryption
  unchanged and done before the write, so the store only ever holds ciphertext. The unused `init`
  and `basePath` removed.
- Changed: `backend/src/config/env.ts`: `S3_BUCKET` (S3 naming rules), `S3_REGION`,
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, all required with `STORAGE_DRIVER=s3`; optional
  `S3_ENDPOINT`. Production requires `STORAGE_DRIVER=s3`.
- Changed: `backend/.env.example`: the settings and the production rule.
- New: `backend/test/unit/s3.test.ts` (14): the signer against AWS's published GET Object example;
  request URL, method, body, date, body hash and signature shape; a different body signs
  differently; 404 read is null; 403, 500, 503 throw without the secret; path-style endpoint;
  segment encoding; the service stores ciphertext only and reads it back; a missing document is a
  404; a store failure is not turned into a 404; the local store's nested write and missing read.
- Changed: `backend/test/unit/env.test.ts`: the A5 settings table (production config gains S3).
Gate (backend):
- G1 pass: 828 passed, 0 failed (786 before), three runs alike.
- G2 pass: `tsc --noEmit` exit 0.
- G9 pass: 14 of 14 caught, sources restored byte-identical: wrong signing scope; key derivation
  without "AWS4"; headers unsorted; body not hashed; any error read as missing; failed write
  ignored; reserved characters not encoded; Host header sent; missing document not a 404;
  plaintext stored; local missing file throws; production allows local; secret not required;
  bucket name one character too long.
- Not done here: a live write to the real bucket, after the bucket and its key exist.
- G10 pending: owner pushes.
Commit: fix: documents and signed agreements are stored on S3, signed with SigV4 and no new dependency; production refuses local storage (mainnet launch A5)

---

## Open items

| Id | Item | Owner | Closed by |
|---|---|---|---|
| O-001 | CI has known problems: Slither installed with plain `pip` (refused on the runner) and scanning tests and libraries; invariant step with no invariant tests; gas snapshot check may use different flags than the committed snapshot | engineer | Closed by C-007 |
| O-002 | Loan matrix: `input-testing.md` says 144 cells, `Helpers.t.sol` checks 108; the agreed figure is 180 (five time points) | engineer | Closed by C-010 |
| O-003 | Re-create the lost tag: `git tag interface-v0.2.0` on current `main`, then push it, and tell the backend that v0.1.0 no longer exists | owner | Closed by C-063 |
| O-004 | GitHub CLI not installed; gate line G10 needs it | owner | Closed by C-007 |
| O-005 | Foundry was not on PATH on 2026-09-29 | owner | Closed by C-009 |
| O-006 | Backend stack: Fastify + TypeScript container (D-006). Chosen over NestJS for simpler type system and lower runtime overhead | backend | Closed by C-075 |
| O-007 | Client: what defaulted collateral held by the pool is for. Until answered it is inert and a default is a straight USDC loss to depositors | owner, client | |
| O-008 | Client: what merchants do with credit they receive. No redemption path is built until answered | owner, client | Closed by C-058 |
| O-009 | Client: arbitration wording. Clause 5 makes a merchant bound after 72 hours of silence; the confirmed admin flow has only not sent / sent / signed and cannot record that | owner, client | |
| O-010 | Client: written acknowledgement that no external audit was bought, before any real money | owner, client | before P3.3 |
| O-011 | Decisions due inside portions: duplicate approvals, zero terms hash, one address as user and merchant (P1.2); maximum declared asset value so `totalCredit` cannot overflow, zero document hash (P1.4); issuing credit to an unapproved address (P1.5); first-deposit inflation mitigation (P1.7) | engineer proposes, owner approves | P1.2, P1.4, P1.5, P1.7 |
| O-012 | CI warnings: `actions/checkout@v4` runs on deprecated Node.js 20 (move to v5 in both workflows); `ubuntu-latest` becomes Ubuntu 26 from 2026-10-19, so recheck CI after that date | engineer | Closed by C-064 |
| O-013 | Reconsider where the loan time axis lives: `_loanTimeAt` and `_loanDims` sit in `Matrix.sol` because `Actors.sol` could not build in Phase 0. Once it builds, decide whether to move them next to `LoanState` and replace the literal `4` with `LOAN_STATES` | engineer | Closed by C-050 |
| O-014 | `IndicoLedger` must inherit `IIndicoLedger`, so the compiler proves the implementation matches the interface the backend builds against | engineer | Closed by C-056 |
| O-015 | Delete the `uninitialized-state` suppression on `termsHash` (D-18) as part of the gate | engineer | Closed by C-017 |
| O-016 | Delete the `uninitialized-state` suppression on `totalCredit` (D-18) as part of the gate | engineer | Closed by C-024 |
| O-017 | Delete the `uninitialized-state` suppression on `totalShares` (D-18) as part of the gate | engineer | Closed by C-034 |
| O-018 | Delete both suppressions on `totalLent` as part of the gate: the D-18 lint line and the D-40 Slither `uninitialized-state` start/end pair (read by the pool from P1.7) | engineer | Closed by C-042 |
| O-019 | Delete the `uninitialized-state` suppression on `nextLoanId` (D-18) as part of the gate | engineer | Closed by C-042 |
| O-020 | Delete the `uninitialized-state` suppression on `poolCredit` (D-18) as part of the gate | engineer | Closed by C-050 |
| O-021 | Test for the `Fixture._default` clock fix (C-012): after `_default`, `block.timestamp` is back to its value before the call | engineer | Closed by C-050 |
| O-022 | Participant matrix (IT 2.2): the `pause` column, nine participants, moved from P1.1 because building them needs approvals and `signTerms` | engineer | Closed by C-019 |
| O-023 | The Phase-0 skip step in `ci.yml` and `deep.yml` no longer runs now that `src/IndicoLedger.sol` exists; delete it | engineer | Closed by C-056 |
| O-024 | Backend admin screen (AD-04, AD-02): before approving a wallet as user or merchant, warn that its role becomes permanent (D-22); a mistaken approval can only be fixed by the person using a different wallet | backend | Closed by C-080 |
| O-025 | Participant matrix (IT 2.2): 12 of 13 action columns (`signTerms`, `setUserApproved`, `pause`, `registerAsset`, `adminIssueCredit`, `adminDebitCredit`, `spend`, `deposit`, `withdraw`, `requestLoan`, `repay`, `extend`), 108 of 117 cells. Each later portion adds its own column at its gate; all 13 columns, 117 cells, by P1.13 | engineer | Closed by C-050 |
| O-026 | On any Forge upgrade (D-14), re-run the D-30 probe (`docs/lint-probes/missing-events-access-control`, `forge build --deny warnings`); if the mapping rows are no longer flagged, delete every `missing-events-access-control` suppression in the same commit as the upgrade. Same for D-40's `reentrancy-events` probe (`docs/lint-probes/reentrancy-events/`): if `Withdrawn` or `Deposited` no longer fires, delete that line. On a Slither upgrade, the D-40 `incorrect-equality` probe likewise | engineer | next Forge upgrade |
| O-027 | `_mint` computes `room = CREDIT_CAP - credit[account]`, which underflows (panic) if the account already holds more than the cap. Only a merchant can (via `spend`, D-27), and P1.4 mints only to users, so it is unreachable now. P1.5 decides whether `adminIssueCredit` may credit a merchant (O-011); if it can, P1.5 writes the failing test first (mint to a merchant above the cap must revert `CreditCapExceeded(amount, 0)`, never panic) and fixes `_mint` | engineer | Closed by D-33 (C-026) |
| O-028 | Delete the `slither-disable-next-line uninitialized-state` above `lockedCredit` (D-34) as part of the gate; it covers every read site (`adminDebitCredit`, and `spend` in P1.6) | engineer | Closed by C-042 |
| O-029 | `src/lib/Math.sol` carries `slither-disable-next-line unused-return` (C-006 triage). The P1.13 grep now covers Slither, so it fails close-out unless it gets its own decision allowing it to survive, or is removed | engineer, owner | Closed by C-056 |
| O-030 | Slither has logged `ERROR:ContractSolcParsing: Impossible to generate IR for Math.mulDivDown (src/lib/Math.sol#27-34): 'NoneType' object has no attribute 'parameters'` since P1.3, locally and on CI (run 37108382319); P1.1 and P1.2 runs did not. Detectors still run on everything else and the exit code ignores it, so CI stays green, but `mulDivDown` is not being analysed. Find the trigger and fix or triage in writing | engineer | Closed by C-030 |
| O-031 | Backend (AD-04, AD-08, U-13): the admin merchant screen shows each merchant's on-chain terms signature (`termsSigned`, `signedTermsHash`); a user paying a merchant who has not signed gets a readable "merchant not ready" instead of `MerchantTermsNotSigned` (D-36, D-37) | backend | Closed by C-080 |
| O-032 | Merchant guide (merchants use the block explorer): step 0, in bold at the top, says never to send USDC to the ledger address with `transfer`; only `approve` on the USDC contract, then `deposit`. A direct transfer is counted nowhere and cannot be recovered (D-38) | owner | before the first merchant deposits |
| O-033 | `Pool.t.sol` simulates a loan's pool side by writing `poolUsdc`/`totalLent` (`_simulateLend`, `_simulateRepay`, `_simulateDefault`). Rerun those cases on real loans: beyond-liquidity withdraws (P1.8), short-of-cash `withdrawAll` then repay (P1.9, done in C-045), loss split, rounding pump and total wipeout (P1.11); then delete the helpers | engineer | Closed by C-050 |
| O-034 | Pool-state matrix (IT 2.4, 24 cells) moved from P1.7: it needs `requestLoan`, `repay` and a real default | engineer | Closed by C-050 |
| O-035 | Merchant guide and terms: while the pool is paused no merchant can deposit or withdraw, for as long as the pause lasts, and nothing can rescue the funds (D-41, CS §10); with the client's written pause policy (decisions, open non-blocking 2) | owner, client | before the first merchant deposits |
| O-036 | The 11 `Math.t.sol` properties pinned by `forge-config: default.fuzz.runs = 100000` also run 100,000 times under `deep` (run 37169050467), so `LedgerMath` has never had 5,000,000 runs. Fix: a `deep` inline line per test, or move the pin; reopens P0.1 | engineer, owner | Closed by C-040 |
| O-037 | Build D-43 (state-diff assertions instead of the full re-read snapshot) as its own change with the full gate: every G9 mutation from P1.1 to P1.7 still caught plus one new unexpected-slot mutation, gas per run before and after on the three heaviest fuzz tests, new Deep estimate per shard. After P1.7 merges, before P1.8 | engineer | Closed by C-041 |
| O-038 | `repay` is `whenNotPaused` (contract-spec 6), so a pause that lasts past a loan's due date stops the borrower repaying, and at the unpause anyone may liquidate it. The same pause can span a loan's whole extension window, so `extend` is impossible too (C-047). Owner decides before P1.11: accept and say so in the terms and pause policy, exempt `repay` from the pause, or handle it in `liquidate` (D-48) | owner | Closed by C-050 |
| O-039 | Forge starts every test's clock at 1 second, far below any real Base timestamp (about 1.8e9) and below the 7-day grace. It hid the first-pause case (a pause at time 1 sits inside a grace that "ends" at 7 days, so `lastPausedAt` is not set) until the dedicated P1.11 tests ran at a realistic time (C-050). Proposal for P1.13: `FixtureBase.setUp` warps to a realistic timestamp (1,800,000,000) so every test runs on a realistic clock. Expected cost: every test that pauses also writes `lastPausedAt` (one more storage write, so those snapshot lines rise, mostly under 10%); exact-write and value-snapshot tests that pause are re-checked, the `_expectPaused` model already covers them; tests that warp to an absolute time stay correct, those that warp relative to `block.timestamp` shift but keep their meaning. Measured and decided before the change, not done now | engineer, owner | Closed by C-056 |
| O-040 | Account link (D-60): an app account is linked to exactly one wallet and a wallet to one account, permanently for now. **Under a permanent link, a lost wallet (a lost Tangem card, for example) leaves that user's credit and account stuck for good**, so an admin re-link (option B) will probably be needed. It is the client's open question "can a user's bound wallet ever be changed" (PRD U-05), kept open by the owner until the full contract is built and decided **before deployment** (P3.1), because the contract is immutable. The options presented then must cover: moving only a user with no active loan and no locked credit; how the credit moves with the account (one user's own wallets, so not a transfer between users, S-06, but it must be designed and tested); a time delay before the move takes effect; and an event the indexer reads | owner, client | Closed by C-060 |
| O-041 | Backend handover (D-60): the `accountRef` passed to `setUserApproved` must be random, 32 random bytes or a UUIDv4, and never derived from the email or any personal data, since a hash of an email is reversed by hashing known emails. The contract cannot enforce it; the backend owns it. Goes into the P1.13 handover notes | backend | Closed by C-062 |
| O-042 | Direct Payments (AD-10, AD-11): `adminIssueCredit(user, amount, memo)` already issues credit with no asset; `memo` is a 32-byte payment reference, emitted in `CreditMinted`. Limits: users only (approved or revoked, D-32), not while paused, the per-account cap (D-27). The memo is public, so it must be an opaque reference, never personal data. Client confirms this fits before the interface freeze | owner, client | Closed by C-056 |
| O-043 | Backend handover (next to O-041): the `memo` passed to `adminIssueCredit` and `adminDebitCredit` is public on chain, in `CreditMinted` and `CreditBurned`. It must be an opaque reference, a random id or a hash of an internal record id with a secret salt, never a name, email, bank reference or description of the amount. The contract cannot enforce it; the backend owns it | backend | Closed by C-062 |
