# Bachao UX rebuild issue drafts

Physical Android testing reached the app through Expo Go 52. The tester reported missing buttons, mismatched layouts and legacy screens. Specific rendering defects still need screenshots and reproduction steps. TypeScript and mocked tests do not cover those observations.

## Parent issue — Rebuild and approve every Bachao user flow on-device

Close this issue when all child acceptance criteria are met, the complete reachable-screen inventory has been reviewed by the product owner, and results are recorded for Android and web where applicable. Link #93 for the consolidated pass and #91 for outstanding code delivery and resend. Mark intentionally unsupported platform behavior in the screen inventory.

For each screen, capture the current state, agree on the desired action and transitions with the product owner, implement the approved flow, then review the result on the phone before calling the screen complete. Record the entry point, Back behavior, loading/empty/error states, and the target platform. Keep improvements in flow order. Start with the Android rendering baseline, then the reporter experience, then responder and account flows. Dashboard fixtures can proceed alongside the reporter flow.

## 1. Align Expo SDK 52 dependencies and reproduce Android rendering defects

**Evidence** — Expo Go launches with the filesystem fix. Metro still flags storage, Expo native packages, React Native, SVG and Jest mismatches. The tester reported missing buttons on Android. Compare `app/_layout.tsx`, `app/config/theme.ts` and `components/ui/Button.tsx` with the device output before attributing the cause.

**Done when** — Align the SDK 52 dependency set deliberately, record which warnings remain, and verify cold start, fonts, button text, icons, blur, safe areas and touch targets on Android at normal and enlarged font scales. Capture one failing screen before and after the fix.

## 2. Inventory reachable screens and retire or connect legacy routes

**Evidence** — There are online and offline `sub-emergency` screens, and legacy screens still reach their own headers and navigation. Home retains legacy search and sheet branches alongside the new report controls.

**Done when** — Record every reachable route, entry point, back destination and owner decision. Rewire or retire redundant routes only after checking callers. Keep deep links that still serve a supported flow.

## 3. Keep reporting, searching, and tracking on one Home map

**Evidence** — Home pushes `sos-preview`, which replaces its view with `ReporterTracking` after send. `ActiveReporterSos` pushes `active-report` to resume, and the tracker mounts another map.

**Done when** — One Home map stays mounted through type selection, optional details, review, undo, searching, accepted, en route, arrived and closure. Use a sheet for the changing controls. Returning from another tab shows the same server-confirmed report without creating another one. Preserve the existing duplicate-send guard, hold and undo behavior, and the SMS fallback.

## 4. Define truthful dispatch and search states

**Evidence** — The tracker derives progress from SOS status and guardian data. No guardian assignment can cover several situations, including waiting for an answer or a disconnected client.

**Done when** — Show confirmed submission, waiting for a guardian, accepted, en route, arrived, closed, and stale or reconnecting states using server evidence. Keep call and safety actions reachable. Give a clear recovery path when no guardian responds.

## 5. Add map pan, marker selection and follow controls

**Evidence** — `IncidentMap` sends view, pin and route updates into its WebView. `mapHtml.ts` can fit bounds as points change. The component interface does not expose marker-selection or viewport-change callbacks.

**Done when** — A reporter can pan, zoom, select markers, recenter and resume following the guardian. Manual exploration survives position updates. A changing route fits on request or on the relevant state transition. Verify gesture priority with the bottom sheet expanded and collapsed.

## 6. Make live routes and ETA fast and resilient

**Evidence** — `backend/services/routing.py` uses the public OSRM demo endpoint with a four-second timeout and a short, process-local cache. Reporter polling currently consumes route information through status responses.

**Done when** — Render position and status promptly even when the route provider is slow. Keep a recent valid route where appropriate, distinguish road ETA from a fallback estimate, prevent repeated equivalent requests, and measure route latency with repeatable test trips. Review whether the current provider fits production requirements.

## 7. Add a staff-only incident replay and diagnostics panel

**Evidence** — The dashboard has incident detail, incoming reports, assignment actions and account approval routes. Those are useful building blocks for a controlled reporter and guardian test loop.

**Done when** — In a test environment, use synthetic test incidents and guardians to replay unassigned, accepted, moving, arrived and closed states. Show assignment and routing timestamps, last location update, route source, and failure details. Provide clean retry and cleanup actions. Enforce staff authorization and keep simulations away from live notifications.

## 8. Unify Services, offline entry and SMS recovery

**Evidence** — Services and the offline picker lead into Review, but use legacy presentation. SMS handoff and receipt recovery now exist, with separate status on Home.

**Done when** — Use the same approved type selection and review language across entry points. Keep direct-call actions accessible. Make it clear that the user sends in Messages and that gateway confirmation is a later step. Verify reconnect, account switching and Back on the phone.

## 9. Review sign-in, registration and document capture together

**Evidence** — Current onboarding runs Phone → Code → Documents → Role → Form. The draft survives Back within the session, and actual code delivery and resend are still open in #91.

**Done when** — Approve the order and purpose of each screen, clarify required and optional fields, recover from interruption, and verify keyboard, image selection and Back behavior. Keep #91 linked for code delivery and resend.

## 10. Rebuild application completion and status screens

**Evidence** — Guardian, Volunteer and Organization can start from Profile or registration. Several registration completion screens still use legacy layouts. Profile uses different destinations depending on the role and approval state.

**Done when** — Review each role's submission, pending, next-step and approved states. Make the next action clear and return to the same application status from Profile. Verify failed lookups and retries without steering existing applicants into duplicate forms.

## 11. Review guardian response from alert through closure

**Evidence** — `guardian-incidents` supports active responses, and the safe-closure event reaches the assigned guardian. The two-account device flow still needs an end-to-end review.

**Done when** — Verify alert arrival, accept or decline, en-route and arrival actions, and what happens when the reporter marks safe while the guardian is viewing the incident. Make remaining actions and navigation clear in every state.

## 12. Review organization and Profile workflows with real test roles

**Evidence** — Organization alerts, application status and membership are separate routes. Profile loads protected photos and documents independently.

**Done when** — Verify which organization actions appear for each permission level. Review organization membership, Profile documents, photo visibility, account switching and sign-out with appropriate test accounts. Check accessibility, empty and error states, and Back across all screens.

## 13. Complete dependency audit and file confirmed findings

**Evidence** — The workspace JavaScript audit reached Node's default heap limit and produced no advisory report. The install log contains deprecation and peer-dependency warnings.

**Done when** — Audit the frontend lockfile and Python backend dependencies. For each confirmed actionable finding, record the affected version, severity, whether it reaches production, and the remediation in a separate tracked issue. Keep the UX rebuild moving while the audit runs.
