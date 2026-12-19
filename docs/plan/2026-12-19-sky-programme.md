# Routable — The Sky Is the Limit

Research, product transformation, engineering and excellence programme. The founder's brief of 19 December 2026, kept verbatim as the team's working specification. It builds on [`Routable_Super_Plan.md`](Routable_Super_Plan.md). Requirement IDs used in `PROGRESS.md` (R1–R14, P0–P3, V, D) refer to the parts below.

We have reached a new stage in Routable's development.

The application has a significantly stronger technical foundation than before. However, technical correctness is not the destination.

The destination is an exceptional consumer product: an application people genuinely want to use, emotionally connect with, voluntarily return to, and recommend to their friends.

Read the original `Routable_Super_Plan.md`, the latest gap analysis, existing design documentation, repository instructions, implementation progress, and the current codebase.

Do not assume that previous reports accurately reflect the most recent implementation. Independently establish the actual current state.

Our objective is no longer to simply improve Routable.

Our objective is to build something extraordinary.

## PART I — Establish a permanent multi-agent development team

Before continuing implementation, establish a specialised development team using Claude Code's actual custom subagent functionality.

Create persistent project-level agents inside `.claude/agents/`.

Use Claude Opus 5.5 for all five specialist agents. Configure their individual reasoning effort as specified below.

The main Claude Code session will serve as the lead orchestrator.

Do not simply simulate these roles within one conversation.

### Agent 1: Routable Researcher

Model: Opus 5.5. Effort: max.

Responsibilities:

- Conduct substantive research into comparable products and adjacent industries.
- Use Mobbin to inspect complete user journeys rather than isolated screenshots.
- Investigate behavioural science, engagement, retention, product psychology and real-world decision-making.
- Identify transferable product principles.
- Examine competing approaches and their limitations.
- Develop original hypotheses.
- Challenge existing assumptions.
- Distinguish empirical evidence, product observations and speculative recommendations.

Do not restrict research to direct competitors.

Investigate exceptional experiences across navigation, travel, hospitality, luxury consumer products, personal journaling, photography, fitness, social discovery and recommendation systems.

Every substantial research finding should explain:

- What was observed.
- Why it may work.
- How it could apply to Routable.
- What could go wrong.
- How we can validate it.

### Agent 2: Routable Product Designer

Model: Opus 5.5. Effort: max.

Responsibilities:

- Translate research into original product experiences.
- Use Design Arc to formulate and compare materially different design directions.
- Use Mobbin to understand established interaction patterns.
- Use SVG Lab where original interface concepts, icons, diagrams or illustrations would add meaningful value.
- Improve information architecture, typography, visual hierarchy, interaction quality and emotional coherence.
- Preserve and elevate Routable's existing design identity.
- Specify complete user journeys, including failure states.

For major design decisions, explore at least three genuinely distinct directions before selecting the strongest one.

Do not confuse decoration with design.

Investigate whether the underlying interaction, decisions and information architecture can be improved before changing its appearance.

Our ambition is to create an application that feels premium, confident, thoughtful and unmistakably original.

### Agent 3: Routable Engineer

Model: Opus 5.5. Effort: xhigh.

Responsibilities:

- Implement validated research and design directions.
- Understand the existing codebase before modifying it.
- Use Graphify where appropriate.
- Preserve architectural integrity.
- Eliminate root causes rather than symptoms.
- Maintain performance, accessibility, data reliability and security.
- Minimise unnecessary Google API consumption.
- Add regression tests for important defects.
- Maintain implementation documentation.

Do not unnecessarily replace existing functionality.

Where the current implementation is strong, preserve it and improve it selectively.

Review all dependencies and migration implications before implementing major architectural changes.

### Agent 4: Routable Critical Reviewer

Model: Opus 5.5. Effort: max.

Responsibilities:

- Independently challenge the researcher's conclusions, designer's decisions and engineer's implementation.
- Review the actual application and code rather than merely accepting implementation summaries.
- Use Impeccable and other available review capabilities.
- Identify functional, strategic, aesthetic and interaction weaknesses.
- Compare implementation against the Super Plan.
- Identify assumptions that have not been validated.
- Investigate regressions and inconsistencies.

Operate in a read-only capacity during the initial review.

Where possible, assess the implementation in a fresh context without first receiving the implementing agent's justification.

This agent must be intellectually independent.

Its responsibility is not to confirm that the other agents did good work. Its responsibility is to identify where the work could be better.

