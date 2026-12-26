# Non-destructive autofill — version 1.0.1

Each click fills the currently rendered application step. The extension does not advance, go back, submit, reset, refresh, or reopen an application. Existing answers take priority over the candidate profile. A second click after the candidate moves forward starts a new transaction on that step.

## Root-cause analysis

The original source contained several independently reproducible defects:

| Original behavior | Consequence | Change |
| --- | --- | --- |
| Fast fill's first pass sent every matching field to an unconditional writer | Typed text, selected radios and selected dropdowns were overwritten | Every write rechecks the live value; overwrite requires the explicit `overwriteExisting` API option |
| Visibility checked only the control itself; every native select with options bypassed visibility checks | Hidden earlier/later steps could receive change events and cause the portal to rebuild its state | Check composed ancestors, hidden/inert/ARIA state, disabled/read-only state and the active application modal |
| Later passes treated `selectedIndex <= 0` as empty | A valid first option was overwritten | Check the selected option's actual value and placeholder text |
| Dropdown fallback searched all options in the document and clicked the first match | An unrelated control could change; a button without `type="button"` could submit a form | Require a linked/local listbox; suppress native submission on recognized dropdown buttons |
| Fixed delayed passes had no page identity or cancellation | A click on Page 3 could continue writing after the candidate reached Page 4 | Capture URL, active step, modal and semantic DOM anchors; check them after asynchronous work and before writes |
| Separate adapter restoration code directly assigned values | Restore bypassed fill protections | All adapters now delegate to the same guarded restoration engine |
| Duplicate IDs and shadow-root boundaries were not represented in selectors | A mapping could target the wrong field | Use explicit shadow-root selector paths, unique structural selectors and fail closed on ambiguous resolution |
| Guessed profile defaults and broad custom-question overlap produced fabricated answers | Unknown questions received values absent from the candidate profile | Remove fabricated compliance/demographic defaults and catch-all essay answers; normalize exact saved questions; start new preference fields empty |
| The popup suggested refreshing when its receiver was unavailable | Following that instruction could discard an unsaved wizard | Inject the bundled script into the existing tab using `scripting`; retry only a missing-receiver failure |
| Full-URL Google Forms allowlisting was undone by a second hostname-only blocklist check | Google Forms could have an adapter but no active content script | Evaluate exclusions using the complete URL |

There was no unconditional `location.reload()` in the original fast-fill click handler. There was explicit reload/redirect code behind the session-expiry “Log In Again” button; it has also been removed. The source defects above explain plausible reset paths and are covered by regression fixtures. An authenticated Workday application was not supplied, so its particular reset event was not directly observed.

## Architecture

```text
Popup / shortcut / context menu
  -> sendToApplicationTab (in-place recovery if receiver is absent)
  -> idempotent content-script instance
  -> PageAutofillSession (one transaction per click)
  -> current-step snapshot + extension-storage profile snapshot
  -> visible field discovery -> profile matching/cache
  -> serialized, guarded field writer
  -> bounded mutation-driven rescans of this same step
  -> summary; candidate chooses when to navigate
```

Relevant implementation:

- `src/content/index.ts`: message lifecycle, activation, preview/restore guards, autosave and user feedback.
- `src/services/extensionMessaging.ts`: recover missing receivers without tab navigation. Disconnected in-flight operations are not automatically replayed.
- `src/services/autofill/pageSession.ts`: step identification, cancellation, mutation observation and per-transaction semantic mapping cache.
- `src/services/autofill/domSafety.ts`: composed-tree visibility, existing-value checks, group scoping and strict selector resolution.
- `src/services/autofill/fieldDetector.ts`: labels, multiple `aria-labelledby` references, placeholders, legends, portal containers, autocomplete metadata and open shadow roots.
- `src/services/autofill/fieldMatcher.ts`: aliases such as given/legal/candidate first name, explicit profile values and saved-question answers.
- `src/services/autofill/fieldFiller.ts`: serialized writes, native setters, framework events, linked dropdowns, native/ARIA choices, validation probes and explicit file payloads.
- `src/services/autofill/restoreCurrentPage.ts`: current-page-only restoration, using the same writer.

## Safety and state rules

The writer checks current DOM state, rather than trusting a value captured when a preview opened. It skips populated fields, checked groups, chosen dropdowns, disabled/read-only fields, hidden steps and fields the candidate has edited. A previously written element is not written repeatedly, even if it is subsequently cleared. Radio grouping includes the owning form and shadow root. Ambiguous/stale selectors never fall back to another field by name.

