# Front UI Maintenance Result

- Source: `Front/design/mockup/home.html` in the isolated `ui-front-worker` worktree.
- Worker route: Codex native fallback, `gpt-6-luna`, authorized after FreeLLMAPI returned HTTP 000 and the direct OpenCode debug run stopped with exit 143 before source edits.
- Scope: Existing Front corrections only. No Back files, generated files, images, installs, commits, or pushes were changed.
- Source is frozen for lead integration and independent browser acceptance.

## Completed Front fixes

- Completed the existing 2007 history sentence and enabled safe text wrapping for long history entries.
- Reserved space for the Curriculum output caption and kept its caption in the scrollable section footprint.
- Hid the home institution logo dock and removed its 56px home scroll/footer reservation while retaining Alumni institution logos and IDs.
- Added the three 2026 HASFCA and HIFFY award results to both static Alumni awards and the 2026 History data.
- Removed Case Study category filters, top badges, and list snippets; retained title/body/author filtering, including the remote `bodyMatch` contract.
- Added the department helper, optional four-digit student-year selector (1950 through the current Korean year), consistent profile preview display, and a secondary career-add button.
- Added vertical separation between the Alumni 550 count and facts.
- Removed the donut center total/reset behavior and added upright category and percentage labels with leader lines, using the existing static placement data, accessible chart label, legend, and slice colors.

## Checks

- `git diff --check` — passed with no diagnostics.
- Focused Node syntax parse of inline scripts in `Front/design/mockup/home.html` — passed; one inline script parsed by `vm.Script` under the native Node 24.22.3 runtime.
- No build, sync, or browser run was performed by this worker; the lead has the prepared browser QA and owns independent acceptance.

## Handoff

No known source blocker. Responsive donut geometry, Curriculum caption reachability, and profile form rendering remain subject to the lead's prepared desktop/mobile browser checks before final acceptance.
