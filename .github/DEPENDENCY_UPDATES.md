# Dependency updates

Dependabot proposals, CI checks, and existing tested patch/minor auto-merges remain
automatic. Other repository automation is unchanged. Automatic merging requires:

- A Dependabot-authored patch or minor update with a successful `build` check for
  the exact commit being merged.
- Only existing dependency manifests, lockfiles, or GitHub Actions version refs
  changed. Application code, database data, migrations, scripts, and configuration
  changes require review instead.
- No downgraded or removed dependencies, major upgrades, pre-1.0 minor upgrades,
  changed dependency ranges, or changed manifest scripts. Unrecognized versions
  and pinned action hashes require review instead of guessing compatibility.

Passing these checks reduces risk; it cannot guarantee runtime compatibility.
Blocked updates remain open for manual review. Security alerts remain available.
Use `npm ci` with a valid npm lockfile for routine installs. Do not rewrite manifests
or lockfiles, bypass safety checks, or downgrade dependencies to make installs pass.
Repositories that do not already auto-merge updates retain that behavior.

## Indirect npm security updates

Dependabot can update a parent package when an indirect dependency needs a fix.
Compatible patch and minor security fixes are grouped separately from routine
updates. Review major changes, incompatible version ranges and overrides manually.

If an alert remains open, run **Actions → Propose npm security fixes → Run workflow**
on `main`. The workflow has read-only repository access. It tries npm's compatible
fixes with install scripts disabled. If a parent still pins an affected child, it
recomputes the affected registry entries within the existing manifest constraints.
The proposal must reduce advisories without adding new ones and pass a clean
install. The summary lists how many advisories remain.

Download the patch artifact and apply it in a clean branch based on the run's
commit with `git apply --check npm-security.patch` followed by
`git apply npm-security.patch`. Review the dependency tree and any new or
removed packages. Run the project tests and require Code Quality on the pull
request before merging. No patch is published for a clean audit or failed checks.

## Refresh an older Dependabot pull request

A change to the base branch does not refresh an earlier failed run. Review the
current diff first. If a fix is still needed, comment `@dependabot rebase` on
the pull request. A new commit reruns the checks against the current base.
If the branch is already current, check the failure log before taking further
action. Never bypass a failed build or dependency review.

When main advances after an update was tested, automatic merging is deferred with a notice instead of failing a successful build. The exact-base and exact-head protections remain in place. Refresh the PR against current main and require fresh Code Quality results before merging. Compatible npm patch/minor updates are grouped to reduce competing merge attempts.

## Security repair fallback

Npm repositories also audit every tracked npm lockfile in Code Quality, including
nested projects. This check is read-only and reports every npm advisory even when
GitHub has no corresponding open Dependabot alert.

After a default-branch Code Quality or Dependabot run completes, the security repair
workflow audits trusted `main`. It can advance existing exact override pins within
their current major version (and current minor for pre-1.0 packages), then resolve
compatible lockfile updates. It preserves dependency ranges, application versions,
scripts, local sources and compatibility-specific override selectors. It restores
the original manifest and lockfile if the candidate adds advisories, downgrades a
package, changes a major version, fails resolution or fails a clean install.

A safe reduction creates a bot-authored review PR and explicitly dispatches Code
Quality for that branch. This dispatch is required because the Actions token's push
does not start ordinary push/PR workflows. After successful Code Quality, trusted
main code rechecks the exact PR head, current base, manifest policy and advisory
reduction before requesting a normal protected merge. Existing reviews and required
checks still apply. No workflow automatically approves a review or bypasses protection.

The repository's **Allow GitHub Actions to create and approve pull requests** setting
must permit PR creation; organization policy may restrict it. Missing permission is
an actionable workflow failure, with the proposed patch retained as an artifact.
Automatic repairs never require a personal computer, a new credential or an added
schedule. Major upgrades, incompatible fixes, failed tests and unresolved findings
remain visible for review; a successful partial patch is not an all-clear report.