Do not assign perfect scores without evidence.

### Agent 5: Routable Quality Engineer

Model: Opus 5.5. Effort: xhigh.

Responsibilities:

- Conduct independent testing.
- Use Playwright for complete journey validation.
- Run unit and end-to-end tests.
- Verify responsiveness and accessibility.
- Investigate race conditions, edge cases and data loss.
- Measure performance and API consumption.
- Check behaviour under slow network conditions.
- Distinguish mocked, live, physical-device and human verification.
- Evaluate release readiness.

A passing test suite is necessary but does not establish that the user experience is exceptional.

Test meaningful interaction outcomes, not merely whether components render.

### Lead Orchestrator

The main Claude Code session must coordinate these five agents.

Its responsibilities include:

- Assigning research and implementation tasks.
- Managing dependencies.
- Selecting appropriate agents for each task.
- Synthesising competing findings.
- Resolving disagreements using evidence.
- Maintaining consistent product direction.
- Coordinating review and refinement cycles.
- Monitoring implementation progress.
- Reporting decisions requiring my involvement.

Allow independent research, audits and non-conflicting tasks to run concurrently.

Do not allow multiple agents to modify overlapping files simultaneously. Use isolated worktrees where parallel implementation is appropriate.

Verify each agent's actual model configuration, installed skills and available MCP connections. If a tool is unavailable, report the limitation rather than fabricating its use.

Create a reusable project skill called `/routable-dev-cycle` that coordinates this development workflow.

Add concise orchestration instructions to the existing `CLAUDE.md`, preserving previous project instructions.

Do not modify production systems during the agent setup.

## PART II — The development cycle

Every major product feature should progress through the following work:

1. Current-state audit.
2. External research.
3. Alternative design directions.
4. Selection and specification.
5. Implementation.
6. Independent critical review.
7. Quality assurance.
8. Refinement.
9. Final verification.
10. Documentation and readiness assessment.

The researcher should inform the designer.
The designer should inform the engineer.
The independent reviewer should challenge the result.
The quality engineer should verify the actual behaviour.
Findings should return to the engineer and designer for refinement.
Repeat where further improvement is materially valuable.

Do not unnecessarily run this entire process for trivial code or copy changes. Apply the most appropriate level of scrutiny according to the significance and risk of the task.

## PART III — Remaining development requirements

### R1. Production integrity and durable user data

Resolve the outstanding production-integrity concerns identified in the latest gap analysis.

Proceed toward:

- RPC permissions hardening.
- Verified migration-history reconciliation.
- Leaked-password protection.
- Controlled test-account creation.
- Deployment-version verification.
- Catalogue write-permission hardening.

Obtain my approval before applying production changes requiring authorisation.

I do not accept the remaining cross-device synchronisation race condition as a permanent shortcut.

Research and implement a genuinely concurrency-safe persistence model.

Compare optimistic concurrency control, transactional server-side merging and independent event-based persistence.

Test simultaneous writes, stale devices, conflicting changes, deletion tombstones, offline recovery, guest migration and account synchronisation.

Test the same account across two devices and separate accounts for user isolation.

A lost memory is not merely missing data. It undermines the emotional relationship this application is intended to create.

### R2. Develop a sustainable Google API and photography strategy

The latest report estimates discovery expenditure at approximately $0.29, compared with a potential optimised cost of approximately $0.02.

Investigate how to achieve this reduction without sacrificing Routable's premium appearance.

Research and design a hybrid visual system using:

- Original or appropriately licensed photography.
- Distinctive cartographic route previews.
- Editorial route illustrations.
- Selective on-demand photography.
- User-generated photographs.
- Progressive asset loading based on demonstrated intent.

The discovery list should not require twelve Place Details and twelve Photo requests simply to display its initial content.

Use the researcher and product designer to develop several original visual approaches before implementation.

Preserve applicable provider restrictions and attribution requirements. Do not assume that Google-provided photographs or other content can be stored indefinitely.

Establish a complete API expenditure report covering discovery, planning, walk start, completion, repeat visits, sharing and social interactions.

Reconcile mock request counts with actual billing information where available.

Investigate production bundle size, cold and warm loads, code splitting, map initialisation and actual map-paint performance.

Do not confuse improved perceived performance with improved actual performance.

### R3. Reconsider the recommendation system

Conduct a dedicated investigation into Routable's recommendation architecture.

The current weights are:

- Transition: 35%.
- Distance: 30%.
- Popularity: 20%.
- Fit: 15%.