The extension sets native input/textarea/select values and dispatches composed `input`, `change`, `blur` and `focusout` events. It lets checkable controls' click handlers own their state instead of fabricating `aria-checked`. Dates, numbers, patterns and length constraints are checked before modifying live controls. File fields are discovered but are left for manual attachment unless an actual `File` is explicitly supplied through `FillOptions.files`; a saved filename cannot upload a resume.

Country/state dropdowns are conservatively skipped if changing them could erase already populated dependent address fields. A site can still have undocumented side effects in arbitrary event handlers; there is no browser-independent way to promise that every third-party component will honor synthetic edits. Unrecognized controls are left for manual completion.

Candidate profiles remain in extension storage. The autofill reader no longer copies the complete profile into the career site's IndexedDB. Existing draft persistence remains available, with answers tagged by URL/step and selector so repeated selectors on different identified steps do not replace one another. Job/application query parameters are retained in draft identity; tracking, session tokens and navigation parameters are excluded from that identity. Legacy draft restoration requires a matching current field and preserves existing values.

Transient state uses weak element references and bounded transaction-local caches, not the site's localStorage/sessionStorage. No AI/network service receives field contents during this fill path. Errors from the writer omit candidate values and page-generated exception text. Existing security-field and consent exclusions remain in effect.

## Dynamic forms and performance

Concurrent fast-fill clicks share the same transaction. Fast fill, preview and restore writes are serialized per root. Mutation observation is active for a bounded 1.8-second discovery window after profile loading, with 100 ms coalescing and a bounded wait for linked dropdown options. Observers include discovered open shadow roots and are disconnected when the transaction ends. A navigation, changed step marker, changed modal, or unmounted/relabelled page invalidates the transaction.

Fields rendered below the viewport on the current step are included; invisible controls on inactive steps are excluded. If an infinite-scroll or AJAX section appears after the transaction ends, scroll/load it and click again. The extension does not scroll through future pages or keep filling indefinitely in the background.

## Compatibility boundary

| Form family | Implementation route |
| --- | --- |
| Workday, Greenhouse, Lever | Shared engine plus existing ATS label/container metadata |
| SAP SuccessFactors, Oracle Taleo, iCIMS, SmartRecruiters, Jobvite | Shared native/accessible-component engine on enabled career pages |
| LinkedIn Easy Apply, Indeed Apply, Naukri | Shared engine, visible application modal scoping and known job-page activation |
| Google Forms, Microsoft Forms, Jio Careers | Dedicated detection/portal adapters with the shared safe writer and restoration path |
| Typeform, company career pages, custom React/Angular/Vue apps | Shared engine on enabled pages with recognizable native or accessible controls |
| Open Shadow DOM, dynamic AJAX, searchable dropdowns | Composed-tree discovery, scoped selectors, current-step observation and linked-option selection |

This is a reusable compatibility framework, not certification against every live deployment of these portals. Closed shadow roots, browser-protected pages, unrelated/restricted cross-origin frames, canvas-only widgets and controls without discoverable semantics remain outside automatic filling. A styled select must expose an accessible visible control; hidden backing selects are intentionally not mutated. CAPTCHA, account authentication and legal consent remain manual.

## Validation and installation

Validation for this change: TypeScript checking passed; 233 tests passed across 26 test files; the production build and Chromium UTF-8 validation passed; the final built content script passed all seven real-Chromium smoke scenarios. Firefox packaging is provided, but Firefox runtime behavior and authenticated live portals were not exercised.

Run from the repository root:

```powershell
npm.cmd run typecheck
npm.cmd test -- --reporter=dot
npm.cmd run build
npm.cmd run test:browser
```

The browser test runs `dist/contentScript.js` in a real local Chromium page with a test double for extension APIs. It exercises activation, Page 3/Page 4 filling, preservation, delayed dropdowns, shadow inputs, repeat clicks, no form submission/reset, and idempotent reinjection. It uses a separate temporary browser profile and no candidate account. `AUTOFILLBOT_BROWSER` can point to a Chromium executable. It is not an installed-extension or authenticated portal test.

The unit/integration regressions additionally cover React controlled state, same-URL step replacement, delayed profile loading, stale previews, existing selection groups, duplicate IDs, scoped restoration, missing receiver recovery, unknown answers and storage boundaries. Older assertions that expected fabricated demographic answers or direct ARIA-state mutation were updated to reflect the required behavior.

Load/reload the unpacked extension from `dist` in the browser's extension manager, or use the versioned release archive. Version 1.0.1 adds the `scripting` permission for in-place recovery on already open tabs. Keep the application tab on its current step and invoke autofill there; the workflow does not require refreshing that tab. Review the result before clicking the site's Next button.