Challenge both these coefficients and the underlying definitions.

A place appearing in numerous curated routes is not necessarily popular with users. Distinguish catalogue representation from demonstrated preference.

Investigate:

- Relevance to one or two fixed anchors.
- Geographic continuity.
- Walking and dwell time.
- Opening hours upon arrival.
- Diversity between destinations.
- Walking-company context.
- User preferences.
- Budget and time constraints.
- Indoor and outdoor activities.
- Accessibility information where verified.
- Data reliability.
- Compatibility with the broader experience.

Distinguish necessary constraints from soft preferences.

Develop and test a more intelligent recommendation strategy. Neither the existing weights nor the Super Plan's proposed weights should be treated as optimal without evidence.

Every recommendation should have a meaningful explanation.

The objective is not simply to suggest another place. The objective is to suggest the place that makes the entire experience better.

### R4. Opening hours and temporal intelligence

Fully implement the opening-hours experience.

Distinguish:

- Open now.
- Open at the expected arrival time.
- Closed at the planned visiting time.
- Unknown opening hours.
- Continuously accessible destinations where verified.

Develop an intuitive open-at-arrival filter with result counts and clear behaviour when no suitable routes remain.

Account for future dates, travel time, dwell time, overnight opening hours and incomplete information.

Investigate appropriate alternatives when an individual stop is unsuitable.

Never present unreliable availability as certainty.

### R5. Walking With as contextual discovery

Transform Walking With into a meaningful planning and recommendation mechanism.

Research how different social contexts influence suitable activities and destinations.

Investigate:

- Solo exploration.
- Friends.
- Partners.
- Families.
- Unspecified preferences.

Combine these with available time, starting neighbourhood and optional interests.

Avoid turning an effortless discovery experience into a burdensome questionnaire.

Develop meaningful recommendations that users can understand and override.

### R6. Off-route navigation and real-world reliability

Investigate and implement appropriate off-route handling.

When a user misses a turn:

- Detect deviations only when location accuracy is sufficient.
- Communicate the situation calmly.
- Offer appropriate recovery.
- Preserve walk progress.
- Avoid unnecessary paid routing requests.
- Maintain manual navigation alternatives.

Research established walking-navigation patterns.

Evaluate heading-up navigation, map framing, directional stability, instruction readability, glanceability and physical-device performance.

Assume users will regularly put their phones away.

Do not promise iPhone background haptics or notifications without verifying the underlying platform capabilities.

### R7. Partial walks and emotional continuity

Currently, prematurely ending a walk can result in no saved experience.

This contradicts Routable's emotional proposition.

Implement truthful distinctions between:

- Completed walks.
- Partially completed walks.
- Manually recorded experiences.
- Interrupted and resumable walks.

Preserve visited destinations, photographs and available memories.

Do not fabricate statistics.

Develop an appropriate emotional conclusion for partial walks without presenting them as personal failures.

An incomplete itinerary is not an incomplete experience.

Research how premium journaling, travel and activity applications preserve interrupted or unfinished activities.

### R8. Transform the feed

The feed may be functionally implemented, but its strategic value remains insufficiently demonstrated.

Conduct comprehensive Mobbin research into products such as Beli, Strava, Letterboxd, Polarsteps and Partiful.

Investigate:

- Why people open social feeds.
- Why they share real-world experiences.
- How friends influence destination decisions.
- What makes content personally relevant.
- How shared content becomes a future activity.
- How sparse feeds remain useful.
- How content can remain interesting without infinite scrolling.
- How privacy and social consent influence trust.

Develop materially different feed concepts using Design Arc.

The feed must connect:

Friend's experience → inspiration → saving or adapting a walk → starting a walk → creating a new experience.

Reconsider the Friends, Explore and Saved organisation.

Improve the relationship between the feed and the map's Public, Friends and All scopes.

Distinguish shareable route templates from private actual walking records.

Do not create false social proof or expose private information.

The fundamental question is:

How do we make somebody else's experience inspire the user's next real-world experience?

### R9. Your Boston and the return experience

Revisit the earlier engagement and retention research.

Develop personal value that accumulates naturally through real experiences.

Investigate:

- Personal walking histories.
- Neighbourhood memories.
- Favourite places.
- Photographs taken between destinations.
- Personal collections.
- Saved places that become future walks.
- Meaningful representations of previously explored areas.
- Future walk opportunities connected to past experiences.

Research Polarsteps, Apple Photos, Day One, Letterboxd, AllTrails and relevant alternatives.

Challenge the current Profile hierarchy. Investigate whether Your Boston should become its primary emotional centrepiece rather than competing with appearance and account settings.

Refine the completion experience and its connection to future discovery.

Develop a useful Next Up experience and investigate intentional future planning, such as Save for Saturday.

Retain the principles of user autonomy, voluntary engagement and privacy.

Do not introduce artificial daily pressure, mandatory streaks or intrusive reminders.

Memory resurfacing and advanced social memories may remain deferred until there is sufficient genuine user history.

Routable should become more valuable because the user has lived more experiences, not because they have accumulated arbitrary virtual rewards.

### R10. Colour cameos and noticing the city

Revisit the original concept of photographing meaningful details between destinations.

Investigate how optional noticing can increase the richness of an experience without introducing unnecessary cognitive load or interrupting navigation.

Research spontaneous, context-aware and user-controlled interactions.

Develop several original approaches and compare them.

Do not interrupt difficult navigation, unsafe situations or meaningful conversations.

Ensure skipping the experience has no negative consequence.

Connect successful captures to the personal archive and walking memory.

Evaluate the idea through real-world user feedback rather than assuming that increased camera interaction establishes greater enjoyment.

### R11. Analytics and behavioural measurement

Implement a reliable, privacy-conscious analytics foundation before external user testing.

Establish a consistent event taxonomy covering:

- Eligible first visits.
- Route browsing.
- Route selection.
- Route creation.
- Actual starts.
- Full and partial completions.
- Interruptions and resumptions.
- Saved places and walks.
- Memory creation and retrieval.
- Shared-link visits.
- Feed-originated journeys.
- Return visits.
- Distinct second walks.
- Voluntary repeat completions.

Exclude development and automated-test traffic.

Use stable identifiers, deduplicated events and minimal necessary data collection.

Measure:

- Activation.
- First-walk completion.
- Decision usefulness.
- Recommendation acceptance.
- Voluntary second-walk starts.
- Voluntary second-walk completions.
- Thirty-day retention among eligible first completers.
- Memory retrieval.
- Social-discovery conversion into real-world experiences.
- User satisfaction and annoyance.
- API expenditure per meaningful journey.

Define clear observation windows and meaningful denominators.

Do not count insufficient follow-up as churn.

Implement the original six Super Plan hypotheses as a research and validation framework.

Specify what evidence would support each hypothesis and what evidence would disconfirm it.

Do not manipulate measurement definitions to produce desirable results.

### R12. Catalogue integrity and sparse-area exploration

Resolve unrestricted shared-catalogue write permissions.

Investigate a model under which:

- Guests can browse and construct private walks.
- Registered users can submit validated new-place suggestions.
- Authorised processes maintain the curated shared catalogue.

Do not sacrifice the ability to explore areas with sparse catalogue coverage.

Research intelligent, bounded discovery alternatives for areas where Routable has insufficient curated data.

Clearly distinguish verified curated recommendations from generated or manually assembled routes.

Preserve privacy, data integrity and predictable API expenditure.

### R13. Comprehensive design transformation

The previous gap analysis confirms that Mobbin and Design Arc research has primarily addressed the walking screen.

This is insufficient.

Conduct substantive research and design work across every major journey:

- Home.
- Map and list discovery.
- Contextual filters.
- Place selection.
- Multi-stop planning.
- Walking navigation.
- Colour cameos.
- Full and partial completion.
- Your Boston.
- Friends feed.
- Saved places.
- Future walking experiences.
- Sharing and guest entry.
- Profile and settings.

For each major experience, ask:

- Is it merely functional?
- Is it genuinely intuitive?
- Is there a materially better interaction?
- Does it communicate quality and confidence?
- Does it contribute to the broader emotional experience?
- Does it reinforce Routable's original identity?

Use complete Mobbin journeys, Design Arc direction comparisons and SVG Lab visual concepts where useful.

Challenge the existing information architecture.

Elevate visual hierarchy, typography, spacing, iconography, interaction precision, motion and colour consistency.

Preserve the Harbor colour identity and systematically refine dark mode.

Make Routable visually rewarding without relying on artificial decoration or distracting animation.

Do not mistake the absence of Impeccable findings for evidence of extraordinary design.

### R14. Remaining usability and review defects

Reconsider all previously unresolved or deferred concerns, including:

- Floating navigation obscuring search.
- Redundant Feed navigation.
- Profile information hierarchy.
- Google Maps dark-mode styling.
- Toast positioning.
- Safe-area handling.
- Completion-colour consistency.
- Photo attribution legibility.
- Excessive finish-card actions.
- Map extent preservation on Back.
- Forward and deep-link behaviour.
- Availability labels.
- Long-text and small-screen layouts.

Distinguish functional usability defects from subjective aesthetic preferences.

Test light and dark mode, mobile and desktop, landscape, reduced motion, keyboard access, enlarged text and screen readers.

Do not remove necessary information merely to make the interface appear cleaner.

## PART IV — Prioritisation

Follow a disciplined dependency-based programme.

**P0: Integrity and measurement**

- Concurrency-safe persistence.
- Catalogue permission protection.
- Migration verification.
- Database and account integrity.
- Analytics infrastructure.

**P1: Core product intelligence and efficiency**

- Hybrid photography.
- API cost optimisation.
- Production performance.
- Intelligent recommendations.
- Contextual discovery.
- Opening-hours filters.
- Off-route handling.
- Partial walking histories.

**P2: Product differentiation and retention**

- Friends feed.
- Your Boston.
- Optional noticing and memories.
- Personal collections.
- Saved places and future experiences.
- Connected return journeys.

**P3: World-class craftsmanship**

- Complete Mobbin benchmarking.
- Design Arc refinement.
- Original visual development.
- Independent review.
- Responsive design.
- Accessibility.
- Final performance and usability validation.

Allow non-conflicting research and design operations to proceed alongside engineering work.

Do not unnecessarily postpone strategic design until every minor technical issue is resolved.

## PART V — Human validation and release gates

Prepare an explicit physical-device and real-world testing protocol.

Identify the operations that require my involvement.

The protocol must address:

- Real walking journeys in Boston.
- Physical iPhone behaviour.
- Location permissions and GPS inaccuracies.
- Sunlight and readability.
- Route deviations.
- Full and partial completion.
- App refresh and resumption.
- Cross-device synchronisation.
- Guest migration.
- Share and revocation.
- Accessibility.
- Weak connectivity.
- Return behaviour.

Prepare recruitment and measurement procedures for at least ten independent external testers.

Retain the January validation gate as an early feasibility signal.

Do not treat it as definitive evidence of product-market fit.

Do not fabricate human-test results or claim physical-device verification that has not occurred.

Distinguish internal readiness, closed-beta readiness and public-release readiness.

## PART VI — Accountability and documentation

Maintain a persistent implementation progress document.

For every substantial development operation, record:

- Requirements addressed.
- Agents involved.
- Research findings and sources.
- Alternative approaches considered.
- Design decisions and rationale.
- Before-and-after evidence.
- Code changes.
- Tests and actual results.
- Privacy and security implications.
- API cost implications.
- Accessibility findings.
- Independent review findings.
- Remaining limitations.
- Deployment status.
- Next highest-value opportunity.

Classify requirements as:

- Fully implemented and verified.
- Implemented but unverified.
- Partially implemented.
- Missing.
- Intentionally deferred.

Maintain an explicit distinction between development, deployment, real-world observation and demonstrated user value.

At the conclusion of each major phase, invoke an independent critical review and quality-engineering assessment.

Address all material findings and repeat the relevant tests.

Run `/impeccable` reviews throughout the design transformation, where available. Do not manipulate their scope or award undeserved perfect scores.

When further progress requires actual user research rather than more speculative polishing, identify the question and propose the appropriate validation.

## PART VII — The ambition

I do not want the team to operate under the assumption that existing solutions represent the limit of what Routable can become.

Do not simply implement tickets.

Do not merely reproduce industry conventions.

Do not accept a feature as excellent simply because it works.

Investigate how the world's finest products create trust, excitement, emotional attachment, clarity and extraordinary ease of use.

Understand those principles deeply enough to surpass conventional solutions.

The objective is to create an application that other designers will eventually study, not an application assembled from the work of other designers.

Use the full intellectual capacity of the five specialist agents.

Encourage competing interpretations, evidence-based disagreement, ambitious hypotheses and independent criticism.

Maintain the engineering discipline already achieved.

But apply that same discipline to every dimension of the product: strategy, behaviour, information architecture, beauty, emotion and experience.

Pursue world-class quality relentlessly, while recognising that genuine excellence must be demonstrated through evidence.

The ceiling is not the limit.

There is only the sky.
