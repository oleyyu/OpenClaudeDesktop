import {startFileContextDrag} from "./file-context-drag.mjs";
import {dispatchTerminalFind} from "./terminal-find-model.mjs";
import { guardFileEdits } from "./file-edit-store.mjs";
import { SourceFileEditGuard } from "./source-file-edit-guard.jsx";
import { PierreWorkerPoolProvider } from "./pierre-worker-pool.jsx";
import { useFileViewSettings } from "./use-file-view-settings.mjs";
import { SourceRoutines } from './source-routines.jsx';
// R4g-routines RT5 (WI-5, D32): the Code mode Routines page (2.42304.0 cbd6c85c8 zl over the host scheduler).
import { SourceCodeRoutines } from './source-code-routines.jsx';
import { threadPermissionParams, turnPermissionParams, afterPlanPermission, approvedPlanPermission, workflowAccess, planImplementationTurn, bypassAvailability as requirementsBypass } from '../electron/permission-policy.mjs';
import { sessionSurface, surfaceSessions, surfaceDraftKey, surfaceInstructions, validSurface } from '../electron/surface-policy.mjs';
// w13-surfaces-modes: the 3.6556.2 desktop surface list (shared-78 mY), home mode (shared-21 rT) and saved-mode restore.
import { desktopSurfaces, homeModeFor, resolveSurface } from './app-switch-model.mjs';
// V3-w13-surfaces-menus: the Home segment name (shared-21 cT) labels the Go menu area (shared-22 $P n[e].label).
import { homeNameFor } from './app-switch-model.mjs';
import { codeRewindServed, codeForkServed, coworkRewindBridge, coworkRewindCapabilities, isCoworkSession } from './cowork-session-capabilities.mjs';
import { coworkSessionActions, coworkSessionHost, lastHumanMessage } from './cowork-session-actions.mjs';
import { SourceUserMessageEdit, coworkMessageEdits, useCoworkMessageEdit } from './source-user-message-edit.jsx';
import { SourceArtifactLibrary } from './source-artifact-library.jsx';
import { SourceProjects, withoutArchivedProjects } from './source-projects.jsx';
import { SourceNewProjectDialog } from './source-new-project-dialog.jsx'; // w13-close-chat-projects-memory
import { SourceSurfaceGreeting, SourceSurfaceHome, homeScrollClass, SourceCoworkProgress, coworkStepRow, revealCoworkStep } from './source-surfaces.jsx';
import { LANDING_SCROLL_CLASS, useLandingOverflow } from './landing-overflow.mjs';
// w13-chatui-home: the Chat greeting is the 3.6556.2 shared-23 Dy choice ("You’re here!" unless a local greeting slot applies).
import { SourceChatGreeting, SourceNewPageFrame, SourceNewPageCardSlot, NEW_PAGE_SCROLL_COLUMN } from './source-chat-home.jsx';
import { SourceChatMessageActions, SourceChatDisclaimer, useChatFeedback, useChatBranches, withChatBranchMetadata, turnAttachments } from './source-chat-message-actions.jsx'; // w13-chatui-message-actions, w13-chatfn-branches, w13-close-chat-messages
import { chatMessageRows } from './source-chat-message-row.jsx'; // chat-conversation r1-01
import { incognitoLeft, isIncognitoSession, isIncognitoSurface, withIncognito } from './chat-incognito-model.mjs'; // w13-chatfn-history
import { retryPrompt } from './chat-feedback-model.mjs'; // w13-chatui-message-actions
import { SourceCoworkHome } from './source-cowork-home.jsx';
import { SourceCoworkSessionStates } from './source-cowork-session-states.jsx';
// R4f-proposal P5: the transcript's inline proposal group card (2.42304.0 c96d752d0 R$ / z$ → B$, presets-on branch, D10).
import { useProposalCards, proposalCardsActive, withoutProposalCardTools, ProposalTurnCard, ProposalFeedEnd, ProposalTranscriptScope } from "./source-proposal-host.jsx";
import { SourceCodeQuietGreeting, SourceCodeQuietRows, SourceCodeStart } from "./source-code-start.jsx";
import { startQuietSendAnimation } from "./quiet-send-animation.mjs";
import { startHomeSwitch, clearHomeSwitchAnchor, cancelHomeSwitch, homeSurfaceKind } from "./home-switch-animation.mjs";
import { startSessions } from "./code-start-host-model.mjs";
import { SourceTaskBacklog } from "./source-task-backlog.jsx";
import { insertTakenPrompt } from "./task-backlog-model.mjs";
import { carryApplies } from '../electron/bypass-carry.mjs';
import { useBypassPermission, SourceBypassDialog, bypassGuide, autoConsented, consentToAuto } from './source-bypass-permission.jsx';
import { usePermissionModeLayers, permissionFolderKey } from './permission-mode-resolution.mjs';
import {SourceToastProvider, useSourceToasts} from './source-toast.jsx';
import { DesktopLowDiskToastMount } from "./source-r3b-settings-low-disk.jsx";
import { reportActionError, sessionActionErrorKind, ACTION_ERROR_COPY, cleanErrorReason } from "./action-error-model.mjs";
import { operationFailureToast, operationFailureReported } from "./session-operation-toast.mjs";
import { saveConfirmedPreferences } from './preference-save.mjs';
import {WorkflowRow,SourceWorkflowTask,WorkflowLaunch} from "./source-workflow.jsx";
import {createWorkflowSizeStore,pickWorkflowSizeWarning,syncWorkflowSizeStore,workflowSizeDetail} from "./workflow-size-band-model.mjs";
// cc43287c9 Nq: the large-workflow band entries (drawn warning or dismissed) per workflow task, for the app's life.
const workflowSizeStore = createWorkflowSizeStore();
import { resolveWorkflowSettings } from "../electron/prefs/workflow-settings.mjs";
import { ultracodeMatches, withoutSystemReminders } from "../electron/prefs/workflow-keyword.mjs";
import { coreEffort, ultracodeAvailable, markDefaultEffort, modelProviderGroups, providerStartModel } from "./model-menu-model.mjs";
import {mergeWorkflow} from "./workflow-progress-model.mjs";
import {parseWorkflowLaunch} from "./workflow-launch-model.mjs";
import {isModelWorkflow,modelWorkflowRuns,withModelWorkflowRows,workflowTask,workflowKey} from "./model-workflow-model.mjs";
import {SourceBackgroundTasks,taskRowsStore,dismissedTasksStore} from "./source-background-tasks.jsx";
import {backgroundTasks,createBackgroundTerminalsSync,effectiveActiveTurnId,hasRunningBackgroundWork,pendingBackgroundTurnIds,restorableRunningTaskIds,settledStoppingTaskIds} from "./background-tasks-model.mjs";
const backgroundTerminalsSync = createBackgroundTerminalsSync((() => { try { return globalThis.localStorage; } catch { return null; } })());
import { SourceTasksPane } from "./source-agent.jsx";
import { SourceRunsPane } from "./source-runs-pane.jsx";
import { sessionHasRuns } from "./runs-pane-model.mjs";
import { agentAggregateView, agentView, withAgentSpawns } from "./agent-model.mjs";
import { ADD_TO_PROMPT_EVENT, planCommentsStore, promptAdditions, serializeLineComment } from "./inline-comments.mjs";
import { paneComposers, relayPanePrompt } from "./popout-r4f-relay.mjs";
import { groupFileTools, pathChoices } from "./file-tool-model.mjs";
// R4g-mcp MA-7: MCP App rows (KBe "mcp_app") stand alone in the tool grouping; widgets fill the composer (onPrefillComposer).
import { useMcpAppTranscript, noteMcpAppSendContext } from "./source-mcp-app.jsx";
import { messageItemText, quoteBlock } from "./transcript-context-menu-model.mjs";
import { absoluteDiffPath } from "./diff-file-header-model.mjs";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { emptyState, reduce, isItemStreaming, isSubAgentThread, ownerThreadId, hasLiveWork } from "./state";
import { connectionInterrupted } from "./item-observation.mjs";
import { createRendererEventBatcher } from "./event-batcher.mjs";
import { streamingAgentMessage } from "./code-stream-feed.mjs";
import { loadThreadHistory, historyMissing, historyRoute, readParams as historyReadParams, resumeParams as historyResumeParams } from "./thread-history-model.mjs";
import { Icon } from "./icons";
import { ToolButton } from "./code-ui";
import "./style.css";
import "./windows-motion.css";
// 3.6556.2 card outline + question receipt rules the 4.16336.0 sheets no longer carry (settled wrap-up receipt etc.).
import "./source-epitaxy-card-outline.css";
import { SIDEBAR_WIDTH, clampSidebarWidth, effectiveSidebarWidth, narrowViewportQuery, storedSidebarWidth, trafficLightSpacerWidth } from "./sidebar-width-model.mjs";
// g10 (user decision 12-11): open panes that need the docked sidebar's room fold it as a narrow viewport does.
import { paneSqueezesSidebar } from "./pane-sidebar-squeeze.mjs";
import { lineTileConfig } from "./tile-line-model.mjs";
// W14-code r4 closeout R4DC-N2 (E95): the 2.x home greeting (Jk) and stats card (code-home Lw/qw) were replaced by
// 3.6556.2's presets home and never mounted; only the Lw outline card rules the key / sign-in cards share stay.
import "./source-home.css";
import { acknowledgementTime, unackedError, sessionTimestampMs } from "./home-model.mjs";
import { sessionArchived, sessionParentId, unreadOnTurnCompleted, withCoreSections } from "./sidebar-model.js";
import { SourceForkLineage, SourceForkMarker } from "./source-fork-lineage.jsx";
import { forkMarkersFor } from "./fork-marker-model.mjs";
import { requestCodexCustomEndpoint } from "./source-settings-models.jsx";
import { SourceSettings } from "./source-settings";
import { pendingSignIn } from "./source-account-settings.jsx";
import { appearancePreferences, fastTierForModel, savedPermission, savedSpeed, speedTiersForModel, tierForSpeed, STANDARD_SPEED } from "../electron/preferences.mjs";
import { SourceTitlebar, SourceCollapsedChrome, LocalReleaseNotes, LOCAL_RELEASE_NOTE_VERSIONS } from "./source-titlebar";
import { version as clientVersion } from "../package.json";
import { markSeenValue, readSeenVersion, whatsNewVisible, writeSeenVersion } from "./whats-new-model.mjs";
import { navAvailability } from "./source-nav-buttons";
// surfaces wave 2 (titlebar): the 4.16336.0 Back / Forward read the official BrowserNavigation store; this App's history feeds it.
import { useHostNavigation } from "./titlebar-host.jsx";
import { SourceComposer, SourceEffortPopover, SourceUsagePopover, SourceRecentFolderMenu } from "./source-composer";
// R4g-composer CP3 (X7-09) + composer-12 (6.28899.6 c953ed1e5#Q): Code "+" menu on CDS Dropdown.
import { codeAddMenuEntries, codeToolsMenuSlot } from "./source-composer-add-menu.jsx";
import { SourceComposerFolderMenu } from "./source-composer-folder-menu.jsx";
import { recentFolders, recentFolderRows, folderPickerBrowsesDirectly, withRecentFolderFields, RECENT_FOLDER_REFRESH_MS } from "./recent-folders-model.mjs";
import { defaultBranch, sortBranches, checkedOutBranch, branchCheckoutTarget, WORKING_TREE_ERROR, otherSessionCount, startBranchCheck } from "./branch-picker-model.mjs";
import { branchMissingNotice } from "./source-r4e-envbranch-notice.jsx";
import { runSelectBranch, finishBranchCheck, applySavedBranchCheck, isStartBranchCheckPending, currentHeldStartKey, settleHeldStart, holdStartWhileBranchCheck, holdStartOnWorkspaceRace, cancelBranchSwitch, openSessionPaneTile, executeCopyCommand } from "./r4h-glue-decisions.mjs";
import { SourceBranchSwitchDialog } from "./source-branch-switch-dialog.jsx";
import { SourceLocalEnvironmentDialog } from "./source-local-environment-dialog.jsx";
import { SourceSavedEnvironmentMenu, useEnvironmentChords, EnvironmentChordStatus } from "./source-environment-menu.jsx";
import { hostGrowthBookFlag } from "./host-growthbook.mjs";
import { SourceSavedEnvironmentDialog } from "./source-saved-environment-dialog.jsx";
import { CloudEnvironmentStatusLine, CloudTerminalPane, SourceAntigravityCloudComposer, SourceAntigravityCloudView } from "./source-antigravity-cloud.jsx";
import { ANTIGRAVITY_CLOUD_DEFAULT_ID, ANTIGRAVITY_CLOUD_DEFAULT_LABEL, ANTIGRAVITY_CLOUD_WORKER_PREFIX, cloudEnvironmentDetails } from "../electron/antigravity-cloud-model.mjs";
import { telemetryToComposerUsage } from "../electron/antigravity-cloud-parser.mjs";
// W14-code r2 closeout-2 (fr2-09): c6aeda0b7 runEnvironmentDelete over the host's sessions, asking with cc3b500c8.
import { EnvironmentDeleteQuestionHost, askEnvironmentDelete } from "./generated/code-current/environment-delete-question.mjs";
import { createEnvironmentDelete, environmentDeleteTargets } from "./environment-delete-model.mjs";
import { createStartIntl, useStartPref } from "./source-code-start-adapters.jsx";
import { sidebarListMessages } from "./generated/sessions-page/pure-shared-78.mjs";
// W14-code r8 frame fr8-04 / fr8-05: shared-22 QI and c48ea26ad X's inline descriptors (generated by extract-sessions-page.mjs).
import { archivedWithChangesMessages } from "./generated/sessions-page/messages-shared-22.mjs";
import { nestedMoveFailedMessages } from "./generated/sessions-page/messages-c48ea26ad.mjs";
import { useEnvironmentFolderGone, useSavedEnvironments } from "./use-saved-environments.js";
import { EnvironmentGoneLine } from "./source-composer-environment-bar.jsx";
// composer-env (4.16336.0): paths read as cc43287c9 Yg (shared-3 VM); the bar, folder menu and gone line take the official
// cd8a7d7c0 y label context themselves (window.desktopHomePath, electron/preload.cjs).
import { environmentPathLabel, useHomeLabelContext } from "./source-composer-env-adapters.jsx";
import { environmentWorkspace, environmentStartChanges } from "./saved-environment-model.mjs";
import { gitRepoMenuItems, COMMIT_TURN_TEXT, commitAction, pullRequestAction, CREATE_PR_TURN_TEXT, CREATE_DRAFT_PR_TURN_TEXT, branchPullRequest, githubRepoUrl, githubBranchUrl, readPrCreateMode, writePrCreateMode, prStatusWarning, behindIndicator } from "./git-rail-model.mjs";
import { sessionPullRequestUrl } from "./sidebar-palette-model.mjs";
import { humanPrompts } from "./prompt-history-model.mjs";
import { composerPlaceholder, composerFirstRun } from "./composer-placeholder.mjs";
import { QUEUED_COUNT_CLASS, QUEUED_PREVIEW_CLASS, QUEUED_ROW_CLASS, SourceQueuedMessages, useQueuedBandExit } from "./source-queued-messages";
import { stageFiles, markReady, markFailed, removeAttachment, attachmentInputs, attachmentsFromInput, isMaxImagesNotice, MAX_IMAGES_TIMEOUT, makeSnippet, addSnippet, removeSnippetByKey, snippetText, withHeldText, isHeldText, makeHeldText, editHeldText, coreTakesFileMentions, modelAcceptsImages, skillChipInput, IMAGE_PROCESS_ERROR, basename as attachmentBasename, shownThread, shownUserItem, shownUserItems, shownTurns, shownQueueList, firstMessageName } from "./composer-attachments-model.mjs";
import { draftKey as sessionDraftKey, saveDraft, takeDraft, clearDraft, mapDraftAttachments, browserStorage, persistDraft, readPersistedDraft, forgetDraft } from "./composer-draft-store.mjs";
import { makeSelectedElementAttachment, addSelectedElementAttachment, selectedElementInputs } from './preview-element-attachments.mjs';
import { IMAGE_FALLBACK_NOTE, imageFallbackNote, imageRefusedNotice } from './composer-attachments-model.mjs';
import { planFolderIntake, planFolderPaste, folderGrantError } from "./composer-attachments-model.mjs";
import { createCustomizeStore } from "./customize-store.mjs";
import { skillInvocable, skillMenuItems, pluginMenuGroups, pluginMenuRows } from "./customize-model.mjs";
import { agentMentionText, mentionInputs, sessionMentionMatches, agentMentionMatches, sessionMentionsBlock } from "./mention-model.mjs";
import { githubIssueUnavailableMessage, issueSelection, withIssueBody, githubIssueContext, withIssueContext } from "./github-issue-model.mjs";
import { SourceGithubIssuePicker } from "./source-github-issue-picker.jsx";
import { emptyQueue, queueFromList, previewText, steerInputText, steerTextCount, submitLane, optimisticRemove, optimisticReorder, lockEntry, unlockEntry, editableDraft, isNotSteerable, lastDequeueable, canSendNow, canSteerCore, restoredOrder, queuedEntryLanded, FOLDER_NOTE_PREFIX } from "./queued-messages-model.mjs";
import { ASIDE_TIMEOUT_MS, ASIDE_READ_GRACE_MS, ASIDE_PAUSE_BACKOFF_MS, buildAsideQuestion, canTriggerAside, normalizeAsideText, upsertAsideRecord, removeAsideRecord, sanitizeAsideHistory, readStoredAsides, writeStoredAsides } from "./code-asides-model.mjs";
import { rpcResult } from "./rpc-error.mjs";
import { SourceModelMenu } from "./source-model-menu";
import { SourceChatModelMenu } from "./source-chat-model-menu.jsx"; // w13-close-chat-composer
import { ChatImageLimitNotice } from "./source-chat-composer.jsx"; // w13-close-chat-composer
import { SourceMenu } from "./source-menu";
import { SourceToolsMenu } from "./source-tools-menu.jsx";
import { SourceOnboarding } from "./source-onboarding.jsx";
import { nuxAccountAged } from "./file-tree-row-model.mjs";
import { SourceComputerUseBanner } from "./source-computer-use.jsx";
import { defaultProfile, normalizeProfiles, normalizeSelection, toggleInSelection } from "../electron/prefs/tool-profiles.mjs";
import { SourcePermissionMenu, PERMISSION_OPTIONS, bypassOffer, permissionLabel } from "./source-permission-menu";
import { SourceTileLayout } from "./source-tile-layout";
import { PANE_WINDOW_TILE_CONFIG, PaneWindowContext, popoutFrameProps } from "./pane-window-header.jsx";
import { SourceSplitRoot, SourceSplitHost, splitStore, useSplitSides, SESSION_POPOUT_WINDOW, PANE_WINDOW } from "./source-split-view.jsx";
import { runLayoutCommand, layoutSnapshot } from "./layout-command-model.mjs";
import { posKey, splitMenuState as splitRoomState } from "./split-view-model.mjs";
import { sessionSplitItem, paneMenuItems, SPLIT_SUGGESTION_KEY, splitSuggestionState, persistedSplitSuggestion, splitSuggestionNavigate, splitSuggestionShown, retractSplitSuggestion, dismissSplitSuggestion, acceptSplitSuggestion } from "./split-view-model.mjs";
// The split-view tip's shown / accepted / dismissed counts (per profile: the app's own storage).
// c11959232 yd persist: the split tip's counters in this renderer's localStorage (zustand persist {state, version}).
const readSplitSuggestion = () => { try { return splitSuggestionState(JSON.parse(globalThis.localStorage?.getItem(SPLIT_SUGGESTION_KEY) || "null")); } catch { return splitSuggestionState(null); } };
const writeSplitSuggestion = (value) => { try { globalThis.localStorage?.setItem(SPLIT_SUGGESTION_KEY, JSON.stringify(persistedSplitSuggestion(value))); } catch { /* no storage */ } };
import { SourcePaneControls, SourcePopoutControls } from "./source-pane-controls";
import { SourceArchivedBanner } from "./source-archived-banner.jsx";
// W14-code r3 css3-archived-band-enter / fr3-04: c0b46114c m (cc43287c9 Zre), sets data-band-enter on the composer column.
import { useBandEnter, BAND_ENTER_CLASS } from "./generated/session-rail-changes/band-enter.mjs"; // W14-code r4 R4DC-03: + c0b46114c f
import { createTileLayoutStore, emptySessionEntry } from "./tile-layout-store.mjs";
import { CHAT_TILE_ID, PANE_KINDS, chatOnlyLayout, fromSpec, moveTileToEdge, rememberPaneFlex, removeTile, tileIds } from "./tile-layout-model.mjs";
import { SourceTranscript } from "./source-transcript";
import { CodeTranscriptBoundary, SourceCodeTranscript, codeTranscriptRendererOn } from "./source-code-transcript.jsx"; // W14-code renderer-core (E86)
import { officialFeedScrollerOn } from "./source-code-feed.jsx"; // W14-code r7 R7DC-07
import { TranscriptInsetRow } from "./generated/code-transcript/code-transcript.mjs"; // W14-code r7 R7T-04: c96d752d0 e9 (n9's card)
import { useCodeSessionInfo } from "./source-code-session-info.jsx"; // W14-code r4 R4T-08c
import { setDesktopSystemInfo } from "./source-code-transcript-adapters.jsx"; // W14-code r5 R5T-01
import { desktopSystemInfo } from "./code-session-info-model.mjs"; // W14-code r5 R5T-01
import { Xe as withoutAttachMarkers } from "./generated/code-transcript/c4d199b75-D3cQB-UP.mjs"; // W14-code r4 R4T-08f: c4d199b75 Xe (the text without its `<!-- attach -->` marker lines)
import { codeSubagents, rendererDrawsRow, scheduledPromptEvent } from "./code-transcript-entries.mjs"; // W14-code renderer-core (E86); TA-3; r2 R2T-TM3
import { SourceTurnBoxRegion, SourceTurnBoxSlot, codeTurnBoxRegionProps, codeTurnBoxSession, useCodeTurnBoxHost, useTurnBoxComposerHandle, useTurnBoxPlanMarks, useTurnBoxScope } from "./source-turn-box.jsx";
import { SourceFindBar } from "./source-find-bar.jsx";
import { SourceTranscriptStatus } from "./source-transcript-status.jsx";
import { SourceTurnFooter } from "./source-turn-footer.jsx";
import { SourceChapterHeading, useChapterStoreState } from "./source-chapters.jsx";
import { chapterStore, pinnedChaptersForRow, reuseChapters, rowSeedText, seedChapterTitle, sessionChapterState, sessionChapters, turnPinAnchor } from "./session-chapters-model.mjs";
import { isHiddenTranscriptItem } from "./transcript-item-visibility.mjs";
import { toolRunLiveTail } from "./transcript-rows-model.mjs";
import { userMessageActions } from "./message-actions-model.mjs";
import { acceptedSend, failedSend, pendingSend, pendingStillShown, pendingUserRow, retriedSend, withKnownItems } from "./pending-send-model.mjs";
import { SourceComposerError, SourceTurnError, rendererTurnErrors } from "./source-turn-error.jsx";
import { SourceApprovalQueue, approvalQueueTool } from "./source-approval-queue.jsx"; // W14-code r2 R2T-TA6
import { SourceForgeRepoContext } from "./source-forge-ref.jsx";
import { forgeRepoSlug } from "./response-link-model.mjs";
import { SourceTranscriptSkeleton, SourceTranscriptLoadFailure, SourceTranscriptEmpty } from "./source-transcript-states.jsx";
import { SourceTranscriptRowBoundary, SourceTranscriptUnavailable } from "./source-r3b-transcript.jsx";
import { describeTurnError, misalignmentStop, retryInput, turnErrorPlacements } from "./turn-error-model.mjs";
// R4f-error E36: the session pane's load error boundary (cc43287c9 fV), the error card's Try again (b_ / lz) and the
// auto-resume after a usage limit (N_ afterUsageLimit, its sr-only status).
import { SourceSessionErrorBoundary } from "./source-session-error-boundary.jsx";
import { reportRenderError } from "./render-error-reporter.mjs";
import { SourceAutoResumeStatus } from "./source-auto-resume-status.jsx";
import { SourceLiveAnnouncer, announcePolite } from "./source-live-announcer.jsx";
import { nextResumeAnnouncement, retryFailedTurnFlow, runAutoResumeAfterLimit, scheduleComposerFocus } from "./retry-failed-turn-model.mjs";
import { turnEdits, undoTurnText, fileChangesDiff } from "./turn-edits-model.mjs";
import { autoOpenTarget, autoOpenSessionState } from "./auto-open-files-watch.mjs"; // V3-w10-shell-auto-open-behavior
import { autoOpenFilesEnabled } from "./auto-open-files-model.mjs"; // V3-w10-shell-auto-open-behavior
import { editInvalidation } from "./file-live-refresh-model.mjs";
import { SourceTurnEdits } from "./source-turn-edits.jsx";
import { matchDiffPath, requestDiffReveal } from "./diff-reveal.mjs";
import { annotationClickTarget } from "./composer-attachments-model.mjs"; // w12c-wiring (w12b-changes-files §3 cf-01)
import { parseUnifiedDiff } from "./diff-model";
import { diffFileEntries, INLINE_PATCH_BUDGET, lazyDiffScope } from "./diff-file-list-model.mjs";
import { SourceRecapCard } from "./source-recap-card.jsx";
import { SourceTaskEvent } from "./source-task-event.jsx";
import { backgroundTaskEventsByTurn } from "./task-event-model.mjs";
import { ClaudeImportDialog } from "./source-claude-import.jsx";
import { ImportHistoryDialog } from "./source-import-history.jsx";
import { isImportedTurn, mayHaveImportedPrefix, withImportedPrefix } from "./import-history-display.mjs";
import { SourceResumeDialog } from "./source-resume-dialog.jsx";
import { SourceClaudeSignInDialog } from "./source-claude-signin-dialog.jsx";
// The official re-auth store (shared-104 qN): reloginReturnedAt settles the code transcript's 401 cards.
import { qN as officialReauthStore } from "./generated/code-transcript/shared-104-CTONUSaz.mjs";
import { CLAUDE_PROVIDER, claudeAccountEntry, claudeExpiry, claudePromptKey, claudeSignInNeed, claudeSignInPrompt, isClaudeAgentModel, isClaudeAuthFailure } from "./claude-signin-model.mjs";
import { autoCompactHint } from "./context-usage-model.mjs";
import { MCP_STATUS_LABELS, customizeCore } from "./customize-model.mjs";
import { addConnectorsEntry, addPluginsEntry } from "./add-menu-model.mjs";
import { AddPluginsPopup } from "./source-add-plugins-menu.jsx";
// w13-chatfn-attachments: Chat documents converted to text, the Chat image budget, Add › Take a screenshot.
import { pendingConversions, conversionPatch, conversationImageCount, imageLimitNotice, SCREENSHOT_ICON, SCREENSHOT_TESTID } from "./chat-attachment-model.mjs";
// w13-chatfn-tools: the Chat + menu (c752b32f8 Js) and its Web search / Research switches.
import { ChatAddMenuItems, chatAddMenuEntries, chatAddMenuSlots, chatConnectorsSlot, chatPluginsSlot, chatSkillsSlot, chatTeachSlot } from "./source-chat-tools-menu.jsx";
import { chatProjectSlot } from "./source-chat-project-popup.jsx";
import { chatSettingsFor, chatThinkingSection, chatToolSlots, chatToolsMessages, searchSupport, toggleResearch, toggleThinking, toggleWebSearch, webSearchNudge } from "./chat-tools-model.mjs";
import { SourceSwitch } from "./source-switch.jsx";
import { CodexFeedbackDialog } from "./source-codex-feedback.jsx";
import { retryingStatus, spawnPhaseLabel } from "./transcript-status-model.mjs";
import { gitFailureFromMessage, gitWarning, GIT_FAILURE_MESSAGES } from "./git-dialog-model.mjs";
import { SourceGitRequiredDialog } from "./source-git-dialog.jsx";
import { buildTurnCopyFooters } from "./turn-copy-model.mjs";
// R3-composer: the six cc43287c9 call sites of OP's focus API (fork auto-send, created session, rewind, goal Edit, selection reply, approval hand-back).
import { approvalHandBackFocus, createdSessionFocus, forkAutoSendFocus, goalEditFocus, restoredTextFocus, selectionReplyFocus } from "./composer-focus-handoff.mjs";
// R3-composer composer-shell review fix: the Code card is a div since step 3, so outside callers submit through the composer element.
import { requestComposerSubmit } from "./composer-submit-request.mjs";
// w10-shell-submit-queue (3.6556.2 c227f4d5e wF Xt / gs): editing the draft drops a held start; its release waits while the composer is disabled or a send is in flight.
// w11-submit-queue-wiring: a send in flight holds the next one (busy Send), a failed send or restored text drops it, /fork's prompt goes through the co queue.
import { createEditorSubmitQueue, dropHeldSubmit, heldStartReleaseWaits, heldSubmitQueued, holdSubmitWhileInFlight, trackHeldStartText } from "./composer-submit-queue.mjs";
import { runSubtask } from "./r3b-tasks-subtask.mjs";
import { turnSecondsToMs } from "./relative-time-model.mjs";
import { useTurnFooterInteraction } from "./use-turn-footer-interaction.js";
import { createApprovalDraftRuntime, dismissQuestionPayload, visibleApprovals, isPlanReviewRequest } from "./approval-draft-model.mjs";
import { planCommentsEnabled } from "./plan-comments-model.mjs";
import { createStopRequestTracker, stopRequestMatches } from "./stop-request-model.mjs";
import { WebLinkContext } from "./web-link-context.mjs";
import { previewLinksStore, webLinkRoute } from "./preview-links-model.mjs";
import { createPreviewLinkRouter, previewChooserStore } from "./preview-link-routing.mjs";
import { SourcePreviewLinkChooser } from "./source-preview-link-chooser.jsx";
import { KeyboardShortcutsDialog, SlashHelp, RewindPicker, RewindConfirmDialog, RewindMarker, ReviewDialog, SessionStatusDialog, FeedbackShareDialog } from "./source-session-actions";
import { SourceConfirmationDialog, SourceDialog, SourceDialogFooter, useDialogRetention } from "./source-dialog.jsx";
import { CdsButton, CdsCounter } from "./cds-core.mjs"; // W14-code r5 cleanup css5-settings-button-replica: the official Button, not the host replica; host-wiring root: 4.16336.0 shared-frame Xu (export Id) through the cds-core facade
import { withLocalCommandRows, rewindChoices, transcriptMarkdown } from "./slash-actions-model.mjs";
import { REWIND_PREVIEW_DELAY_MS, rewindConfirmOutcome, rewindHoldMap, rewindPreview, rewindRequestStep, rewindRestoreItems, rewindUndoError, turnRows } from "./rewind-flow-model.mjs";
import { chapterOf, withWorkflowToolRuns } from "./agent-tool-titles.mjs";
import { withTurnBoxRows } from "./turn-plan-model.mjs"; // turn-plan
import { panePlanOf } from "./turn-plan-model.mjs"; // P2-13: the Plan pane's list is the floating card's
import { SourceSettledTurnBox, useSettledWrapUps } from "./source-settled-turn-box.jsx"; // turn-plan
import { CodeBlockActionsContext, terminalCommandText } from "./code-block-actions.mjs";
import { runOpensPane } from "./code-block-run-model.mjs";
import { workflowCommandRows } from "./saved-workflow-commands.mjs";
import { SourceUserText } from "./source-user-text";
import { sessionCommands, parseSessionCommand, commandRefusal, unsupportedCommand, operationPending, planCommandAction, sideQuestionsSupported, workflowsSupported, workflowEngine, workflowEngineChoice, agentWorkflowPrompt, coreWorkflowCommand, matchCommands, slashListState } from "./session-command-model.mjs";
import { isSessionChordCommand, handleSessionChordKeydown, dispatchSessionChord, runSessionChordArchive, titlebarViewOptionsItems } from "./session-chord-model.mjs"; // R3-topbar TT-11 / R4h-topbar K1
import { bootEngine, coreEngine, partitionSessions, partitionSessionsOptimistic, sessionEngine } from "./session-engine-model.mjs";
import { foreignCoreOf, foreignActionAllowed, coreLabel, listedCores, savePendingForeignOpen, clearPendingForeignOpen, takePendingForeignOpen } from "./foreign-sessions-model.mjs";
import { SidebarCoreLogo } from "./source-sidebar-core-logo.jsx";
import { newMove, runCoreMove, takePendingMove, moveTargets, moveStatusText } from "./core-move-model.mjs"; // moving a session to another core
import { readSidebarCores, addSidebarCore, removeSidebarCore, readHiddenCores, hideSidebarCore, unhideSidebarCore, readHideOtherCores, writeHideOtherCores, filterOtherCoreSessions, sidebarCoreList, rememberCoreCatalog, coreCatalog, moveModelMenu } from "./core-groups-model.mjs"; // Group by › Core, Import Core
import { ImportCoreDialog } from "./source-import-core.jsx";
import { SidebarCoreDropPanel } from "./source-sidebar-core-drop.jsx";
import { CoreSwitchTransition } from "./source-core-switch-transition.jsx";
import { CORE_SWITCH_EXIT_MS, CORE_SWITCH_MIN_ENTER_MS, clearCoreSwitchTransition, reloadDelayMs, saveCoreSwitchTransition, takeCoreSwitchTransition } from "./core-switch-transition-model.mjs";
import { importedNotice } from "./import-history-model.mjs";
import { sessionWork, shouldUnload, settledBackgroundUnloads } from "./session-unload-model.mjs";
import { accountFooter, accountIdentity, accountOrgLine, coreSignInPrompt } from "./account-label-model.mjs";
import { DEEPSEEK_KEYS_URL, accountMenuSignOut, usesCustomEndpoint } from "./account-settings-model.mjs";
import { signOutConfirmText } from "./settings-core-copy.mjs";
import { SessionBandChanges, SessionBandHold } from "./source-session-rail-changes-adapters.jsx";
import { useDiffScope } from "./source-diff-scope.jsx";
import { notifySessionEvicted } from "./source-files-changes-adapters.jsx"; // R2-files: shared-9 H_ (session evicted)
import { carriedOverDiff } from "./diff-scope-model.mjs";
import { sessionsPageRoute, isSessionsPageRoute, replaceSessionsPageSurface } from "./sessions-page-navigation.mjs";
import { clearSessionsPageSearches, sessionsPageAccountScope } from "./sessions-page-search-state.mjs";
import { SourceSessionsPage } from "./source-sessions-page.jsx";
// w13-chatui-chats-page: the Chat mode Chats page (3.6556.2 c623cddd3 H with the shared-78 gv chat copy).
import { SourceChatsPage } from "./source-chats-page.jsx";
// w13-chatfn-artifacts: Chat artifacts' transcript chip and side panel (cc1aae219 chip, ca2ef848d file detail view).
import { SourceChatArtifactPanel } from "./source-chat-artifact-panel.jsx";
import { useNarrowSessionBody } from "./session-panel-narrow.mjs";
// w13-chatui-artifact-inline: a Chat's artifacts call is the official artifact block (cc1aae219 Y3 → shared-9 sO, artifact-block-cell).
import { SourceChatArtifactCard, restoreChatArtifactTrigger } from "./source-chat-artifact-card.jsx";
import { artifactToolCall, withArtifactChips } from "./chat-artifact-model.mjs";
import { SidebarRoutinesHost, routinesPathname } from './source-sidebar-routines.jsx'; // W14-code r4 sidebar-new fr4-06
import { SourceSidebar, SourceSidebarMenu, SourceSidebarSessionMenu, SourceSidebarForeignSessionMenu, SourceSidebarCloudSessionMenu, SessionKeepAwakeGroup, SessionKeepAwakeItem, SessionKeepAwakeLidClosedItem, SourceConfirmDialog, deleteConfirmCopy, useNavSections } from "./source-sidebar";
import { navSections } from "./sidebar-nav-sections.mjs";
import { AccountSubmenuPopup, HostFrameRoot, hostRouteGutter } from "./frame-sidebar-host.jsx"; // frame-sidebar 4.16336.0 (official vB / KR)
// frame-sidebar-nav 4.16336.0: KR's SidebarNavBody is the sliced official nav body (shared-22 PI: New, Search, destinations,
// the session lists) under its host (frame-sidebar-nav-body.jsx installs the host table before the nav body evaluates).
import { HostSidebarNavBody, isNavCodeSessionStarred } from "./frame-sidebar-nav-body.jsx";
import { SidebarLongPressMultiSelect } from "./source-sidebar-multiselect.jsx";
import { hostSupportedFeaturesV4 } from "./host-app-features.mjs";
import { officialLocalSession, officialAgentSession, officialSessionLive, officialPathToHostRoute, chooseNavCoreGroups } from "./frame-sidebar-nav-host.jsx";
import { SourceSessionDeleteDialog, SourceWorktreeDirtyDialog } from "./source-worktree-dispose-dialog.jsx";
import { SidebarBulkWorktreeConfirm } from "./source-sidebar-bulk-worktree.jsx";
import { connectWorktreeConfirmQueue, worktreeConfirmVariant, sessionWorktreeGate, worktreeGatedAction, settleWorktreeQueue, connectNestedFamilies, nestedSessionFamily, nestedFamilyAsks, familyWorktreeProbe, singleDeleteStep, confirmCouldntCheck, familyUnknownRead, connectWorktreeProbes, archiveWorktreeGate, lateArchiveWorktree, prefetchWorktreeProbes, mapConcurrent } from "./sidebar-bulk-model.mjs";
import { askNestedSessions, SourceNestedSessionsConfirm } from "./source-nested-sessions-confirm.jsx";
import { SourceDiscardDraftDialog, closeSplitSide, registerSplitDraft } from "./source-discard-draft.jsx";
import { RENAME_START_DELAY_MS, renameSubmission, renameSubmittable } from "./session-title-menu-model.mjs";
// w13-close-cowork-sidebar (chatui-sidebar-star-02): a Chat session's title menu, ca2ef848d F5 → shared-16 om / fm.
import { ChatTitleProjectItems, SourceChatRowMenu, SourceChatTitleMenu } from "./source-chat-row-menu.jsx";
import { SourceCoworkTitleMenu, coworkTitleOpenInRows } from "./source-titlebar-cowork-menu.jsx";
import { SourceChatProjectMenuItems } from "./source-project-knowledge.jsx";
import { CHAT_TITLE_DELETE_DELAY_MS, CHAT_TITLE_MENU_MESSAGES, TURN_INTO_SKILL_PROMPT, chatDeleteConfirmCopy } from "./chat-starred-model.mjs";
import { titlebarRailMenuItems } from "./titlebar-controls-model.mjs";
import { titlebarSpawnSource } from "./titlebar-spawn-lead-model.mjs"; // w12c-wiring (w12b-titlebar-spawn-lead §6)
import { useSessionRail, useSessionRailHidesBand, SessionRailShownScope, SessionRailRow, SessionRailChatBody, SessionRailColumn, SessionRailStartLine, railRepoMenuItems } from "./source-session-rail.jsx";
import { openRailTask } from "./source-session-rail-sections-adapters.jsx";
import { recordStartedFromEnvironment } from "./source-session-rail-adapters.jsx";
import { sessionMcpSettingsPage } from "./session-rail-connectors-model.mjs";
import { SourceMessage as Message, SourceApproval as Approval, SourceFilePanel as FilePanel, SourcePlanHandoffCard, sessionHasThinking, SourceMarkdown, SourceAgentMessageExtras } from "./source-session";
import { CardComposerContext } from "./use-card-hotkeys.js";
import { SourceCoworkToolApproval, coworkApprovalApplies } from "./source-cowork-approval.jsx"; // w13-coworkui-approval
import { pendingCommandItemIds, pendingUserInputItemIds } from "./command-row-model.mjs";
import { approvalItem, pendingElicitationItemIds, planHandoff } from "./approval-card-model.mjs";
import { setCodeThemes } from "./code-theme-store.mjs";
import { applyAppearanceRoot, applyChatFontRoot, cdsFontFor, CHAT_FONT_STORAGE_KEY, FONT_CHANGE_EVENT, PERSISTED_INTERFACE_FONT_KEY, resolveInterfaceFont } from "./appearance-root.mjs";
import { useOfficialEditorPrefsRoot } from "./settings-pages-host.jsx";
import codeThemeColors from "./generated/code-theme-colors.json";
import { fileListRoute, paneShortcut, paneShortcutKind } from "./pane-shortcuts.mjs";
import { SourceTerminalPane } from "./source-terminal-pane.jsx";
import { SourcePreviewPane, usePreviewSnapshot } from "./source-preview-pane.jsx";
import { previewRunningToolLabel } from "./preview-model.mjs";
import { isTerminalToggle, terminalError } from "./terminal-pane-model.mjs";
import { ownerKeyOf, terminalStore } from "./terminal-store.mjs";
import { CHIN_MENU_KINDS, chinKindOfMenu, chinShortcutCommand, modeMenuDigit, resolveChinRequest } from "./chin-shortcuts.mjs";
import { SHORTCUTS_DIALOG_KEYS, globalShortcutCommand, searchShortcutAction, codeSessionActionsGate, promptJumpGate } from "./shortcuts-dialog-model.mjs";
import { promptJumpIndex } from "./transcript-feed-nav.mjs";
import { hasClosedSession, planReopen, popClosedSession, pushClosedSession } from "./closed-session-model.mjs";
import { createSessionCycler, sidebarCycleButtons } from "./session-cycle-model.mjs";
import { effectiveView, nextTranscriptView, readSessionViews, withSessionView, writeSessionViews, transcriptViewMenu,
  TRANSCRIPT_VIEW_LABELS, VIEW_NUDGE_DELAY, sessionViewHash, readViewNudges, writeViewNudges, recordViewPick, markViewNudged, viewNudgeApplies } from "./transcript-view-model.mjs";
import { reasoningPlacement } from "./reasoning-model.mjs";
import { initialAppearance, parseThemeCommand, resolveThemeMode, writeThemeMode } from "./theme-command-model.mjs";
import { applyCjkOrder } from "./cjk-order.mjs";
import { applyCustomTheme, themeDensity } from "./theme-custom-model.mjs";
// R4g-composer CP1 (X7-07): the original CDS root (shared-frame Za) around the Code composer.
import { CdsRoot } from "./generated/view-tabs/index.js";
// host-wiring root: the 4.16336.0 CDS root (shared-frame xo, export Ef) through the cds-core facade. It provides the cds-core
// Contexts the facade controls read; the view-tabs CdsRoot / Locale / Labels above stay for the 3.6556.2 regions, which read
// the old graph's Contexts.
import { CdsRoot as CdsCoreRoot } from "./cds-core.mjs";
// titlebar relink T1: shared-92 ib (exported as sv / xa), the fizzy-lake parts shared-46 St reads once (`_=…A()`) and hands
// the window root as experimental.fizzyLake; ib reads html[data-cds-fizzy-lake] (index.html) and caches it in rb.
import { readFizzyLakeParts } from "./cds-core.mjs";
// rl-main-entry U-1 (round3-decisions U-1, density as the official code): shared-frame Ja (useCdsDensity, `X(Da)`), the density
// the window root resolved (xo `k=E??…` with E = "comfortable" under the panels part); the host's two extra density writers
// (the 3.6556.2 view-tabs root and main.epitaxy-root) read it instead of the local theme density, see App below.
import { useCdsDensity } from "./cds-core.mjs";
// SB-0 / H11 (round4 wave8b sidebar): the official frame store shared-92 Y (qg), held by cds-core; main.jsx drives its actions.
import { store_shared92_Y as officialFrameStore } from "./cds-core.mjs";
import { SourceIncognitoLandingNotice, SourceIncognitoShell, frameShellMounted } from "./source-incognito-shell.jsx"; // w13-close-chat-surface (E77)
import { CdsDropdown, CdsIcon } from "./cds-core.mjs"; // w12c-wiring: the account menu's Learn more links (cd75f6c8c X); host-wiring root: 4.16336.0 shared-frame Bs (export lf)
import { CdsLocaleContext } from "./generated/view-tabs/index.js"; // w11-sweep-rest: the root CDS locale (below)
// R4i-graph GR2 (Y1-R3-graph-1): the app root's CDS labels (shared-23 UG passes CdsRoot `labels: Ev()`); see cds-labels.mjs.
import { CdsLabelsContext } from "./generated/view-tabs/index.js";
import { CdsTextInput } from "./cds-core.mjs"; // W14-code r3 css3-dialog-text-fields: shared-16's rename field (vs, TextInput); host-wiring root: 4.16336.0 shared-frame ww (export pc), what shared-140's rename dialog draws
import { cdsLabels } from "./cds-labels.mjs";
import { codePaneExperimental } from "./generated/code-composer-v4/code-pane-experimental.mjs";
import { useComposerFinalFocus } from "./generated/code-composer-v4/composer-final-focus.mjs";
import { hostComposerFinalFocus } from "./composer-final-focus-model.mjs";
// R4i-graph GR3: the Code session pane's drop zone (cc43287c9 YI over c4c113f6f f), see source-composer-pane-drop.jsx.
import { SourcePaneDropZone } from "./source-composer-pane-drop.jsx";
import { bootModelsCoreId, namedModels } from "./model-names-model.mjs";
import { sidebarSectionRequest, sidebarSectionsFor } from "../electron/sidebar-sections-store.mjs"; // R2-sections: section actions → sidebar-state
import { customCommandsStore } from "./custom-commands-store.mjs";
import { mergeCommands, expandCommand } from "./custom-commands-model.mjs";
import { normalizeCustomCommands } from "../electron/prefs/custom-commands.mjs";
import { setPersona } from "./persona-store.mjs";
import { SourceLanguagePicker } from "./source-language-picker.jsx";
import { sideChatStore } from "./side-chat-store.mjs";
import { useBtwPane } from "./use-btw-pane.jsx";
import { SourceBtwPane, SourceBtwApprovalSlot } from "./source-btw-pane.jsx";
// R4i-transcript TR3 (layout-08): the /btw side pane's popout window (2.42304.0 epitaxy-side-pane, paneTileId "session").
import { btwPopoutView, btwPopoutRequest, btwPopoutHolds, btwDockTarget, seedBtwPaneWindow } from "./popout-restore-btw.mjs";
import { btwPaneTabs, nextBtwTab } from "./btw-pane-controller.mjs";
import { btwTabMenuState } from "./btw-tab-menu-model.mjs";
// R2-btw NBS-5: 2.42304.0 shared-11 v_/x_ (shown-session registry) over the local unread host.
import { useShownSession, markUnreadUnlessShown } from "./generated/btw-pane/shown-session.mjs";
import { useBtwReadStateHost, useReportShownSession } from "./btw-read-state.mjs";
import { SourceSideChat, askSideQuestion } from "./source-side-chat.jsx";
// w13-close-chat-sidechat (G9): Chat's own side chat and its store; rl-main-entry S3: the 4.16336.0 graph (round2
// chat-side-chat: ca2ef848d b0 through source-chat-side-chat.jsx, shared-2 h0 here), the only store the host reads.
import { SourceChatSideChat } from "./source-chat-side-chat.jsx";
import { chatSideChatStore, useChatSideChatOpen } from "./generated/chat-side-chat-v4/side-chat-store.mjs"; // 4.16336.0 shared-2 h0 (export Gn)
import { chatSideChatInheritedCount } from "./chat-side-chat-model.mjs";
import { t, tn } from "../electron/i18n/index.mjs";
import { sessionOutputFiles, mergeSessionOutputMatches } from './mention-output-model.mjs';
import { coreAssistant, coreCapabilities, coreForEngine, coreName, coreSupports, hasSignInOptions, registerCores } from "../electron/core-registry.mjs";
import { getAssistantName, getLocale, setAssistantName, subscribeAssistantName } from "../electron/i18n/index.mjs";
import { backendBanner, bannerFallbackModel, composerUsageNotice, mergeRateLimits, nextUsageResetAt, planUsageSummary, usageLimitReset } from "./usage-model.mjs";
import { SourceInlineUsageBand, SourceInlineWorkflowBand, SourceSessionNotices, sessionNotices, UNTRUSTED_FOLDER_NOTICE, workflowSizeName as workflowSizeTaskName, workflowSizeTitle } from "./source-session-notices.jsx";
// The windows' copies of the desktop's keptAwake / sleepInterruption records the Code bands read.
import { keptAwakeStore, sleepInterruptionStore } from "./kept-awake-model.mjs";
// W14-code r6 sleep lane: the original sleep / kept-awake bands (cf74bc599 wO / dO over c73f45bc3 k_) in the Code notice
// slots (cc43287c9 Ide: c227f4d5e cI / eI), and the transcript tail's session notice (c227f4d5e uY → c96d752d0 i9 GG).
import { SourceCodeNoticeRegion, SourceSessionBands, SourceTailSessionNotice, useInlineBandNotices, useInlineBandSink, useSessionBandsScopeStore, useTailSessionNotice } from "./source-sleep-notice.jsx";
import { SourceAutoReviews, autoReviewsFor } from "./source-auto-review.jsx";
import { deniedActionSummary, guardianDenialEvent } from "./auto-review-model.mjs";
import { shellModeActive, shellModeCommand, shellModeKind, shellOutputMessage } from "./shell-mode-model.mjs";
import { bashTurnRunGoing, withInterruptedPreviousNote } from "./shell-run-r4e-terminal.mjs";
import { hooksReviewSummary, hooksView } from "./hooks-model.mjs";
import { localizeBridgeText } from "./bridge-text-model.mjs";
import { AsyncQuestionsContext } from "./source-async-questions.jsx";
import { FindingsCardHost } from "./source-findings-card.jsx"; // R4e-findings
import { settledQuestionIds } from "./async-questions-model.mjs";
import { goalCommandRequest, goalCommandResult, goalNeedsReplaceConfirmation, nativeGoalCommand, nativeInitCommand, INIT_PROMPT } from "./goal-model.mjs";
import { paneKeyAction, paneKeyContext } from "./pane-keys-model.mjs";
import { useFocusRegionNavigation } from "./use-focus-regions.js";
import { WATCH_RECORD_COPY, useWatchRecord } from "./source-watch-record.jsx";
import { demonstrationDuration, demonstrationTitle } from "./watch-record-model.mjs";
import { isMacPlatform, macChordView } from "./pane-keys-model.mjs";
import { revealInFileManagerLabel } from "./file-manager-labels.mjs";
const MAC_KEYS = isMacPlatform();
// Windows build: <html data-platform="win32"> keeps the native window controls' corner free and drops the
// traffic lights' spacer (style.css); macOS keeps its titlebar as is.
const HOST_PLATFORM = typeof navigator !== "undefined" && /Win/i.test(navigator.platform || "") ? "win32" : "darwin";
if (typeof document !== "undefined") document.documentElement.dataset.platform = HOST_PLATFORM;
// The titlebar under the caption buttons is whichever header reaches the window's top-right corner (side panes are
// inset cards, 8px from the edge): the session toolbar, or a side pane's header (terminal, preview, files…) once a pane
// sits to its right, in any tile layout or split. That one header gets data-win-caption and ends before the buttons.
if (HOST_PLATFORM === "win32" && typeof window !== "undefined" && typeof MutationObserver !== "undefined") {
  const HEADERS = ".workspace-toolbar.st-toolbar, .source-pane-header";
  let queued = false;
  const mark = () => {
    queued = false;
    const width = document.documentElement.clientWidth;
    for (const header of document.querySelectorAll(HEADERS)) {
      const box = header.getBoundingClientRect();
      const corner = box.width > 0 && box.top < 40 && box.bottom > 0 && box.right >= width - 24;
      if (corner !== header.hasAttribute("data-win-caption")) header.toggleAttribute("data-win-caption", corner);
    }
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(mark); } };
  window.addEventListener("resize", schedule);
  const start = () => {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "data-tile-layout", "data-has-pane"] });
    schedule();
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
}
import { localMediaUrl } from './local-media-url.mjs';
const api = window.desktop;
// index.html ships data-mode="system" (the loaded CSS resolves it through
// prefers-color-scheme, which nativeTheme.themeSource drives). Before the first
// render the root gets the resolved light/dark from the preload's synchronous
// appearance value, so React never starts from a light frame.
const bootAppearance = initialAppearance(api?.appearance, matchMedia("(prefers-color-scheme: dark)").matches);
document.documentElement.dataset.mode = bootAppearance.mode;
// ion-dist/index.html cjk script: html[data-cjk-order] from the preferred system languages (else navigator.languages),
// so the loaded CSS orders the CJK fallbacks and gives --cds-font-system its CJK chain (B38).
applyCjkOrder(document.documentElement, { desktopLanguages: api?.appearance?.preferredLanguages, navigatorLanguages: navigator.languages, uiLocale: getLocale() });
document.documentElement.lang = getLocale();
// Per-session tile layout + file view (2.2553.1 panes store slices); one
// instance per renderer, persisted under localStorage "code-desktop-tiles".
// A session popout or pane window (B27) reads the saved layouts but keeps its own changes in memory: its layout belongs to
// that window, and writing would replace the main window's saved layouts with this window's older copy.
const tileStorage = (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })();
// Official Desktop chat/reply font boot writer (shared-48 zF/yY): default resolves to --cds-font-sans + data-reply-face="interface"
// before the first paint so Chinese replies never flash in Songti SC.
applyChatFontRoot(document.documentElement, tileStorage);
const tileStore = createTileLayoutStore({ storage: (SESSION_POPOUT_WINDOW || PANE_WINDOW) && tileStorage
  ? { getItem: (name) => tileStorage.getItem(name), setItem: () => {}, removeItem: () => {} } : tileStorage });
const EMPTY_TILE_ENTRY = emptySessionEntry();
// panes-03: 6.28899.6 cadf264af-DuKlJrMs.js#C names the "preview" pane "Browser" (E3oB+tM0Ou; 4.16 c4db265df Wt "Preview").
const PANE_NAMES = { files: t("Files"), changes: t("Changes"), plan: t("Plan"), tasks: t("Background tasks"), terminal: t("Terminal"), preview: t("Browser"), session: t("Side chat"), runs: t("Runs") };
const baseTileLayout = (entry) => (entry?.expandedTile ? entry.baseLayout : entry?.tileLayout) ?? null;
// The home page (no session) keeps its own Files pane over the chosen folder
// (local behavior; the official home route has no side panes).
const HOME_TILE_KEY = "home";
const focusedPaneKind = () => {
  const kind = document.activeElement?.closest?.("[data-tile-id]")?.dataset.tileId;
  return PANE_KINDS.includes(kind) ? kind : null;
};
// Menu bar events the renderer acts on (app-menu.cjs: File New Session / Open Folder… / Close Pane,
// View pane items, Go Previous/Next Session and Search…, Help Keyboard Shortcuts).
// B27 session popout (main.cjs openSessionPopout; cd377abb5 xi → c5638815a Je): this window shows one session (or, from
// File › New Window, a new-session draft that becomes that session's popout on its first send) without the sidebar or
// split view, its titlebar ending with Open in main window and Keep window on top. ⌘W closes a pane, then the window.
const SESSION_POPOUT = SESSION_POPOUT_WINDOW;
// B27 pane window (main.cjs openPopout for the Tasks, Terminal and Side chat panes; cd377abb5 Ci/_i): this window runs the
// session's App with that one pane — no sidebar, no titlebar, no composer — under the pane popout's own controls (Open
// in main window, Keep window on top). Its ⌘W closes the window, which docks the pane back; other commands belong to
// the window showing the session. PANE_WINDOW: { pane, sessionId, cwd } or null.
const NO_SIDEBAR = SESSION_POPOUT || !!PANE_WINDOW;
// w13-close-main-jsx-tests (E63 panel-live-05, B): the Cowork panel's gate answers. shared-78 vR
// "cowork_computer_use_side_panel_card" (yR/bR, AT's Vn) is answered on, as the Code rail's computer-use card already is
// (E49/E53); every other gate stays at the official default (off).
const COWORK_PANEL_GATES = Object.freeze({ cowork_computer_use_side_panel_card: true });
const MENU_COMMANDS = new Set(["new-session", "new-session-current", "open-folder", "open-file", "toggle-pane", "close-pane", "close-session", "reopen-closed", "open-shortcuts", "cycle-session", "open-search", "find-in-files", "select-area"]);
const call = (action, p) =>
  api
    ? api.call(action, p)
    : Promise.reject(new Error(t("Open OpenClaude Desktop to connect to DeepSeek.")));
const rpc = (method, params = {}) => call("rpc", { method, params }).then(rpcResult);
// Skills / Connectors / Plugins catalog shared by the settings pages and the
// composer Add menu (loaded on demand, refreshed by skills/changed and the
// MCP startup / OAuth notifications).
const customizeStore = createCustomizeStore({ call });
// W14-code r8 R8DC-03: the commit turn text and the commit disabled reasons (c219730b0 cc/lc) live once, in
// git-rail-model (COMMIT_TURN_TEXT, commitAction); the app itself never runs git commit.
const GIT_STATUS_RESPONDING_INTERVAL = 10000;
const GIT_STATUS_BLURRED_RESPONDING_INTERVAL = 30000;
const EMPTY_ITEMS = Object.freeze([]);
// git-status-card.js:4962-4977 xr: every Commit send failure is this danger toast.
const COMMIT_SEND_FAILED = t("Message couldn\u2019t be sent. Try again.");
// git-pr-slot.js:5834 im: a held snapshot of a revisited session is dropped after 6s.
const GIT_BAND_HOLD_MS = 6000;
// Worktree change signal for the Changes panel: only a real change in the
// tracked/untracked set (not a fresh poll object) re-reads the full diff. HEAD
// and the dirty flag are part of it: a commit leaves the branch diff unchanged
// but moves the uncommitted and commit scopes.
function gitChangeKey(status) {
  if (!status?.isRepo) return "";
  return JSON.stringify([status.cwd, status.diffBase, status.headSha, status.workingTreeDirty, status.hasChanges, status.added, status.removed, status.files, status.untrackedCount, status.binaryFiles,
    // stamp (git-status.cjs: the file's size and mtime): an edit that keeps the counts still re-reads the diff.
    (status.fileDetails || []).map((file) => [file.path, file.oldPath, file.indexStatus, file.worktreeStatus, file.untracked, file.binary, file.added, file.removed, file.stamp ?? null])]);
}
function sameGitStatus(previous, next) {
  return !!previous && !!next && JSON.stringify(previous) === JSON.stringify(next);
}
// SourceMenu placement of the composer environment and chrome menus: env pill and lH folder picker
// (cc43287c9 :20975-21060, :21753-21760) side top / align start; the hT branch list (cd2687f9f N) top /
// start / sideOffset 8; the titlebar folder chip (c360a9e1c Fp :6800-6806) bottom / start.
// (W14-code r8 css8-classic-context-row-dead, E95: the classic context row's Local environment pill and its "local" menu
// are gone with the row.)
const ENV_MENUS = Object.freeze({
  // R3-composer: the Home folder and environment chips now sit in the environment bar under the draft card, whose menus
  // open below it (2.42304.0 cc43287c9 A2 / U8 H6: popupSide "bottom", popupAlign "start").
  "home-folder": { side: "bottom", align: "start", label: "Working directory" },
  "home-environment": { side: "bottom", align: "start", label: "Choose environment", className: "min-w-[260px]" },
  folder: { side: "bottom", align: "start", label: "Working directory" },
  "cloud-origin": { side: "bottom", align: "start", label: "Cloud", className: "!min-w-[200px]" },
  "cloud-repo": { side: "bottom", align: "start", label: "Cloud environment" },
});
// side: 0 is the window's primary App (sidebar, Settings, window-wide dialogs); i > 0 is an extra split pane
// (source-split-view.jsx), which opens `initialSession` (or a new session) once it is ready.
// Terminal focus requests are unique in this window: every SourceTerminalPane (both split sides) shares the last one
// it took (source-terminal-pane.jsx handledFocusRequest), so a per-App counter would collide between the sides.
let terminalFocusRequests = 0;
const nextTerminalFocusRequest = () => ++terminalFocusRequests;
// Shared runtime core reference synced when boot.core resolves so secondary Split View panes immediately know whether
// remoteAgents (Antigravity Cloud) is enabled before their own init() completes.
let latestRuntimeCore = null;
// Frozen singleton for awaiting Cloud rows so frame-sidebar-nav-host.jsx sameSessionRecord Object.is checks stay stable.
const CLOUD_PENDING_PERMISSIONS = Object.freeze([Object.freeze({ requestId: "cloud-prompt" })]);
const CLOUD_SLASH_COMMANDS = new Set(["/projects", "/resume", "/model", "/effort", "/permissions"]);
const TERMINAL_FOCUS_SELECTOR = '[data-tile-id="terminal"], [data-ccd-terminal], .xterm';
const CLOUD_TITLES_STORAGE_KEY = "openclaude-cloud-titles-v1";
const cloudTitleStore = (() => {
  const listeners = new Set();
  let snapshot = (() => {
    try {
      const raw = globalThis.localStorage?.getItem(CLOUD_TITLES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  })();
  const emit = (next) => {
    snapshot = next;
    try { globalThis.localStorage?.setItem(CLOUD_TITLES_STORAGE_KEY, JSON.stringify(snapshot)); } catch { /* ignore */ }
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    set(id, name) {
      if (!id) return;
      const clean = typeof name === "string" ? name.trim() : "";
      if (!clean) {
        if (!Object.prototype.hasOwnProperty.call(snapshot, id)) return;
        const next = { ...snapshot };
        delete next[id];
        emit(next);
        return;
      }
      if (snapshot[id] === clean) return;
      emit({ ...snapshot, [id]: clean });
    },
    remove(id) {
      if (!id || !Object.prototype.hasOwnProperty.call(snapshot, id)) return;
      const next = { ...snapshot };
      delete next[id];
      emit(next);
    },
  };
})();
function localizeCloudEnvironmentName(name) {
  const clean = typeof name === "string" ? name.trim() : "";
  if (!clean || clean === ANTIGRAVITY_CLOUD_DEFAULT_LABEL) return t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  return clean;
}
function cloudSessionTitle(cs, titles) {
  if (!cs) return t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  const custom = titles?.[cs.id];
  if (typeof custom === "string" && custom.trim()) return custom.trim();
  if (typeof cs.conversationTitle === "string" && cs.conversationTitle.trim()) return cs.conversationTitle.trim();
  return localizeCloudEnvironmentName(cs.title || cs.environmentName || ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
}
function cloudGitHubUrl(slug, branch = "") {
  const parts = String(slug || "").split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const base = `https://github.com/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`;
  if (!branch) return base;
  return `${base}/tree/${String(branch).split("/").map(encodeURIComponent).join("/")}`;
}
function normalizeCloudContextUsage(usage, rawContextWindow) {
  const cw = rawContextWindow && typeof rawContextWindow === "object" ? rawContextWindow : null;
  const pct = Number.isFinite(cw?.used_percentage)
    ? cw.used_percentage
    : Number.isFinite(usage?.usedPercentage)
      ? usage.usedPercentage
      : null;
  if (usage && usage.last?.totalTokens > 0) return usage;
  if (Number.isFinite(pct) && pct > 0) {
    const modelContextWindow = (usage?.modelContextWindow > 0 ? usage.modelContextWindow : 0)
      || (cw?.context_window_size > 0 ? cw.context_window_size : 0)
      || 1048576;
    const synthesizedTotal = Math.round((pct / 100) * modelContextWindow);
    return {
      ...(usage || {}),
      modelContextWindow,
      usedPercentage: pct,
      last: {
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningOutputTokens: 0,
        ...(usage?.last || {}),
        totalTokens: synthesizedTotal,
      },
    };
  }
  return usage ?? null;
}
// How long a finished session action's status strip stays (main.jsx operationTimers).
const OPERATION_DONE_MS = 5000;
// caec4a2d4 `Xn = 400`: the delay before Code's 'Forking session…' info toast (forkingToast).
const FORK_TOAST_DELAY_MS = 400;
const INITIAL_CORE_SWITCH = takeCoreSwitchTransition(globalThis.sessionStorage);

function App({ side = 0, initialSession = null }) {
  const [state, dispatch] = useReducer(reduce, emptyState);
  // Split view: only the focused side takes window keys and menu commands; the window's split store routes the
  // sidebar, notifications and View › Split View to the right side (source-split-view.jsx, split-view-store.mjs).
  const splitView = useSplitSides(), splitActive = !splitView.open || splitView.active === side;
  const splitActiveRef = useRef(splitActive);
  splitActiveRef.current = splitActive;
  // Composer drafts are stored per session; the new-session page's draft is per side, so a split with the new-session
  // page on both sides never writes one side's unsent text over the other's.
  const [mode, setModeState] = useState('code');
  const [artifactPreviewOpen, setArtifactPreviewOpen] = useState(false);
  const [surfaceActivity, setSurfaceActivity] = useState({});
  // U-05 (shared-6 Cg): under 768px the session body's side panels overlay the conversation; the toggle opens the overlay.
  const sessionBody = useNarrowSessionBody();
  const modeRef = useRef('code'), surfaceNavigation = useRef(0), surfaceFolders = useRef({});
  const setMode = value => { modeRef.current = value; setModeState(value); };
  const [projectDraftId, setProjectDraftId] = useState(null);
  const projectDraftRef = useRef(null);
  // w13-close-chat-projects-memory: shared-16 xf / c752b32f8 Es — a picker's create row opens the New project dialog with
  // the typed name; { sessionId } then moves that session into the new project, { draft: true } gives it to the draft.
  const [newProjectFor, setNewProjectFor] = useState(null);
  const homeKey = (surface, projectId) => surfaceDraftKey(surface, side) + (projectId ? `:project-${projectId}` : '');
  const homeDraftKey = homeKey(mode, projectDraftId);
  const draftKey = (sessionId, surface = modeRef.current, projectId = projectDraftRef.current) => (typeof sessionId === "string" && sessionId ? sessionDraftKey(sessionId) : homeKey(surface, projectId));
  // This side's workspace <main>: window-level key handlers find this side's composer chrome inside it, and
  // navigateRef / windowKeyRef reach this App's latest navigate and window keys from the split store.
  const mainRef = useRef(null), navigateRef = useRef(null), openSessionRef = useRef(null), windowKeyRef = useRef(null);
  const reconnectSeq = useRef(0), manualReconnectRef = useRef(false);
  const scope = () => mainRef.current ?? document;
  const [, refreshStopRequests] = useReducer(value => value + 1, 0);
  const stopRequests = useRef(null), stopLive = useRef(null);
  if (!stopRequests.current) stopRequests.current = createStopRequestTracker(refreshStopRequests);
  const approvalRuntime = useRef(null);
  if (!approvalRuntime.current) approvalRuntime.current = createApprovalDraftRuntime();
  useLayoutEffect(() => {
    approvalRuntime.current.reconcile(state.approvals);
  }, [state.approvals]);
  useEffect(() => () => approvalRuntime.current.dispose(), []);
  // The sessions using the computer (main.cjs computer-use-in-use, electron/computer-use/in-use.cjs): the docked strip.
  const [computerUseSessions, setComputerUseSessions] = useState([]);
  const [boot, setBootState] = useState(null),
    bootRef = useRef(null),
    [sessions, setSessionsState] = useState([]),
    // True once init has read the session list (official Kk/$i: the home
    // placeholder and the remembered shape follow the session query, not boot).
    [sessionsLoaded, setSessionsLoaded] = useState(false),
    sessionsLoadedRef = useRef(false),
    sessionsOptimisticRef = useRef(false),
    initInFlightRef = useRef(false),
    // Session ids whose thread/unarchive is in flight (ce4f4374c Ae isUnarchiving → "Unarchiving…").
    [unarchiving, setUnarchiving] = useState(() => new Set()),
    // The core whose sessions the list holds (coreEngine of the boot loadSessions read): a reconnect onto another core reloads it.
    sessionsCoreRef = useRef(null),
    // Remembered ids loadSessions kept out of the list: {otherEngine, missing}
    // counts (session-engine-model partitionSessions) for the sidebar notice.
    [hiddenSessions, setHiddenSessions] = useState(null),
    [current, setCurrent] = useState(null),
    [cwd, setCwd] = useState(""),
    [draft, setDraft] = useState(""),
    // Composer attachment entries (composer-attachments-model): images become
    // localImage parts, other files become real Codex mention references.
    [attachments, setAttachments] = useState([]),
    // "@" mentions inserted through the dropdown: {path (relative), name}.
    [mentions, setMentions] = useState([]),
    // Real Codex queue for the open session (thread/queue/list snapshot).
    [queue, setQueue] = useState(() => emptyQueue(null)),
    // The queued entry 'Send now' is promoting into the running turn (one at a time: the bar's steerBusy lock).
    [queueSteering, setQueueSteering] = useState(null),
    [additionalFolders, setAdditionalFolders] = useState([]),
    [sending, setSending] = useState(false),
    [error, setErrorText] = useState(""),
    [model, setModel] = useState(""),
    [effort, setEffort] = useState("medium"),
    // The "ultracode" keyword in the draft: alt+w ignores it for this prompt (Claude Code's chat:workflowKeywordToggle).
    [keywordIgnored, setKeywordIgnored] = useState(false),
    [theme, setTheme] = useState(bootAppearance.theme),
    [collapsed, setCollapsed] = useState(false),
    [search, setSearch] = useState(""),
    [showSearch, setShowSearch] = useState(false),
    // Inline file-reference chips in user bubbles open the Files pane at a
    // path/line (2.2553.1 gy -> pane open); each click is a fresh request.
    [fileRequest, setFileRequest] = useState(null),
    // A Language change reloads the window with Settings › Preferences open again (source-settings.jsx REOPEN_SETTINGS).
    [splitTip, setSplitTip] = useState(null),
    [settings, setSettingsState] = useState(() => { if (side !== 0) return false; try { const page = globalThis.sessionStorage?.getItem("code-desktop:reopen-settings"); if (page) { globalThis.sessionStorage.removeItem("code-desktop:reopen-settings"); return page; } } catch { /* no storage */ } return false; }),
    [localPreferences, setLocalPreferences] = useState({}),
    // Per-session transcript view overrides (official transcriptModeBySession,
    // newest-last, capped at 100); undefined means "follow the default".
    [sessionViews, setSessionViews] = useState(() => readSessionViews(localStorage)),
    [speed, setSpeed] = useState(STANDARD_SPEED),
    [fastSaving, setFastSaving] = useState(false),
    [whatsNew, setWhatsNew] = useState(false),
    [languagePicker, setLanguagePicker] = useState(false),
    // /btw side chat (source-side-chat.jsx): open, and a question /btw passed to ask on open.
    [sideChat, setSideChat] = useState({ open: false, pending: null }),
    // The running core's own slash commands (capabilities.coreCommands: codeDesktop/commands/list rows).
    [coreCommands, setCoreCommands] = useState([]),
    // titlebar-release-notes.js:5063 P `[a,o]`: last client version whose notes
    // were opened, read once from localStorage (throws/empty read as "").
    [whatsNewSeen, setWhatsNewSeen] = useState(() => readSeenVersion((() => { try { return globalThis.localStorage ?? null; } catch { return null; } })())),
    [actionDialog, setActionDialog] = useState(null),
    [localCommandRows,setLocalCommandRows]=useState({}),
    [workflowRuns,setWorkflowRuns]=useState([]), [workflowLaunch,setWorkflowLaunch]=useState(null),
    // W14-code composer-03: cc43287c9's spawn notice (`[Rd,zd]=$m(i,x_e)`, Yn): {text, action?: {command}, cause?, scope}.
    [spawnNotice,setSpawnNotice]=useState(null),
    [loading, setLoading] = useState(false),
    // Last failed history load {id, message} (xu kind; approval-entry-current.js:4211-4217).
    [loadError, setLoadError] = useState(null),
    // R3b-transcript cov2-05: the session whose history the core reported unavailable (loadThreadHistory `unavailable`).
    [historyUnavailable, setHistoryUnavailable] = useState(null),
    // W14-code transcript-rest TM-12: the session whose history loaded only in part (c96d752d0 i9 "truncated").
    [historyTruncated, setHistoryTruncated] = useState(null),
    // Session whose turn/start was sent: T.starting (approval-entry-current.js:4222)
    // until its first row arrives; the reply lands before turn/started.
    [turnRequested, setTurnRequested] = useState(null),
    // The optimistic user messages per thread, in send order (pending-send-model.mjs): shown from Send until the core
    // echoes them, or kept as 'Not delivered' with Retry / Discard when turn/start is refused.
    [pendingSends, setPendingSends] = useState({}),
    // Messages steered into a running turn (turn/steer) that the transcript doesn't show yet, per thread: Codex lists
    // them above its composer until the model takes them (tui pending_input_preview.rs), and an interrupted turn hands
    // them back (input_restore.rs: the server discards pending input on interrupt).
    [pendingSteers, setPendingSteers] = useState({}),
    // Claude Code mid-turn quick replies ("asides" — 19.39161.1): immediate conversational answers while work runs.
    [sessionAsides, setSessionAsides] = useState(() => readStoredAsides(typeof window !== "undefined" ? window.localStorage : null)),
    [promptSuggestions, setPromptSuggestions] = useState({}),
    // Plan → implement handoff (planHandoff below): threadId → the plan turn the user answered, and whether
    // "Implement" is starting its turn.
    [planHandoffAnswered, setPlanHandoffAnswered] = useState({}),
    [planHandoffBusy, setPlanHandoffBusy] = useState(false),
    [history, setHistory] = useState([null]),
    [historyAt, setHistoryAt] = useState(0),
    [rename, setRename] = useState(null),
    // c593f7513 wm onRenameStart: the title bar's header menu Rename starts the inline title edit ({ id, token }).
    [titleRenameRequest, setTitleRenameRequest] = useState(null),
    [menu, setMenu] = useState(null),
    // Add › Tools (prefs/tool-profiles.mjs): the core's tool list, and the New draft's turned-off tools
    // (undefined = the default profile's).
    [toolsCatalog, setToolsCatalog] = useState(null),
    // First-run setup (source-onboarding.jsx): null, or the step it opens on ('welcome' | 'connect').
    [onboarding, setOnboarding] = useState(null),
    [draftTools, setDraftTools] = useState(undefined),
    [section, setSection] = useState("new"),
    [sessionsPageSurface, setSessionsPageSurface] = useState("code"),
    [routineSelection, setRoutineSelection] = useState(null),
    [sidebarWidth, setSidebarWidth] = useState(288),
    [fullScreen, setFullScreen] = useState(false),
    // Main window zoom factor (index.chunk-ChZ67Jhw.js dispatchZoomFactorChanged).
    [zoomFactor, setZoomFactor] = useState(1),
    // shared-2 sidebarFloor (Km.MIN until SourceSidebar measures its chrome).
    [sidebarFloor, setSidebarFloor] = useState(SIDEBAR_WIDTH.MIN),
    [displayName, setDisplayName] = useState(""),
    [clearedFrom, setClearedFrom] = useState({}),
    [undoingClearId, setUndoingClearId] = useState(null),
    // Home stats card (official $O): undefined while the stats are pending (the
    // hold skeleton), null when the main process could not read them (no card),
    // else the original getCodeStats object (main.cjs 'stats').
    [statsSnapshot, setStatsSnapshotState] = useState(undefined),
    // The core's last account/rateLimits/read (Codex plan limits, credits, resets) with its account/rateLimits/updated
    // merges, for the composer's usage ring and popover; cleared when the connection or account changes.
    [planLimits, setPlanLimits] = useState(null),
    [sidebarPreferences, setSidebarPreferences] = useState({}),
    [sessionMetadata, setSessionMetadataState] = useState({}),
    [homeIdeaPreview, setHomeIdeaPreview] = useState(undefined),
    // Codex's built-in Pinned section id (sidebar snapshot), so a chat pinned in the Codex app reads as pinned here.
    [codexPinnedSection, setCodexPinnedSection] = useState(null),
    [customGroups, setCustomGroups] = useState([]),
    // R2-sections (sidebar-sections-store): the Code sidebar's sections (config.sidebarSections, main.cjs sidebar-state).
    [sidebarSections, setSidebarSections] = useState([]),
    [pinnedOrder, setPinnedOrder] = useState([]),
    // Fidelity F08: persisted Folder/Custom section order (main.cjs sidebar-state "project-order"),
    // cwd -> repo identity for the Folder grouping (main.cjs "repo-identities"), and the collapsed
    // sidebar's hover peek (shared-2 store hovering/peeked; the drawer is placed by the loaded [data-collapsed] rules).
    [projectOrder, setProjectOrder] = useState([]),
    [repoIdentities, setRepoIdentities] = useState({}),
    [peek, setPeek] = useState({ hovering: false, peeked: false }),
    [confirmDelete, setConfirmDelete] = useState(null),
    // shared-19 cK/yK → SK: archive / bulk-delete confirms of dirty worktrees wait in a queue, SK shows its head.
    [worktreeQueue, setWorktreeQueue] = useState([]),
    // Code › env pill › Local › settings: the "Edit local environment" dialog (c3f9f1667 Ae, cc43287c9 ZY uF).
    [localEnvOpen, setLocalEnvOpen] = useState(false),
    [permission, setPermission] = useState("auto"),
    // init() finished (or failed): until then `permission` is the placeholder default, not the saved mode.
    [initSettled, setInitSettled] = useState(false),
    [worktree, setWorktree] = useState(false),
    [workspaceInfo, setWorkspaceInfo] = useState(null),
    [gitStatus, setGitStatus] = useState(null),
    // B08: the open checkout's PR through the local gh (main.cjs workspace-pull-request), keyed `${cwd}\0${branch}`;
    // the split button's remembered create mode (ca80fca8d SB 'epitaxy-pr-create-mode'); the session whose Create PR
    // turn is starting (cd5a31703 prBusy 'Creating PR…').
    [prLookup, setPrLookup] = useState(null),
    [prCreateMode, setPrCreateModeState] = useState(() => { try { return readPrCreateMode(globalThis.localStorage); } catch { return "create"; } }),
    [prCreating, setPrCreating] = useState(null),
    [gitDiff, setGitDiff] = useState(null),
    [gitStatusError, setGitStatusError] = useState(""),
    [gitDiffError, setGitDiffError] = useState(""),
    // F12: no commit-mode Dismiss (git-status-card 4666-4669, 5180-5181: dismiss needs a forge "no PR" answer).
    // Band hold (git-pr-slot.js:5861-5990 cm): the expired-hold session id, see bandHold below.
    [gitHoldExpired, setGitHoldExpired] = useState(null),
    [gitRefresh, setGitRefresh] = useState(0),
    // "Refresh" in the Changes settings menu (fh diff-refresh, panes-tile-current.js
    // :3715-3730 -> sl re-fetch) re-reads the diff even when the change key is unchanged.
    [diffRefresh, setDiffRefresh] = useState(0);
  // Every banner reason loses Electron's "Error invoking remote method 'desktop:call': Error:" transport wrapper
  // (cleanErrorReason) here, once, so no caught desktop:call rejection shows it.
  const setError = useCallback((value) => setErrorText(typeof value === "string" ? cleanErrorReason(value) : value), []);
  // bugcheck-1206 #1-#3: openSession picks a session's surface (Chat / Cowork / Code) from its metadata in the same tick a
  // caller writes it (Chat Retry / Edit: chat-branches onChange then navigate) or from an earlier render's closure (init →
  // restoreWindowLayout after a reload, in a session popout or a split side). Every write goes through this setter, which
  // keeps sessionMetadataRef current synchronously, and openSession reads the ref.
  const sessionMetadataRef = useRef(sessionMetadata);
  const setSessionMetadata = useCallback((next) => {
    sessionMetadataRef.current = typeof next === "function" ? next(sessionMetadataRef.current) : next;
    setSessionMetadataState(sessionMetadataRef.current);
  }, []);
  const statsSnapshotJsonRef = useRef(undefined);
  const setStatsSnapshot = useCallback((next) => {
    setStatsSnapshotState((previous) => {
      const value = typeof next === "function" ? next(previous) : next;
      if (Object.is(previous, value)) return previous;
      let serialized;
      if (value && typeof value === "object") {
        try { serialized = JSON.stringify(value); } catch { serialized = undefined; }
      }
      if (serialized !== undefined && previous && typeof previous === "object" && serialized === statsSnapshotJsonRef.current) return previous;
      statsSnapshotJsonRef.current = serialized;
      return value;
    });
  }, []);
  const [activeCloudSessionId, setActiveCloudSessionId] = useState(() => (
    typeof initialSession === "string" && initialSession.startsWith("cloud:") ? initialSession.slice(6) : null
  ));
  const activeCloudSessionIdRef = useRef(activeCloudSessionId);
  activeCloudSessionIdRef.current = activeCloudSessionId;
  const expandedTileRef = useRef(null);
  // Settings is window-wide: the secondary split side opens it in the primary side's App.
  const setSettings = side === 0 ? setSettingsState : (value) => { if (!splitStore.toPrimary("settings", value)) setSettingsState(value); };
  useEffect(() => splitStore.register(side, {
    navigate: (id) => navigateRef.current?.(id),
    focus: () => requestAnimationFrame(() => {
      if (cloudViewActiveRef.current) {
        if (expandedTileRef.current === "terminal") {
          const termInput = scope().querySelector(".acv-xterm-mount textarea.xterm-helper-textarea");
          if (termInput instanceof HTMLElement) { termInput.focus(); return; }
        }
        if (cloudTextarea.current) { cloudTextarea.current.focus(); return; }
      }
      textarea.current?.focus();
    }),
    ...(side === 0 ? { settings: (value) => { setMenu(null); setSettingsState(value); }, windowKey: (command) => windowKeyRef.current?.(command) } : {}),
  }), []);
  const switchHistory = useRef([]);
  const diffRefreshRequested = useRef(false);
  // With the opt-in on, the connected core's requirements (configRequirements/read) can still refuse
  // danger-full-access: a remembered or carried Bypass then reads as Auto there (main would reject every Bypass
  // turn anyway) and the Mode menu shows the managed refusal instead of the Bypass row.
  const bypassOptIn = boot?.config?.allowBypassPermissions === true;
  const [bypassRefusal, setBypassRefusal] = useState(null);
  const bypassRefusalRef = useRef(null);
  bypassRefusalRef.current = bypassRefusal;
  useEffect(() => {
    if (!bypassOptIn || !boot?.connected) { setBypassRefusal(null); return; }
    let live = true;
    rpc("configRequirements/read").then((value) => { const availability = requirementsBypass(value); if (live) setBypassRefusal(availability.allowed === false ? availability : null); },
      () => { if (live) setBypassRefusal(null); });
    return () => { live = false; };
  }, [bypassOptIn, boot?.connected, state.approvalConnectionId, state.approvalConnectionEpoch]);
  // composer-14 (c227f4d5e JI, c8eb45883 d): the opening's own pick, else its folder's pick, else Settings' default
  // (`permission`); a Mode-menu pick never saves the default (permission-mode-resolution.mjs).
  const permissionLayers = usePermissionModeLayers({ globalPref: permission, settled: initSettled, sessionId: current, surface: mode, bypassOptIn,
    folder: permissionFolderKey({ sessionId: current, originCwd: sessionMetadata[current]?.originCwd, sessionCwd: sessions.find(s => s.id === current)?.cwd, draftCwd: cwd }) });
  const bypassMode = useBypassPermission({permission, enabled: bypassOptIn && !bypassRefusal, mode,
    sessionKey: current, cwd, connectionKey: JSON.stringify([boot?.connected, state.approvalConnectionId, state.approvalConnectionEpoch]),
    // composer-05 (R4i-small SM2): Bypass confirmed mid-turn on a core without live permissions is kept until the turn ends.
    running: !!state.active[current], livePermissions: boot?.core?.capabilities?.livePermissions === true, connected: !!boot?.connected,
    activeSessions: state.active, onKept: (message) => { if (toasts) toasts.add(message, { variant: "neutral" }); },
    liveConfig: () => bootRef.current?.config ? { enabled: bootRef.current.config.allowBypassPermissions === true && !bypassRefusalRef.current, globalPref: savedPermission(bootRef.current.config) } : null,
    layers: permissionLayers, onChange: (value, how) => permissionLayers.pick(value, how)});
  const effectivePermission = bypassMode.permission;
  // V3-W14-approvals (appr-05): the tool card's "Allow and switch to Auto" (cc43287c9 _4 over c227f4d5e's
  // liveAutoSwitchOffered: an open local session, Ask or Accept edits, Auto among the modes, settled). Its
  // allowAndSwitchToAuto is guardPermissionMode("auto", …): the Auto confirmation unless already consented, then
  // commitPermissionMode("auto", "approval_card") (bypassMode.adopt, never the folder's pick); done(confirmed) after.
  const autoSwitchDone = useRef(null);
  const autoSwitch = mode === "code" && !!current && !!boot?.connected && (effectivePermission === "ask" || effectivePermission === "acceptEdits")
    ? { fromMode: effectivePermission, allowAndSwitchToAuto: (done) => {
        if (autoConsented()) { bypassMode.adopt("auto"); done(true); return; }
        autoSwitchDone.current = done; bypassMode.select("auto");
      } } : null;
  // The open session's own model and effort ({id, model, effort}): picked in it (sessionMetadata model/effort), else the
  // ones its core reports on resume. Settings and Home keep the default for new sessions; a saved preference never
  // replaces the open session's (applyConfirmedPreferences).
  const sessionModel = useRef(null);
  // The Ultracode switch on Home (6.28899.6 c4710d990 $d: Home keeps it in memory, Ad[null], never in the draft); a
  // session keeps its own in its metadata (sessionMetadata[id].ultracode, as Claude's sessionSettings.ultracode).
  const [homeUltracode, setHomeUltracode] = useState(false);
  // Bypass carried by a user core switch (main.cjs bypassCarry, bound to this connection only): it applies once, and
  // only to the scope it was confirmed for (carryApplies: that session, or a draft in that folder); any other scope
  // drops it. Either way main forgets it, so a later reload of the window starts from the saved default again.
  // Subscribe to hot in-place assistant name updates so switching agent cores re-renders copy without reloading.
  const liveAssistantName = useSyncExternalStore(subscribeAssistantName, getAssistantName, getAssistantName);
  // sidebar-1: the official Code nav's custom sections (frame store), for the session menu its rows open (menu.nav).
  const navSectionGroups = useNavSections();
  void liveAssistantName;
  const pendingSwitchRef = useRef(null), warmedCoresRef = useRef(new Map()), deferredSessionsTimer = useRef(null), prewarmContextRef = useRef(null);
  useEffect(() => () => { if (deferredSessionsTimer.current) clearTimeout(deferredSessionsTimer.current); }, []);
  const warmCore = useCallback((id) => {
    if (typeof id !== "string" || !id || id === sessionsCoreRef.current) return;
    const last = warmedCoresRef.current.get(id) ?? 0;
    if (Date.now() - last < 10000) return;
    warmedCoresRef.current.set(id, Date.now());
    void call("cores", { op: "warm", id, ...(prewarmContextRef.current ?? {}) }).catch(() => {});
  }, []);
  const carriedBypass = useRef(null), coreSwitchReload = useRef(false); // see switchCore
  const [coreSwitch, setCoreSwitch] = useState(() => (side === 0 && INITIAL_CORE_SWITCH ? { ...INITIAL_CORE_SWITCH, phase: "settling" } : null));
  // Dissolve the post-reload core switch veil once init() and the session list have settled (with a safety fallback).
  useEffect(() => {
    if (coreSwitch?.phase !== "settling") return undefined;
    if (initSettled && (sessionsLoaded || !boot?.connected)) {
      const raf = requestAnimationFrame(() => setCoreSwitch((curr) => (curr?.phase === "settling" ? { ...curr, phase: "leaving" } : curr)));
      return () => cancelAnimationFrame(raf);
    }
    const safety = setTimeout(() => setCoreSwitch((curr) => (curr?.phase === "settling" ? { ...curr, phase: "leaving" } : curr)), 6000);
    return () => clearTimeout(safety);
  }, [coreSwitch?.phase, initSettled, sessionsLoaded, boot?.connected]);
  useEffect(() => {
    if (coreSwitch?.phase !== "leaving") return undefined;
    const timer = setTimeout(() => setCoreSwitch((curr) => (curr?.phase === "leaving" ? null : curr)), CORE_SWITCH_EXIT_MS);
    return () => clearTimeout(timer);
  }, [coreSwitch?.phase]);
  useEffect(() => {
    const carry = boot?.bypassCarry, id = carry?.connectionId;
    if (!boot?.connected || !id || id !== state.approvalConnectionId || carriedBypass.current === id || coreSwitchReload.current || !bypassMode.available) return;
    if (carryApplies(carry, { current, cwd }) && !bypassMode.carry()) return;
    carriedBypass.current = id;
    call("bypass-carry-clear").catch(() => {});
  }, [boot?.bypassCarry?.connectionId, boot?.connected, state.approvalConnectionId, state.approvalConnectionEpoch, bypassMode.available, current, cwd]);
  // The last mode chosen other than Plan: an approved DeepSeek plan continues with it.
  const afterPlan = useRef("auto");
  if (effectivePermission !== "plan") afterPlan.current = effectivePermission;
  // The ⌥⌘ session chords (shortcuts-dialog-model.mjs), from the mount-time key listener.
  const sessionChordRef = useRef(null);
  // An agent-made mode change (codeDesktop/thread/mode), from the mount-time event listener.
  const agentModeRef = useRef(null);
  agentModeRef.current = (value) => { if (value === "plan" && effectivePermission !== "plan" && mode === "code") bypassMode.select("plan"); };
  const actionLock = useRef(new Set());
  const clearingRef = useRef(null);
  // Latest collapsed value and guarded toggle for the mount-time desktop event
  // listener (View > Hide/Show Sidebar arrives as {kind:"toggle-sidebar"}).
  const collapsedRef = useRef(false), toggleSidebarRef = useRef(null);
  // Narrow viewport (sidebar-width-model.mjs narrowViewportQuery = shared-2 Ym over the rendered width;
  // sidebar-main.js:15367-15372 d = Se(sl(r)) -> setIsNarrowViewport), re-subscribed when the width
  // changes. While it matches the frame is collapsed (shared-2 Dg) to the 'Show sidebar' trigger and the
  // peek card, without writing preferences.sidebarCollapsed; widening restores the stored state.
  const narrowQuery = narrowViewportQuery(effectiveSidebarWidth(sidebarWidth, sidebarFloor));
  const [narrowMedia, setNarrowViewport] = useState(() => typeof window.matchMedia === "function" && window.matchMedia(narrowQuery).matches);
  // Full control docks this window as the side panel (main.cjs computer-use-dock-state; official onCuDockStateChanged →
  // shared-52 setIsCuDocked): while docked the frame is laid out as a narrow viewport (shared-52 Bm: isCuDocked ||
  // isNarrowViewport), at once, before the window has finished shrinking.
  const [cuDocked, setCuDocked] = useState(false);
  // g10 (user decision 12-11, departs from 4.16336.0): while this session's open panes need more than the window leaves
  // beside the docked sidebar, the frame folds as on a narrow viewport (no preferences.sidebarCollapsed write) and docks
  // again when they close or the window widens (pane-sidebar-squeeze.mjs). Worked out during render, in the same commit
  // as the layout change: an effect would first commit the closed pane beside a still-folded sidebar, and the session
  // rail (rail-layout Yx) would take that wide transient row as room to dock and never measure again.
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const sync = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  const localSqueezeLayout = useSyncExternalStore(tileStore.subscribe, () => tileStore.getState().sessions[current ?? HOME_TILE_KEY]?.tileLayout ?? null);
  const cloudSqueezeLayout = useSyncExternalStore(tileStore.subscribe, () => tileStore.getState().sessions[activeCloudSessionId ? `cloud:${activeCloudSessionId}` : HOME_TILE_KEY]?.tileLayout ?? null);
  const squeezeLayout = (!current && mode === "code" && section === "new" && activeCloudSessionId) ? cloudSqueezeLayout : localSqueezeLayout;
  const paneSqueeze = side === 0 && !NO_SIDEBAR && !PANE_WINDOW && paneSqueezesSidebar({ layout: squeezeLayout, config: lineTileConfig(),
    windowWidth, sidebarWidth: effectiveSidebarWidth(sidebarWidth, sidebarFloor) });
  const narrowViewport = narrowMedia || cuDocked || paneSqueeze;
  const narrowRef = useRef(narrowViewport);
  narrowRef.current = narrowViewport;
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(narrowQuery), sync = () => setNarrowViewport(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [narrowQuery]);
  // The secondary split side has no sidebar of its own, so it never draws the collapsed-sidebar chrome.
  // A session popout (B27) has no sidebar: its chrome is laid out as collapsed (the traffic lights' spacer) without the
  // Show sidebar trigger.
  const effectiveCollapsed = side === 0 && (NO_SIDEBAR || collapsed || narrowViewport);
  // Reopen Closed Session (closed-session-model.mjs, shared-19 Wh): ids closed with ⌘W / File > Close Session.
  const [closedSessions, setClosedSessions] = useState([]);
  // B27 session popout header (shared-18 mx/hx, yx): Keep window on top, read from main as the window loads (a pinned
  // popout restored at launch shows the pin pressed), and Open in main window (main.cjs session-popout-dock: the full
  // window focused last shows this session, or the new-session page for a draft, and this window closes).
  const [popoutPinned, setPopoutPinned] = useState(false);
  // A pane window (B27) reads the same from popout-state, with the side chat's conversation it took over (seed).
  const [paneWindowSeed, setPaneWindowSeed] = useState(undefined);
  useEffect(() => {
    if ((!SESSION_POPOUT && !PANE_WINDOW) || side !== 0 || !api) return undefined;
    let live = true;
    if (PANE_WINDOW) call("popout-state").then((value) => { if (!live) return; setPopoutPinned(value?.alwaysOnTop === true);
      // TR3 (c5638815a bt `v&&e.setSessionView(v)`): the /btw popout's tile shows the child it was popped out with.
      if (PANE_WINDOW.pane === "session") seedBtwPaneWindow(tileStore, PANE_WINDOW.sessionId, value?.sessionView);
      setPaneWindowSeed(value?.seed ?? null); }).catch(() => { if (live) setPaneWindowSeed(null); });
    else call("session-popout-state").then((value) => { if (live) setPopoutPinned(value?.alwaysOnTop === true); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const toggleSessionPopoutPin = () => { call("session-popout-pin", { value: !popoutPinned }).then((value) => setPopoutPinned(value === true)).catch((reason) => setError(reason.message)); };
  const dockSessionPopout = () => { call("session-popout-dock").catch((reason) => setError(reason.message)); };
  // The side chat window takes over the conversation it was opened with, and keeps main's copy current so the window's
  // close (whichever way) hands the latest one back (main.cjs popout-handback / popout-docked data).
  useEffect(() => {
    if (PANE_WINDOW?.pane !== "side-chat" || side !== 0 || paneWindowSeed === undefined) return undefined;
    const id = PANE_WINDOW.sessionId;
    if (paneWindowSeed) sideChatStore.importThread(id, paneWindowSeed);
    let timer = null, last = null;
    const push = () => {
      timer = null;
      const data = sideChatHandback(id);
      const key = data ? JSON.stringify(data) : null;
      if (!data || key === last) return;
      last = key;
      call("popout-handback", { data }).catch(() => {});
    };
    const off = sideChatStore.subscribe(() => { clearTimeout(timer); timer = setTimeout(push, 250); });
    // The window closing mid-answer cancels that request and hands the question back with what arrived so far.
    const leave = () => { if (abandonSideChatWindow(id)) { clearTimeout(timer); push(); } };
    window.addEventListener("pagehide", leave);
    return () => { off(); clearTimeout(timer); window.removeEventListener("pagehide", leave); };
  }, [paneWindowSeed]);
  // A streaming answer in this side chat window settles as interrupted and its request is cancelled (window close / dock).
  const abandonSideChatWindow = (id) => {
    const requestId = sideChatStore.abandon(id);
    if (requestId) void rpc("codeDesktop/sideQuestion/cancel", { requestId }).catch(() => {});
    return !!requestId;
  };
  // A window opened without the main window's conversation (no seed) hands nothing back until it has its own messages,
  // so an empty window never overwrites the main window's side chat.
  const sideChatHandback = (id) => {
    const data = sideChatStore.exportThread(id);
    return data && (paneWindowSeed || data.messages.length) ? data : null;
  };
  const togglePaneWindowPin = () => { call("popout-always-on-top", { value: !popoutPinned }).then((value) => setPopoutPinned(value === true)).catch((reason) => setError(reason.message)); };
  // Open in main window: the pane window closes and its pane opens again in the window that popped it out (main.cjs
  // popout-dock → popout-docked). The side chat hands its conversation back; its X closes the side chat instead.
  function dockPaneWindow({ close = false } = {}) {
    if (!PANE_WINDOW) return;
    if (PANE_WINDOW.pane === "side-chat") abandonSideChatWindow(PANE_WINDOW.sessionId);
    const data = PANE_WINDOW.pane === "side-chat" ? sideChatHandback(PANE_WINDOW.sessionId) : undefined;
    call("popout-dock", { sessionId: PANE_WINDOW.sessionId, pane: PANE_WINDOW.pane, ...(data ? { data } : {}), ...(close ? { close: true } : {}) }).catch((reason) => setError(reason.message));
  }
  // Go > Back/Forward arrive as {kind:"navigate", delta} (app-menu.cjs, Cyr).
  const travelShortcutRef = useRef(null);
  const paneShortcutRef = useRef(null);
  const attachRef = useRef(null);
  // 'Open in' editors installed on this Mac (main.cjs installed-editors), read once; [] until then or on failure.
  const [editors, setEditors] = useState([]);
  useEffect(() => {
    let live = true;
    call("installed-editors").then((list) => { if (live && Array.isArray(list)) setEditors(list.filter((entry) => entry && typeof entry.type === "string" && typeof entry.name === "string")); }, () => {});
    return () => { live = false; };
  }, []);
  // c856385e2 pn: a warning toast "Couldn’t open this in {editor}." (bJvNtDT5o+, editor = i.name); the reason only goes to
  // the log (messageForLogging "openInEditor did not open the path", withholdErrorText), also when it resolves falsy.
  const openInEditor = (target, type, line) => call("open-in-editor", { path: target, type, line }).then((opened) => { if (!opened) throw new Error("openInEditor did not open the path"); }).catch((e) => {
    console.warn("openInEditor did not open the path", e);
    const message = t("Couldn’t open this in {editor}.", { editor: editors.find((entry) => entry.type === type)?.name ?? type });
    if (toasts) toasts.add(message, { variant: "warning" }); else setError(message);
  });
  // ⌘⌥↑ / ⌘⌥↓: the transcript's previous or next user prompt (transcript-feed-nav.mjs promptJumpIndex) to the top.
  // W14-code r6 R6T-REG-02: each jump is a generation; a new one cancels the last one's landing (its scrollend listener and
  // 1s timer), and only the latest generation's landing releases the rows (c96d752d0 Aat keeps rows by holder, never
  // releases another's: an earlier jump's landing must not window the rows a later jump is still scrolling to).
  const promptJump = useRef({ generation: 0, cancel: null });
  const jumpToPrompt = (direction) => {
    promptJump.current.cancel?.();
    promptJump.current.cancel = null;
    jumpToPromptAt(direction, ++promptJump.current.generation);
  };
  const jumpToPromptAt = (direction, generation) => {
    if (generation !== promptJump.current.generation) return;
    // W14-code r4 ct-feed R4T-09: the Code feed list windows its rows; it mounts them all first (one frame) to search them.
    if (transcriptRef.current?.holdAllRows?.() === false) { requestAnimationFrame(() => requestAnimationFrame(() => jumpToPromptAt(direction, generation))); return; }
    // W14-code r7 R7T-REG-01: the scroller is the handle's viewport (both scrollers expose getViewport); in Aat's ooe
    // (c4a9ee384 Hp) the content sits in an inner column div, so its parentElement moves with the scroll.
    const content = transcriptRef.current?.getContent?.(), viewport = transcriptRef.current?.getViewport?.() ?? content?.parentElement;
    // W14-code r5 R5T-REG-03: once the jump lands (or finds nothing), the list windows its rows again, unless the find
    // bar still searches them (R6T-REG-02: or a later jump took over).
    const releaseRows = () => { if (generation === promptJump.current.generation && !findBarOpen()) transcriptRef.current?.releaseRows?.(); };
    if (!content || !viewport) { releaseRows(); return; }
    // U-ALL-FIX-1126 (transcript lane): a Chat prompt's UserMessage (cds-core Bd) sits inside its row (cc1aae219 sr, which
    // also holds the scheduled caption and element cards above it): the jump lands on the row, as the Code bubble's does.
    const prompts = [...new Set([...content.querySelectorAll('[data-cds="UserMessage"]')].map((element) => element.closest("[data-chat-user-row]") ?? element))].filter((element) => element.getClientRects().length > 0);
    const top = viewport.getBoundingClientRect().top;
    const index = promptJumpIndex(prompts.map((element) => element.getBoundingClientRect().top - top), direction);
    if (index < 0) { releaseRows(); return; }
    transcriptRef.current?.release?.();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    prompts[index].scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
    const article = prompts[index].closest("[data-feed-article]") ?? prompts[index];
    if (article.tabIndex >= 0) article.focus({ preventScroll: true });
    if (reduced) requestAnimationFrame(releaseRows);
    else {
      let timer = 0;
      const cancel = () => { clearTimeout(timer); viewport.removeEventListener("scrollend", landed); };
      const landed = () => { cancel(); if (promptJump.current.cancel === cancel) promptJump.current.cancel = null; releaseRows(); };
      viewport.addEventListener("scrollend", landed);
      timer = setTimeout(landed, 1000);
      promptJump.current.cancel = cancel;
    }
  };
  // W14-code r5 R5T-REG-03: the ⌘F find bar is open (SourceFindBar portals its role="search" root to the body while open).
  const findBarOpen = () => !!document.querySelector('[role="search"][data-find-provider-scope]');
  const fileTreeToggleRef = useRef(null);
  // R10 ⌘⇧Y on the Changes pane: its FilePane registers the Changed files column toggle here.
  const diffTreeToggleRef = useRef(null);
  // File / View / Go / Help menu commands for the renderer (app-menu.cjs) and Go > Search… / ⇧⌘K.
  const menuCommandRef = useRef(null), openSearchRef = useRef(null);
  // R3-sidebar2 (cov7-02): the 2.42304.0 shared-16 qp over the sidebar's session rows (session-cycle-model.mjs: tm over
  // the host list, im opens a row); persists across renders so a held modifier keeps its sequence. qp's `f` is Home
  // showing a new-session draft; ze() is layerOpen().
  const cycleAtHome = useRef(false);
  cycleAtHome.current = section === "new" && !current;
  const sessionCycler = useRef(null);
  if (!sessionCycler.current) sessionCycler.current = createSessionCycler({
    rows: () => sidebarCycleButtons(document),
    home: () => menuCommandRef.current?.({ kind: "new-session" }),
    atHome: () => cycleAtHome.current, mode: () => modeRef.current, blocked: () => layerOpen(),
  });
  const commitLock = useRef(false);
  const preferenceRevision = useRef(0);
  const transcriptRef = useRef(null),
    // R09: the ⌘F find bar (SourceFindBar), mounted outside the keyed transcript.
    findBarRef = useRef(null),
    textarea = useRef(null),
    cardComposerDraft = useRef(false),
    resumed = useRef(new Set()),
    startingSessionsRef = useRef(new Set()),
    // Sub-agent threads: thread/started {thread} whose Thread the app-server
    // classifies as a sub-agent (source {subAgent:...}, or parentThreadId for
    // an AgentControl spawn). Their turn/* and item/* still bucket under their
    // own threadId, but they must never become sidebar sessions.
    childThreads = useRef(new Set()),
    currentRef = useRef(null),
    // Displayed transcript rows of the last render (shownRows), read by
    // openSession's catch to pick the load-failure surface.
    shownRowCount = useRef({ id: null, count: 0 }),
    loadSeq = useRef(0),
    sessionsLoadSeq = useRef(0),
    sidebarRevision = useRef(0),
    // The session list as of the last update, readable in the SAME tick it was
    // written. openSession/ensureResumed pick the history route from the Thread
    // they know for the id; reading the `sessions` binding of the running
    // render misses a session created moments earlier (fork -> navigate, or the
    // first loadSessions of a reconnect followed by reopening the target), and
    // an unknown Thread would route a legacy thread down the paginated path.
    sessionsRef = useRef([]),
    observedPullRequests = useRef(new Map()),
    modelRef = useRef(model);
  modelRef.current = model;
  const [settledUnloadTick, setSettledUnloadTick] = useState(0);
  // Every Thread enters the list with its preview as the user wrote it (shownThread: no attachment note).
  // A pull request the core bound to a session (codeDesktop.pr: Qwen's PR binding) lights the sidebar's review glyph.
  // B08: a PR the band's GitHub CLI lookup found for a session's branch (observedPullRequests) gives the session its live
  // state (sidebar glyph, row menu Open PR, Action Center › Pull requests) for this app run.
  const withPullRequest = (thread) => {
    const seen = thread?.id ? observedPullRequests.current.get(thread.id) : null;
    if (seen) return thread.prInfo === seen && thread.prState === seen.state && thread.prLink === seen.url ? thread : { ...thread, prState: seen.state, prLink: seen.url, prInfo: seen };
    const pr = thread?.codeDesktop?.pr;
    return pr && (pr.url || pr.number) && !thread.prState ? { ...thread, prState: "open", prLink: typeof pr.url === "string" ? pr.url : null } : thread;
  };
  // A core names a session from its first message, which can carry the app's hidden <system-reminder> blocks (the
  // workflow size guideline on a core's own engine): the sidebar and window title show only what the user typed.
  const withoutReminders = (thread) => {
    if (!thread || typeof thread !== "object") return thread;
    const name = typeof thread.name === "string" && thread.name.includes("<system-reminder>") ? withoutSystemReminders(thread.name) : thread.name;
    const preview = typeof thread.preview === "string" && thread.preview.includes("<system-reminder>") ? withoutSystemReminders(thread.preview) : thread.preview;
    return name === thread.name && preview === thread.preview ? thread : { ...thread, name, preview };
  };
  const setBoot = useCallback((next) => {
    const resolved = typeof next === "function" ? next(bootRef.current) : next;
    bootRef.current = resolved;
    setBootState(resolved);
  }, []);
  function setSessions(next) {
    const list = typeof next === "function" ? next(sessionsRef.current) : next;
    const shown = Array.isArray(list) ? list.map(withoutReminders).map(shownThread).map(withPullRequest) : list;
    sessionsRef.current = Array.isArray(list) && shown.every((thread, index) => thread === list[index]) ? list : shown;
    setSessionsState(sessionsRef.current);
  }
  const knownThread = (id) => sessionsRef.current.find((thread) => thread.id === id);
  const items = state.items[current] || EMPTY_ITEMS,
    running = !!state.active[current];
  // w12c-wiring (w12b-composer §7.1; cc43287c9 Jfe `{entries:p,exiting:f,onExited:d}`): the queued band keeps the last
  // entry while it exits once that entry has landed in the transcript (PM), then unmounts on its animation end.
  const queueBand = useQueuedBandExit(current && queue.threadId === current ? queue.entries : [], current, (entry) => queuedEntryLanded(entry, items));
  // cc70f2bdf Ko h / git-chips M I: `Ke(u, text).then(e => e === "written" && addSuccess(message))`;
  // a rejected write raises no success toast and keeps the app error path.
  const toasts = useSourceToasts();
  // cc43287c9 xye `Je = !be && pe ? pe : null, Ye = Zre(Je)` (be = isTranscriptPending, pe = the session id), Ye on the
  // column holding the bands and the composer: two frames after a loaded session's column mounts it carries
  // data-band-enter, so a band that appears later (archived note, queued messages) enters by shared-styles'
  // `.epitaxy-root [data-band-enter] .epitaxy-band-enter`; a band already there on load does not animate.
  const bandEnterRef = useBandEnter(current && !loading ? current : null);
  // U-07: the Code landing scrolls its row and keeps the dock column whole (cc43287c9 un / Zke, landing-overflow.mjs).
  const codeLanding = !current && mode === 'code' && section === 'new';
  const landingColumnRef = useLandingOverflow(codeLanding);
  // Watch-record, "Record a skill" (source-watch-record.jsx, official shared-6 Sz): the Add menu's and Customize ›
  // Skills' entry, the macOS permissions dialog, and the delivery of a finished recording (deliverDemonstration).
  const watchRecordNotice = useCallback((message) => { if (toasts) toasts.add(message, { variant: "warning" }); else setError(message); }, [toasts]);
  // Import history (source-import-history.jsx): a finished import's session metadata (importedFrom), kept before the open
  // below reads it: navigate's load runs in this render's closure, before the merged sessionMetadata (or main's
  // sidebar-state broadcast) arrives.
  const importedRecords = useRef(new Map());
  const importDone = useCallback((result) => {
    if (!result?.threadId || !result.sessionMetadata) return;
    importedRecords.current.set(result.threadId, result.sessionMetadata);
    setSessionMetadata((value) => ({ ...value, [result.threadId]: { ...value[result.threadId], ...result.sessionMetadata } }));
  }, []);
  // Display prefixes of imported sessions already asked for (withImportPrefix): threadId → main's answer.
  const importPrefixes = useRef(new Map());
  // W14-code r3-composer-01/02 (E94): in Code, attachment staging notices are c0fbbe82d Ha's addWarning toasts, one per
  // notice, `m(f.formatMessage({…id:"2jkIk4kqLa"}),{timeout:Ma})` with `Ma = 8e3` (Okt7cSOonY, b4a1PYnspq alike), and a
  // partial success is cc43287c9's `H(…)` addWarning (LPNNW+cd/e); only refusals and failures take the literal error card.
  const codeWarning = (message, options) => { if (!message) return; if (mode === "code" && toasts) toasts.add(message, { variant: "warning", ...options }); else setError(message); };
  // W14-code r4-composer-07 (E95): a failure 3.6556.2 reports with addError is a danger toast in Code, the literal card
  // elsewhere (Chat / Cowork unchanged).
  const codeDanger = (message, options) => { if (!message) return; if (mode === "code" && toasts) toasts.add(message, { variant: "danger", ...options }); else setError(message); };
  // W14-code r3 css3-operation-status-band: caec4a2d4 lr `r = setTimeout(() => { n = s(t.autoSubmit ? "Forking session with
  // your prompt…" (3bTkOUOo8n) : "Forking session…" (VT/e+bRysY), {timeout: 1/0}) }, Xn)` with `Xn = 400`, and the
  // cleanup `clearTimeout(r), n !== void 0 && c(n)` (s = addInfo, c = clearToast): Code's fork progress is that info toast.
  const forkingToast = (autoSubmit = false) => {
    if (mode !== "code" || !toasts) return () => {};
    let id = null;
    const timer = setTimeout(() => { id = toasts.add(autoSubmit ? t("Forking session with your prompt…") : t("Forking session…"), { variant: "neutral", timeout: Infinity, dedupe: false }); }, FORK_TOAST_DELAY_MS);
    return () => { clearTimeout(timer); if (id !== null) toasts.close(id); };
  };
  const stagingNotices = (notices) => { if (!notices?.length) return; if (mode === "code" && toasts) for (const notice of notices) toasts.add(notice, { variant: "warning", timeout: MAX_IMAGES_TIMEOUT }); else setError(notices.join("\n")); };
  // W14-code r4-composer-04: c0fbbe82d Ha raises its addWarning from the event handler, never from a state updater. As in
  // stageComposerFiles below, the setAttachments updater only computes ({entries, notices}); the notices of its last run
  // are shown once, from a microtask scheduled by its first run (a rerun replaces them, it never toasts twice).
  const stageAttachments = (compute, follow = stagingNotices) => {
    let notices = [], scheduled = false;
    setAttachments((entries) => {
      const result = compute(entries);
      notices = result.notices ?? [];
      if (!scheduled) { scheduled = true; queueMicrotask(() => follow(notices)); }
      return result.entries;
    });
  };
  const watchRecordSession =useCallback(() => currentRef.current ?? undefined, []);
  const watchRecordComplete = useRef(null);
  // Quick Entry (electron/quick-entry/window.cjs "quick-entry-submit"): the latest deliverer for the mount-time event
  // listener, and a prompt for a recent session that waits for that session to open and load here.
  const quickEntrySubmit = useRef(null), quickEntryPending = useRef(null);
  const [quickEntryTick, setQuickEntryTick] = useState(0);
  const watchRecord = useWatchRecord({ call: api ? call : null, sessionId: watchRecordSession, notify: watchRecordNotice, available: !!api && isMacPlatform() && !PANE_WINDOW });
  // F08: the latest reduced state for the mount-time event listener (sub-agent ownership of a completed
  // turn), and the custom group a "New session" from its header menu files the next started session into.
  const latestState = useRef(state);
  latestState.current = state;
  // openForeignSession reads whether a send is in flight from whichever render's closure calls it.
  const sendingRef = useRef(false);
  sendingRef.current = sending;
  // Moving a session to another core (moveSessionToCore): the cores list it offers, and whether a move runs.
  const moveCoresCache = useRef({ listing: null, at: 0, loading: null });
  const [moveListing, setMoveListing] = useState(null);
  const moveRunning = useRef(false);
  // Import Core: the cores the user put in the sidebar (each gets a section under Group by › Core, even before it has chats).
  const [sidebarCores, setSidebarCores] = useState(() => readSidebarCores(globalThis.localStorage));
  // Per-core hide from Import Core: hides specific non-running cores (and their chats) without deleting them.
  const [hiddenCores, setHiddenCores] = useState(() => readHiddenCores(globalThis.localStorage));
  // Multi-core sidebar toggle: hides sessions (and empty sections) of other cores in the Code sidebar without dropping them.
  const [hideOtherCores, setHideOtherCores] = useState(() => readHideOtherCores(globalThis.localStorage));
  const updateHideOtherCores = (next) => {
    setHideOtherCores((current) => {
      const value = typeof next === "function" ? !!next(current) : !!next;
      writeHideOtherCores(globalThis.localStorage, value);
      return value;
    });
  };
  // A session row's menu offers Continue in once the cores list is known (loaded with the menu, then kept a minute).
  useEffect(() => { if (menu?.kind === "session") void loadMoveCores().catch(() => {}); }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps
  // An optimistic send hands over to the core's own userMessage (pending-send-model.mjs pendingStillShown).
  useEffect(() => {
    const done = Object.entries(pendingSends).flatMap(([threadId, list]) => (list || []).filter((entry) => !pendingStillShown(entry, state.items?.[threadId] || [])).map((entry) => [threadId, entry]));
    if (!done.length) return;
    done.forEach(([, entry]) => entry.attachments.forEach(revokePreview));
    done.forEach(([threadId, entry]) => updatePendingSend(threadId, entry.id, (shown) => shown === entry ? null : shown));
  }, [state.items, pendingSends]);
  const newSessionGroup = useRef(null);
  // B29 CZ/jZ: the pending group is state too, so the draft shows it (cc43287c9 i7's footnote with 'Don’t add' in the
  // presets layout, wle's 'Added to {name}' chip with an X in the classic one), and both drop it.
  const [draftGroupId, setDraftGroupId] = useState(null);
  const setDraftGroup = (id) => { newSessionGroup.current = id ?? null; setDraftGroupId(id ?? null); };
  const copyWithToast = (text, message) => navigator.clipboard.writeText(text)
    .then(() => toasts?.add(message, { variant: "neutral" }), e => setError(e.message));
  // R03: failed non-composer actions take the original's addError danger toast with catalog copy
  // (action-error-model.mjs); the reason, without Electron's IPC prefix, goes to the console only.
  const actionFailed = (kind) => (reason) => { reportActionError(toasts, kind, reason); };
  // Official cc()/lc (git-rail-model commitAction): the commit action is never busy for its own turn (pi holds only PR
  // creation); it is disabled while responding or when the tree is clean, and the reason is surfaced only while disabled.
  const commit = commitAction(gitStatus, { responding: running });
  // Chat mode runs every turn read-only (permission-policy.mjs), so a commit turn could not write: the band's Commit says so.
  const commitDisabled = commit.disabled || mode === "chat";
  const commitDisabledReason = commit.disabledReason ?? (mode === "chat" ? t("Chat mode is read-only. Switch to Code to commit.") : undefined);
  // F12 band hold (git-pr-slot.js:5834-5990 cm prBarHeightBySession / prBarSnapshotBySession; git-status-card.js
  // 2816-2962 Na): per session, the last status that showed the band and the band's measured height. Until the
  // revisited session's own status arrives the band renders that snapshot inert (stale), for at most 6s (im).
  // gitStatusOwner names the session the current gitStatus belongs to, so the first frame after a switch never
  // shows the previous session's live band.
  // Declared before the band hold below: bandHoldToken keys on workdir (a later declaration is a TDZ crash).
  const session = sessions.find((s) => s.id === current);
  const workdir = session?.cwd || cwd;
  const savedEnvironments = useSavedEnvironments(call, api);
  const [quietStart, setQuietStart] = useStartPref("code-desktop-quiet-start", HOST_PLATFORM !== "win32");
  const [environmentEditor, setEnvironmentEditor] = useState(null);
  // W14-code r2 closeout-2 (fr2-09): cc43287c9 Wa hands the environment dialog c6aeda0b7 runEnvironmentDelete as
  // onDeleteAsk. The runner reads the latest sessions through this ref (filled below, next to sessionAction).
  const environmentDeleteHost = useRef(null);
  const runEnvironmentDelete = useMemo(() => createEnvironmentDelete({
    readTargets: (id) => environmentDeleteHost.current.readTargets(id),
    ask: askEnvironmentDelete,
    deleteSession: (target) => environmentDeleteHost.current.deleteSession(target),
    removeEnvironment: (environment) => environmentDeleteHost.current.removeEnvironment(environment.id),
    environmentExists: (id) => environmentDeleteHost.current.environmentExists(id),
    format: (message, values) => createStartIntl().formatMessage(message, values),
    toast: (message, variant, options) => environmentDeleteHost.current.toast(message, variant, options),
  }), []);
  const askDeleteEnvironment = useCallback((environment, onChosen, isCurrent) => runEnvironmentDelete({ environment, onChosen, isCurrent }), [runEnvironmentDelete]);
  if (boot?.core) latestRuntimeCore = boot.core;
  const antigravityCloudEnabled = coreSupports(boot?.core ?? boot?.config?.core ?? latestRuntimeCore ?? api?.appearance?.core, "remoteAgents");
  const cloudApi = api?.cloudTerminal ?? null;
  const [cloudSessions, setCloudSessions] = useState([]);
  const [cloudSessionsLoaded, setCloudSessionsLoaded] = useState(false);
  const cloudSessionsRef = useRef([]);
  cloudSessionsRef.current = cloudSessions;
  const [cloudSnapshots, setCloudSnapshots] = useState({});
  const [cloudDrafts, setCloudDrafts] = useState({});
  const [cloudPickerHints, setCloudPickerHints] = useState({});
  const cloudTitles = useSyncExternalStore(cloudTitleStore.subscribe, cloudTitleStore.getSnapshot, cloudTitleStore.getSnapshot);
  const [cloudSending, setCloudSending] = useState(false);
  const [cloudStopping, setCloudStopping] = useState({});
  const [cloudRestarting, setCloudRestarting] = useState({});
  const cloudRestartingRef = useRef(new Set());
  const cloudTextarea = useRef(null);
  const [cloudStatus, setCloudStatus] = useState(null);
  const [cloudStarting, setCloudStarting] = useState(false);
  const cloudStartingRef = useRef(false);
  const cloudViewActiveRef = useRef(false);
  const activeTranscriptKeyRef = useRef(null);
  const upsertCloudSession = (list, session) => {
    if (!session?.id) return list;
    return [session, ...list.filter((entry) => entry.id !== session.id)]
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || String(a.id).localeCompare(String(b.id)));
  };
  const nextCloudSessionIdAfterRemoval = (list, closingId) => {
    const otherPaneCloudIds = new Set(
      (splitStore.getState().sides || [])
        .filter((_, idx) => idx !== side)
        .map((entry) => (typeof entry?.current === "string" && entry.current.startsWith("cloud:") ? entry.current.slice(6) : null))
        .filter(Boolean),
    );
    const idx = list.findIndex((entry) => entry.id === closingId);
    const remaining = list.filter((entry) => entry.id !== closingId && !otherPaneCloudIds.has(entry.id));
    if (remaining.length === 0) return null;
    return remaining[Math.min(Math.max(0, idx), remaining.length - 1)].id;
  };
  const cleanupCloudSessionUiState = (id) => {
    if (!id) return;
    cloudTitleStore.remove(id);
    tileStore.setSession(`cloud:${id}`, { tileLayout: null, baseLayout: null, expandedTile: null });
    setCloudPickerHints((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, id)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };
  const savedEnvironment = savedEnvironments.environments.find(row => row.id === savedEnvironments.selectedId) ?? null;
  const isDefaultCloudSelected = antigravityCloudEnabled && mode === 'code' && !current && savedEnvironments.selectedId === ANTIGRAVITY_CLOUD_DEFAULT_ID;
  const selectedCloudEnvironment = isDefaultCloudSelected
    ? { id: ANTIGRAVITY_CLOUD_DEFAULT_ID, name: t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL), target: { kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [] } }
    : (antigravityCloudEnabled && mode === 'code' && !current && savedEnvironment?.target?.kind === 'cloud' ? savedEnvironment : null);
  const selectedEnvironment = mode === 'code' && !current && savedEnvironment?.target?.kind === 'local' && savedEnvironment.target.cwd === cwd ? savedEnvironment : null;
  const activeCloudSession = antigravityCloudEnabled && mode === 'code' && !current && activeCloudSessionId
    ? cloudSessions.find(entry => entry.id === activeCloudSessionId) ?? null
    : null;
  const activeCloudSnapshot = activeCloudSession ? (cloudSnapshots[activeCloudSession.id] ?? null) : null;
  const cloudViewActive = mode === "code" && !current && !!activeCloudSession && !!cloudApi && section === "new";
  cloudViewActiveRef.current = cloudViewActive;
  const activeCloudTitle = activeCloudSession ? cloudSessionTitle(activeCloudSession, cloudTitles) : "";
  const activeCloudPickerHint = activeCloudSession ? (cloudPickerHints[activeCloudSession.id] ?? null) : null;
  // W14-code r2-composer-04: cc43287c9 bue / Wue ya — the picked local environment's folder no longer exists.
  const environmentFolderGone = useEnvironmentFolderGone(savedEnvironments.run, selectedEnvironment);
  // composer-env label context (relink C3 L2): cc43287c9 dxe `Qt=rT()` (cd8a7d7c0 y over window.desktopHomePath) and
  // `_n=gn?Qt:iT` (gn = local / wsl place): a gone folder is always a local environment's, so its path reads under Qt.
  const homeLabelContext = useHomeLabelContext();
  // U-1: the official 4.16336.0 window has one density writer above the session, the CdsRoot c11959232 j_ renders
  // (`y({density:"compact",fontMono,experimental,className:"contents",children:div.epitaxy-root…})`), which xo resolves to
  // comfortable under panels; its div.epitaxy-root carries no data-density. The host's 3.6556.2 view-tabs root and
  // main.epitaxy-root.cds-root have no official counterpart of their own, so they take that resolved value (Ja).
  const windowDensity = useCdsDensity();
  const savedSelectionKey = savedEnvironment ? JSON.stringify([savedEnvironment.id, savedEnvironment.name, savedEnvironment.target, savedEnvironment.settings]) : null;
  const applySavedEnvironment = row => {
    if (!row || row.target?.kind !== 'local' || currentRef.current || modeRef.current !== 'code') return;
    surfaceFolders.current.code = row.target.cwd;
    setCwd(row.target.cwd); setAdditionalFolders(row.target.additionalFolders ?? []); setWorktree(row.settings?.worktree === true);
    setWorkspaceInfo(info => info && workdirRef.current === row.target.cwd ? environmentWorkspace({ ...info, branch: info.checkedOut || info.branch }, row) : null);
  };
  useEffect(() => { if (boot && !current && mode === 'code') applySavedEnvironment(savedEnvironment); }, [current, mode, savedSelectionKey, savedEnvironments.selectionRevision, !!boot]);
  useEffect(() => {
    if (boot !== null && !antigravityCloudEnabled) {
      setActiveCloudSessionId(null);
      setCloudSessions([]);
      setCloudSnapshots({});
      setCloudDrafts({});
      setCloudPickerHints({});
      setCloudStopping({});
      setCloudSessionsLoaded(false);
    }
  }, [boot !== null, antigravityCloudEnabled]);
  useEffect(() => {
    if (!antigravityCloudEnabled || !cloudApi) return undefined;
    let live = true;
    cloudApi.call("list").then((res) => {
      if (live && Array.isArray(res?.sessions)) setCloudSessions(res.sessions);
    }).catch(() => {}).finally(() => {
      if (live) setCloudSessionsLoaded(true);
    });
    cloudApi.call("status").then((res) => {
      if (live && res) setCloudStatus(res);
    }).catch(() => {});
    const off = cloudApi.onEvent((event) => {
      if (!live || !event) return;
      if (event.kind === "session" && event.session) {
        setCloudSessions((list) => upsertCloudSession(list, event.session));
        if (!event.session.responding || event.session.status !== "running") {
          setCloudStopping((prev) => {
            if (!prev[event.session.id]) return prev;
            const next = { ...prev };
            delete next[event.session.id];
            return next;
          });
        }
      } else if (event.kind === "snapshot" && event.id) {
        if (event.session) {
          setCloudSessions((list) => upsertCloudSession(list, event.session));
        }
        if (event.snapshot) {
          setCloudSnapshots((prev) => ({ ...prev, [event.id]: event.snapshot }));
          if (!event.snapshot.responding || event.session?.status !== "running") {
            setCloudStopping((prev) => {
              if (!prev[event.id]) return prev;
              const next = { ...prev };
              delete next[event.id];
              return next;
            });
          }
        }
      } else if (event.kind === "removed" && event.id) {
        const nextActive = nextCloudSessionIdAfterRemoval(cloudSessionsRef.current, event.id);
        setCloudSessions((list) => list.filter((entry) => entry.id !== event.id));
        setCloudSnapshots((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, event.id)) return prev;
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        setCloudDrafts((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, event.id)) return prev;
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        setCloudStopping((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, event.id)) return prev;
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        cleanupCloudSessionUiState(event.id);
        setActiveCloudSessionId((prev) => (prev === event.id ? nextActive : prev));
      }
    });
    return () => { live = false; off?.(); };
  }, [antigravityCloudEnabled, cloudApi]);
  const bootAccountKey = boot?.account ? JSON.stringify(boot.account) : "";
  useEffect(() => {
    if (!antigravityCloudEnabled || !cloudApi || !bootAccountKey) return undefined;
    let live = true;
    cloudApi.call("status", { force: true }).then((res) => {
      if (live && res) setCloudStatus(res);
    }).catch(() => {});
    return () => { live = false; };
  }, [antigravityCloudEnabled, cloudApi, bootAccountKey]);
  useEffect(() => {
    if (!activeCloudSessionId || !cloudApi) return undefined;
    let live = true;
    cloudApi.call("snapshot", { id: activeCloudSessionId }).then((res) => {
      if (!live || !res) return;
      if (res.snapshot) setCloudSnapshots((prev) => ({ ...prev, [activeCloudSessionId]: res.snapshot }));
      if (res.session) {
        setCloudSessions((list) => upsertCloudSession(list, res.session));
      }
    }).catch(() => {});
    return () => { live = false; };
  }, [activeCloudSessionId, cloudApi]);
  const recentCloudRepos = useMemo(() => {
    const out = [];
    const seen = new Set();
    const push = (slug, branch = "") => {
      if (!slug) return;
      const lower = slug.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      out.push({ key: slug, branch: branch || "" });
    };
    if (workdir && repoIdentities[workdir]) push(forgeRepoSlug(repoIdentities[workdir]), workspaceInfo?.branch || "");
    for (const identity of Object.values(repoIdentities || {})) push(forgeRepoSlug(identity));
    return out;
  }, [repoIdentities, workdir, workspaceInfo?.branch]);
  // This side's open session and title, for the window's split store (sidebar selection, tabs, layout persistence).
  useEffect(() => {
    const pendingCloudCurrent = !cloudSessionsLoaded && mode === "code" && section === "new" && activeCloudSessionId ? `cloud:${activeCloudSessionId}` : null;
    const reportedCurrent = current ?? (cloudViewActive ? `cloud:${activeCloudSession.id}` : pendingCloudCurrent);
    const reportedTitle = session
      ? session.name || session.preview || ""
      : cloudViewActive
        ? activeCloudTitle
        : "";
    splitStore.reportSide(side, { current: reportedCurrent, title: reportedTitle });
  }, [current, session?.name, session?.preview, cloudViewActive, activeCloudSession?.id, activeCloudTitle, cloudSessionsLoaded, mode, section, activeCloudSessionId]);
  // Multi-window: the window title names its primary session, so the Window menu and Mission Control tell windows apart.
  // A new-session popout (B27, cd377abb5 bi) is titled "Code" until its session starts.
  useEffect(() => {
    if (side !== 0) return;
    if (session) {
      document.title = `${session.name || session.preview || t("Untitled session")} — OpenClaude Desktop`;
    } else if (cloudViewActive) {
      document.title = `${activeCloudTitle} — OpenClaude Desktop`;
    } else {
      document.title = SESSION_POPOUT ? t("Code") : "OpenClaude Desktop";
    }
  }, [current, session?.name, session?.preview, cloudViewActive, activeCloudTitle]);
  // A core whose sessions can run as one of its own primary agents (capabilities.primaryAgents: OpenCode/MiMo's
  // default_agent and custom primary agents): the folder's list, and the agent chosen per session ('' = the draft).
  const [primaryAgents, setPrimaryAgents] = useState(null);
  const [agentChoices, setAgentChoices] = useState({});
  const primaryAgentsSupported = coreSupports(boot?.core, "primaryAgents") && !!boot?.connected;
  useEffect(() => {
    if (!primaryAgentsSupported || !workdir) { setPrimaryAgents(null); return undefined; }
    let live = true;
    Promise.resolve(call("customize", { operation: "agents", cwd: workdir })).then((result) => {
      if (!live) return;
      const rows = Array.isArray(result?.agents) ? result.agents.filter((agent) => agent?.primary && agent.name !== "plan") : [];
      const fallback = typeof result?.defaultAgent === "string" ? result.defaultAgent : rows[0]?.name ?? null;
      setPrimaryAgents(rows.length > 1 ? { rows, defaultAgent: fallback } : null);
    }, () => { if (live) setPrimaryAgents(null); });
    return () => { live = false; };
  }, [primaryAgentsSupported, workdir, boot?.core?.id]);
  const agentChoice = agentChoices[current || ""] ?? null;
  // Import GitHub issue (ca80fca8d zN + cc43287c9 gH): the draft folder's availability {folder, available,
  // unavailableReason, repo} (main github-issues.cjs through the user's gh), the picker, and the draft's selectedIssue.
  const [issueStatus, setIssueStatus] = useState(null);
  const [issuePicker, setIssuePicker] = useState(false);
  const [draftIssue, setDraftIssue] = useState(null);
  const issueFolder = !current ? (workdir || cwd || null) : null;
  // gH: a folder whose repository isn't the issue's drops it (k !== O → D(null)).
  useEffect(() => {
    if (!draftIssue || !issueStatus || issueStatus.folder !== issueFolder) return;
    if (issueStatus.repo !== draftIssue.repo) setDraftIssue(null);
  }, [issueFolder, issueStatus, draftIssue]);
  const pickIssue = (issue) => {
    setDraftIssue(issueSelection(issue));
    Promise.resolve(call("github-issues", { operation: "get", cwd: issueFolder, number: issue.number })).then(
      (detail) => setDraftIssue((selected) => withIssueBody(selected, issue, detail && detail.repo === issue.repo ? detail : null)),
      () => setDraftIssue((selected) => withIssueBody(selected, issue, null)));
  };
  // codeDesktop.agent goes with each turn (and the new session's thread/start) once the user picked one.
  const withAgentChoice = (params, key = current || "") => {
    const agent = primaryAgents ? agentChoices[key] : null;
    return agent ? { ...params, codeDesktop: { ...(params.codeDesktop ?? {}), agent } } : params;
  };
  // Pins and groups Codex keeps on its own threads (Thread.section), where OpenClaude Desktop recorded none (sidebar-model).
  const shownSessionMetadata = useMemo(() => withCoreSections(sessionMetadata, sessions, { customGroups, pinnedSectionId: codexPinnedSection }), [sessionMetadata, sessions, customGroups, codexPinnedSection]);
  // A committed feature branch of a GitHub repository: the band offers Create PR (a fixed turn) or GitHub's compare page.
  // B08 (cd5a31703 :37062-37470): the branch's existing PR (gh lookup, else the core's codeDesktop.pr binding) puts the
  // band in view/merged/queued mode with no Create PR; while the lookup runs Create PR waits ('Checking for an
  // existing pull request'); a missing or signed-out gh shows the c219730b0 un hint.
  const bandIdentity = repoIdentities[workdir] ?? null;
  const prLookupKey = workdir && gitStatus?.isRepo && gitStatus.branch && !gitStatus.detached && githubRepoUrl(bandIdentity) ? `${workdir}\u0000${gitStatus.branch}` : null;
  const bandLookup = prLookupKey ? (prLookup?.key === prLookupKey ? prLookup : { key: prLookupKey, status: "pending" }) : null;
  const bandBranchPr = gitStatus?.isRepo ? branchPullRequest({ lookup: bandLookup, branch: gitStatus.branch, sessionPr: session?.codeDesktop?.pr ?? null }) : null;
  const bandPrAction = pullRequestAction({ status: gitStatus, identity: bandIdentity, responding: running, lookup: bandLookup, pr: bandBranchPr, mode: prCreateMode });
  const setPrCreateMode = (mode) => { setPrCreateModeState(mode); try { writePrCreateMode(globalThis.localStorage, mode); } catch { /* storage unavailable */ } };
  // Create / Create draft send the agent a fixed turn (busy 'Creating PR…' until turn/start answers); Manually create PR
  // opens GitHub's compare page, or says the branch is not on GitHub yet (ca80fca8d PB compose + bB).
  const firePullRequest = async (mode) => {
    if (mode === "compose") {
      if (bandPrAction?.manualDisabledReason || !bandPrAction?.manualUrl) {
        toasts?.add(Number.isFinite(gitStatus?.comparison?.unpushed) ? bandPrAction?.manualDisabledReason || t("Add a GitHub remote to create a pull request")
          : t("This branch hasn’t been pushed to GitHub. Push it and try again."), { variant: "danger" });
        return;
      }
      return call("external", { url: bandPrAction.manualUrl }).catch(actionFailed("open-link"));
    }
    const id = current;
    setPrCreating(id);
    try { await sendFixedTurn(mode === "draft" ? CREATE_DRAFT_PR_TURN_TEXT : CREATE_PR_TURN_TEXT); }
    finally { setPrCreating((value) => value === id ? null : value); }
  };
  // repo: the session's GitHub repository (c96d752d0 `i.repo`; Manually create PR is disabled without it).
  const bandPr = bandPrAction ? { ...bandPrAction, repo: githubRepoUrl(bandIdentity), busy: prCreating === current, onPrimary: firePullRequest, onSelectMode: setPrCreateMode } : null;
  const bandPrView = bandBranchPr ? { ...bandBranchPr, onOpen: (url) => call("external", { url }).catch(actionFailed("open-link")) } : null;
  const bandBranchUrl = githubBranchUrl(bandIdentity, gitStatus);
  const gitBandMemo = useRef(new Map()), gitStatusOwner = useRef(null);
  const rememberGitBand = (id, status) => {
    gitStatusOwner.current = id;
    if (status?.isRepo && status.hasChanges) gitBandMemo.current.set(id, { ...gitBandMemo.current.get(id), status });
    else gitBandMemo.current.delete(id);
  };
  const rememberBandHeight = useCallback((px) => {
    const entry = gitBandMemo.current.get(currentRef.current);
    if (entry && px > 0) entry.heightPx = px;
  }, []);
  const bandStatus = gitStatus && gitStatusOwner.current === current ? gitStatus : null;
  const bandHeld = current && !bandStatus ? gitBandMemo.current.get(current) : undefined;
  const bandHoldToken = useMemo(() => ({ current, workdir }), [current, workdir]);
  useEffect(() => {
    if (!bandHeld) return undefined;
    const timer = setTimeout(() => setGitHoldExpired(bandHoldToken), GIT_BAND_HOLD_MS);
    return () => clearTimeout(timer);
  }, [!!bandHeld, bandHoldToken]);
  const bandHold = bandHeld && gitHoldExpired !== bandHoldToken ? bandHeld : undefined;
  const operation = state.operations?.[current];
  // A finished session action's strip ('Session forked', 'Conversation compacted', 'Review complete') clears itself
  // after a moment, in every session and not only the open one: the transcript keeps the lasting record (the fork
  // marker, the compaction row, the review). A failed or unconfirmed one stays until dismissed.
  const operationTimers = useRef(new Map());
  useEffect(() => {
    for (const [id, op] of Object.entries(state.operations || {})) {
      const scheduled = operationTimers.current.get(id);
      if (op?.phase !== "completed") { if (scheduled) { clearTimeout(scheduled.timer); operationTimers.current.delete(id); } continue; }
      if (scheduled?.op === op) continue;
      if (scheduled) clearTimeout(scheduled.timer);
      const timer = setTimeout(() => { operationTimers.current.delete(id); dispatch({ type: "dismiss-operation", id, expect: op }); }, OPERATION_DONE_MS);
      operationTimers.current.set(id, { op, timer });
    }
  }, [state.operations]);
  useEffect(() => () => { for (const { timer } of operationTimers.current.values()) clearTimeout(timer); operationTimers.current.clear(); }, []);
  // W14-code r3 css3-operation-status-band (session-operation-toast.mjs): Code has no strip, so a failed or unconfirmed
  // session action is a toast. While its session-action call is still in flight (actionLock) the event waits for that
  // call to settle (settleOperationCall): a failure the call threw is its caller's to report; otherwise, and for one
  // whose event lands after the call settled, it toasts unless the call already threw the same text.
  const seenOperationFailures = useRef(new WeakSet()), heldOperationFailures = useRef(new Map()), thrownOperations = useRef(new Map());
  const reportOperationFailure = (id, op) => {
    // r4-shared-01: a failed fork / compact is its official copy (session-operation-toast OPERATION_FAILURE_COPY), the
    // core's reason only logged; "Session action failed." stays the fallback of a review, which has no official toast.
    const toast = operationFailureToast(op, t("Session action failed."), t);
    if (!toast) return;
    if (toast.log) console.warn(`epitaxy: ${op.operation} failed`, toast.log);
    if (toast.message && toasts) toasts.add(toast.message, { variant: toast.variant });
    if (toast.dismiss) dispatch({ type: "dismiss-operation", id, expect: op });
  };
  const settleOperationCall = (id, error) => {
    const held = heldOperationFailures.current.get(id);
    heldOperationFailures.current.delete(id);
    if (error !== undefined) thrownOperations.current.set(id, cleanErrorReason(error));
    if (!held) return;
    if (operationFailureReported(held, thrownOperations.current.get(id))) { if (held.phase === "failed") dispatch({ type: "dismiss-operation", id, expect: held }); }
    else reportOperationFailure(id, held);
  };
  useEffect(() => {
    if (mode !== "code" || !toasts) return;
    for (const [id, op] of Object.entries(state.operations || {})) {
      if (!op || (op.phase !== "failed" && op.phase !== "unknown") || seenOperationFailures.current.has(op)) continue;
      seenOperationFailures.current.add(op);
      if (actionLock.current.has(id)) { heldOperationFailures.current.set(id, op); continue; }
      if (operationFailureReported(op, thrownOperations.current.get(id))) { if (op.phase === "failed") dispatch({ type: "dismiss-operation", id, expect: op }); continue; }
      reportOperationFailure(id, op);
    }
  }, [state.operations, mode, toasts]);
  // Forks made in this window: {forkId → {parent, turnId}}, for the parent's 'Forked here' marker (forkMarkersFor).
  const [forkPoints, setForkPoints] = useState({});
  const recordForkPoint = (parentId, forkId, turnId) => {
    const at = turnId || state.items[parentId]?.findLast((row) => typeof row?.turnId === "string" && row.turnId)?.turnId;
    if (parentId && forkId && at) setForkPoints((points) => ({ ...points, [forkId]: { parent: parentId, turnId: at } }));
  };
  const forkMarks = useMemo(() => forkMarkersFor(current, sessions, sessionMetadata, forkPoints), [current, sessions, sessionMetadata, forkPoints]);
  stopLive.current = {
    active: state.active, connected: boot?.connected === true && !state.approvalClosed,
    connectionId: state.approvalConnectionId, connectionEpoch: state.approvalConnectionEpoch,
  };
  const stopping = stopRequests.current.has(current, stopLive.current);
  useLayoutEffect(() => { stopRequests.current.reconcile(stopLive.current); },
    [state.active, boot?.connected, state.approvalClosed, state.approvalConnectionId, state.approvalConnectionEpoch]);
  const turnInteraction = useTurnFooterInteraction(current, items);
  // Session chapters (session-chapters-model.mjs, cd5a31703 Hw/i9): this session's pinned, renamed and hidden chapters.
  // Pinning toggles a user chapter at an anchor row (H6e/KL): unpin every chapter there, or pin one seeded from the text.
  const chapterState = useChapterStoreState();
  const chapterListRef = useRef(null);
  const chapterSession = sessionChapterState(chapterState, current);
  const toggleChapterPin = (anchorId, seed) => {
    if (!current || !anchorId) return;
    if (chapterSession.userChapters.some((chapter) => chapter.afterId === anchorId)) chapterStore().unpinAt(current, anchorId);
    else chapterStore().addUserChapter(current, anchorId, seedChapterTitle(seed));
  };
  const workflows=useMemo(()=>workflowRuns.filter(run=>run.threadId===current),[workflowRuns,current]);
  const tasks=useMemo(()=>[...backgroundTasks(state,current,{connected:!!boot?.connected}),...[...workflows,...modelWorkflowRuns(items,current,{connected:!!boot?.connected})].map(workflowTask)],[state,current,boot?.connected,workflows,items]);
  const runningTaskCount=useMemo(()=>tasks.filter(task=>task.status==='running').length,[tasks]);
  const backgroundWorkRunning=useMemo(()=>hasRunningBackgroundWork(tasks),[tasks]);
  const effectiveRunning=running||backgroundWorkRunning;
  const ownItems = useMemo(() => (items.some((item) => isImportedTurn(item.turnId)) ? items.filter((item) => !isImportedTurn(item.turnId)) : items), [items]);
  const pendingTurnIdsRef = useRef(new Set());
  const pendingTurnIds = useMemo(() => {
    const next = pendingBackgroundTurnIds(ownItems, tasks, { activeTurnId: state.active[current] ?? null });
    const prev = pendingTurnIdsRef.current;
    if (prev.size === next.size && [...next].every((id) => prev.has(id))) return prev;
    pendingTurnIdsRef.current = next;
    return next;
  }, [ownItems, tasks, current, state.active]);
  const activeTurnForUi = useMemo(() => effectiveActiveTurnId(ownItems, tasks, state.active[current] ?? null), [ownItems, tasks, current, state.active]);
  // R4f-proposal P5 (c96d752d0 _K / JGe): while the inline proposal card is drawn, the spawn_task calls it shows leave
  // the rows before grouping; footers and rows read the same list (source-proposal-host.jsx).
  const proposalGate = proposalCardsActive(mode, current);
  const proposalItems = useMemo(() => withoutProposalCardTools(items, proposalGate), [items, proposalGate]);
  const turnFooters = useMemo(() => {
    // A genuine delta/item-start can precede turn/started or thread/resume.
    // Explicit idle overrides old item observations; unknown active state does not.
    const streamingTurnIds = Object.hasOwn(state.active, current) ? [] : items
      .filter(item => state.itemPhases?.[current]?.[item.id] === "streaming")
      .map(item => item.turnId).filter(Boolean);
    if (operation?.operation === "review" && operationPending(operation) && operation.turnId) streamingTurnIds.push(operation.turnId);
    return new Map(buildTurnCopyFooters(proposalItems, {
      activeTurnId: activeTurnForUi, activeTurnIds: pendingTurnIds.size ? pendingTurnIds : null, isResponding: effectiveRunning, streamingTurnIds,
    }).map(footer => [footer.anchorItemId, footer]));
  }, [items, proposalItems, current, effectiveRunning, activeTurnForUi, pendingTurnIds, state.active, state.itemPhases, operation]);
  // Good / Bad response on replies (capabilities.messageFeedback: the DeepSeek bridge's dsh-message-feedback): this
  // session's ratings by agentMessage item id, read when the session opens.
  const [messageRatings, setMessageRatings] = useState({});
  const ratingsCore = !!boot?.connected && boot?.core?.capabilities?.messageFeedback === true;
  useEffect(() => {
    if (!current || !ratingsCore || loading) return undefined;
    let live = true;
    rpc("codeDesktop/messageFeedback/list", { threadId: current }).then((value) => {
      if (!live) return;
      const byItem = {};
      for (const entry of Array.isArray(value?.data) ? value.data : []) for (const id of entry.itemIds ?? []) byItem[id] = { rating: entry.rating, version: entry.version };
      setMessageRatings((all) => ({ ...all, [current]: byItem }));
    }, () => {});
    return () => { live = false; };
  }, [current, ratingsCore, loading]);
  // w13-chatfn-artifacts: the Chat artifact open beside the conversation ({threadId, id}), from a chip in the transcript.
  const [chatArtifact, setChatArtifact] = useState(null);
  // w13-chatui-message-actions: Chat's Good / Bad response, kept locally (electron/chat-feedback.mjs), toast "Feedback sent".
  const chatFeedback = useChatFeedback({ threadId: mode === "chat" ? current : null, call,
    onSent: useCallback(() => toasts?.add(t("Feedback sent"), { variant: "neutral" }), [toasts]),
    onError: useCallback((e) => toasts?.add(e.message, { variant: "danger" }), [toasts]) });
  const rateReply = async (threadId, itemId, rating) => {
    const known = messageRatings[threadId]?.[itemId] ?? null;
    const next = known?.rating === rating ? null : rating;
    const result = next ? await rpc("codeDesktop/messageFeedback/put", { threadId, itemId, rating: next, ifVersion: known?.version ?? null })
      : await rpc("codeDesktop/messageFeedback/delete", { threadId, itemId, ifVersion: known?.version ?? null });
    setMessageRatings((all) => {
      const byItem = { ...all[threadId] };
      for (const id of result?.itemIds?.length ? result.itemIds : [itemId]) { if (result?.rating) byItem[id] = { rating: result.rating, version: result.version }; else delete byItem[id]; }
      return { ...all, [threadId]: byItem };
    });
  };
  // Failed turns (state.turnErrors): newest-of-last-turn card vs older marker.
  const turnErrorView = useMemo(() => turnErrorPlacements(items, state.turnErrors?.[current], { activeTurnId: state.active[current] }),
    [items, state.turnErrors, current, state.active]);
  // G4 m: one rewind runs at a time (the message menu, the picker and the confirm share it).
  const rewindRunning = useRef(false);
  // Undo rewind (rewind-undo.cjs): the sessions whose last rewind main still holds, {[threadId]: {beforeTurnId, at}}, kept
  // in step with main's 'rewind-undo' events and read back on connect (a reloaded window shows the marker again).
  const [rewindHolds, setRewindHolds] = useState({});
  useEffect(() => {
    if (!boot?.connected) return;
    let live = true;
    void call("rewind-undo", { op: "list" }).then((list) => { if (live) setRewindHolds(rewindHoldMap(list)); }, () => {});
    return () => { live = false; };
  }, [boot?.connected]);
  const misalignedTurn = current ? misalignmentStop(items, state.turnErrors?.[current], { activeTurnId: state.active[current] }) : null;
  // Per-turn edits card (turn-edits-model.mjs, Vpe): what each finished turn changed; Undo on the latest turn only.
  // An imported conversation's display prefix (import-history-display.mjs, `imported-` turns) is no turn of this session.
  // Stabilize completed fileChange references so streaming text/reasoning/command deltas never re-run turnEdits or fileChangesDiff.
  const completedOwnFileChangesRef = useRef([]);
  const completedOwnFileChanges = useMemo(() => {
    const next = ownItems.filter((item) => item?.type === "fileChange" && item.status === "completed");
    const prev = completedOwnFileChangesRef.current;
    if (prev.length === next.length && prev.every((item, i) => item === next[i])) return prev;
    completedOwnFileChangesRef.current = next;
    return next;
  }, [ownItems]);
  const editsByTurn = useMemo(() => turnEdits(completedOwnFileChanges, { activeTurnId: activeTurnForUi, activeTurnIds: pendingTurnIds.size ? pendingTurnIds : null }), [completedOwnFileChanges, activeTurnForUi, pendingTurnIds]);
  // The Changes pane outside a git repo: the core's turn diff when it sends one, else the session's own fileChange
  // edits (DeepSeek and the bridges send no turn/diff/updated), so View changes is never a dead button.
  const editsNeeded = !gitStatus?.isRepo && !(current && state.diffs[current]);
  const completedAllFileChangesRef = useRef([]);
  const completedAllFileChanges = useMemo(() => {
    if (!editsNeeded) return completedAllFileChangesRef.current;
    const next = items.filter((item) => item?.type === "fileChange" && item.status === "completed");
    const prev = completedAllFileChangesRef.current;
    if (prev.length === next.length && prev.every((item, i) => item === next[i])) return prev;
    completedAllFileChangesRef.current = next;
    return next;
  }, [editsNeeded, items]);
  const editsDiff = useMemo(() => editsNeeded ? fileChangesDiff(completedAllFileChanges, { cwd: workdir }) : "", [editsNeeded, completedAllFileChanges, workdir]);
  const sessionDiff = (current && state.diffs[current]) || editsDiff || null;
  // B07 Te/Ee (c4e0cfada :333-382): the paths of edits that completed since the last look go to the Files pane, which
  // re-reads the open tabs for them ({paths, seq}; the first look at a session only records what is there).
  const editSeen = useRef(null);
  const [filesInvalidate, setFilesInvalidate] = useState(null);
  useEffect(() => {
    const { state: seen, paths } = editInvalidation(editSeen.current, current ?? null, items);
    editSeen.current = seen;
    if (paths.length) setFilesInvalidate((previous) => ({ paths, seq: (previous?.seq ?? 0) + 1 }));
  }, [items, current]);
  const canViewChanges = !!(gitStatus?.isRepo || sessionDiff);
  const latestTurnId = useMemo(() => { let latest = null; for (const item of items || []) if (item?.turnId) latest = item.turnId; return latest; }, [items]);
  // A steered message is shown as pending until its userMessage (clientId = clientUserMessageId) is in the transcript.
  // A core that doesn't echo the id (clientId null) counts as delivered once one more userMessage with the steer's text
  // is in the transcript than when it was sent (steerBaseline), so Stop doesn't put delivered text back in the composer.
  useEffect(() => {
    const pending = current ? pendingSteers[current] : null;
    if (!pending?.length) return;
    const delivered = new Set((items || []).filter((item) => item?.type === "userMessage" && item.clientId).map((item) => item.clientId));
    const done = new Set(pending.filter((entry) => delivered.has(entry.id) || (entry.inputText && steerTextCount(items, entry.inputText) > (entry.baseline ?? 0))).map((entry) => entry.id));
    if (done.size) {
      for (const messageUuid of done) scheduleAsideReadCancel(current, messageUuid);
      setPendingSteers((all) => ({ ...all, [current]: (all[current] ?? []).filter((entry) => !done.has(entry.id)) }));
    }
  }, [items, current, pendingSteers]);
  const pendingSteersRef = useRef(pendingSteers);
  pendingSteersRef.current = pendingSteers;
  const sessionAsidesRef = useRef(sessionAsides);
  sessionAsidesRef.current = sessionAsides;
  const asideInFlight = useRef(new Map()); // `${threadId}\0${messageUuid}` → { threadId, messageUuid, requestId, cancelled, streamed, timer, readTimer }
  const asidePausedUntil = useRef(new Map()); // threadId → epoch ms
  useEffect(() => {
    writeStoredAsides(typeof window !== "undefined" ? window.localStorage : null, sessionAsides);
  }, [sessionAsides]);
  const cancelAside = useCallback((threadId, messageUuid, { remove = false } = {}) => {
    const key = `${threadId}\0${messageUuid}`;
    const active = asideInFlight.current.get(key);
    if (active) {
      clearTimeout(active.timer);
      clearTimeout(active.readTimer);
      active.cancelled = true;
      asideInFlight.current.delete(key);
      if (active.requestId) void rpc("codeDesktop/sideQuestion/cancel", { requestId: active.requestId }).catch(() => {});
    }
    if (remove) {
      setSessionAsides((all) => {
        const next = removeAsideRecord(all[threadId], messageUuid);
        return next === all[threadId] ? all : { ...all, [threadId]: next };
      });
    }
  }, []);
  const cancelSessionAsides = useCallback((threadId) => {
    if (!threadId) return;
    const prefix = `${threadId}\0`;
    for (const [key, active] of [...asideInFlight.current.entries()]) {
      if (!key.startsWith(prefix)) continue;
      clearTimeout(active.timer);
      clearTimeout(active.readTimer);
      active.cancelled = true;
      asideInFlight.current.delete(key);
      if (active.requestId) void rpc("codeDesktop/sideQuestion/cancel", { requestId: active.requestId }).catch(() => {});
    }
  }, []);
  function scheduleAsideReadCancel(threadId, messageUuid) {
    const key = `${threadId}\0${messageUuid}`;
    const active = asideInFlight.current.get(key);
    if (!active || active.readTimer) return;
    active.readTimer = setTimeout(() => { cancelAside(threadId, messageUuid); }, ASIDE_READ_GRACE_MS);
  }
  const triggerAside = useCallback(({ threadId, messageUuid, text, input = null, lane = "next" }) => {
    if (!threadId || !messageUuid) return;
    const inFlightCount = [...asideInFlight.current.values()].filter((entry) => entry.threadId === threadId).length;
    if (!canTriggerAside({
      mode: modeRef.current,
      running: Boolean(latestState.current.active?.[threadId]),
      interrupting: false,
      sideQuestionsSupported: sideQuestionsRef.current === true,
      lane,
      text,
      inFlightCount,
      pausedUntil: asidePausedUntil.current.get(threadId) ?? 0,
    })) return;
    const key = `${threadId}\0${messageUuid}`;
    if (asideInFlight.current.has(key)) return;
    const parts = Array.isArray(input) ? input : [];
    const imageCount = parts.filter((part) => typeof part?.type === "string" && part.type.toLowerCase().includes("image")).length;
    const fileCount = parts.filter((part) => part?.type === "mention").length;
    const question = buildAsideQuestion(text, imageCount, fileCount);
    const history = sanitizeAsideHistory(sessionAsidesRef.current[threadId]);
    const requestId = globalThis.crypto?.randomUUID?.() ?? `aside-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const sentAt = Date.now();
    const trimmed = String(text ?? "").trim();
    const record = { threadId, messageUuid, requestId, cancelled: false, streamed: "", timer: null, readTimer: null };
    record.timer = setTimeout(() => { cancelAside(threadId, messageUuid); }, ASIDE_TIMEOUT_MS);
    asideInFlight.current.set(key, record);
    setSessionAsides((all) => ({
      ...all,
      [threadId]: upsertAsideRecord(all[threadId], { messageUuid, status: "pending", text: "", at: sentAt, question: trimmed, matchText: trimmed }),
    }));
    void rpc("codeDesktop/sideQuestion", { threadId, question, history, requestId, aside: true }).then((result) => {
      if (asideInFlight.current.get(key) === record) {
        clearTimeout(record.timer);
        clearTimeout(record.readTimer);
        asideInFlight.current.delete(key);
      }
      if (record.cancelled) return;
      const reply = normalizeAsideText(result?.text ?? record.streamed ?? "");
      if (result?.finish === "cancelled" || result?.status === "cancelled") {
        setSessionAsides((all) => ({ ...all, [threadId]: removeAsideRecord(all[threadId], messageUuid) }));
        return;
      }
      if (result?.status === "not_connected" || result?.status === "rate_limited") {
        asidePausedUntil.current.set(threadId, Date.now() + ASIDE_PAUSE_BACKOFF_MS);
        setSessionAsides((all) => ({ ...all, [threadId]: removeAsideRecord(all[threadId], messageUuid) }));
        return;
      }
      if (!reply) {
        setSessionAsides((all) => ({ ...all, [threadId]: removeAsideRecord(all[threadId], messageUuid) }));
        return;
      }
      setSessionAsides((all) => ({
        ...all,
        [threadId]: upsertAsideRecord(all[threadId], { messageUuid, status: "done", text: reply, at: sentAt, question: trimmed, matchText: trimmed }),
      }));
    }, () => {
      if (asideInFlight.current.get(key) === record) {
        clearTimeout(record.timer);
        clearTimeout(record.readTimer);
        asideInFlight.current.delete(key);
      }
      if (record.cancelled) return;
      const fallback = normalizeAsideText(record.streamed);
      setSessionAsides((all) => ({
        ...all,
        [threadId]: fallback
          ? upsertAsideRecord(all[threadId], { messageUuid, status: "done", text: fallback, at: sentAt, question: trimmed, matchText: trimmed })
          : removeAsideRecord(all[threadId], messageUuid),
      }));
    });
  }, [cancelAside]);
  useEffect(() => () => {
    for (const active of asideInFlight.current.values()) {
      clearTimeout(active.timer);
      clearTimeout(active.readTimer);
      if (active.requestId) void rpc("codeDesktop/sideQuestion/cancel", { requestId: active.requestId }).catch(() => {});
    }
    asideInFlight.current.clear();
  }, []);
  const retryingNow = state.retrying?.[current];
  // {short error, attempt, maxRetries}: "Rate limited · Retrying (1/5)".
  const retryStatus = retryingNow && running && (!retryingNow.turnId || retryingNow.turnId === state.active[current])
    ? retryingStatus(retryingNow, { locale: getLocale() }) : null;
  // Tile layout for the current session (panes-state-current.js pa/setTileLayout
  // /toggleExpandedTile/moveTileToEdge): the store is the source of truth, so a
  // session switch reads the entering session's saved layout, tabs and tree state.
  const tileState = useSyncExternalStore(tileStore.subscribe, tileStore.getState);
  const [fileViewSettings] = useFileViewSettings();
  useLayoutEffect(() => { if (!fileViewSettings.previewTabs) tileStore.keepAllFileTabs(); }, [fileViewSettings.previewTabs, tileState]);

  const tileOwner = current ?? (cloudViewActive ? `cloud:${activeCloudSession.id}` : HOME_TILE_KEY);
  const tileOwnerRef = useRef(tileOwner);
  tileOwnerRef.current = tileOwner;
  const tileEntry = tileState.sessions[tileOwner] ?? null;
  const storedLayout = tileEntry?.tileLayout ?? null;
  // A pane window (B27) shows its one pane whatever the session's saved layout (the side chat window has no tiles).
  const displayLayout = useMemo(() => PANE_WINDOW && PANE_WINDOW.pane !== "side-chat" ? fromSpec({ direction: "row", children: [PANE_WINDOW.pane] }) : storedLayout ?? chatOnlyLayout(), [storedLayout]);
  const openPanes = useMemo(() => tileIds(displayLayout), [displayLayout]);
  const hasPane = openPanes.size > 1 || !openPanes.has(CHAT_TILE_ID);
  const expandedTile = tileEntry?.expandedTile ?? null;
  expandedTileRef.current = expandedTile;
  const agentOpeners = useRef(new Map());
  useEffect(() => () => { agentOpeners.current.clear(); }, []);
  const btwControllerRef = useRef(null);
  const [popouts, setPopouts] = useState([]);
  const popoutKeys = useMemo(() => new Set(popouts.map((entry) => `${entry.sessionId}:${entry.pane}`)), [popouts]);
  const openPaneTile = useCallback((kind, sessionId = tileOwnerRef.current) => {
    // A pane window has its one pane; files it opens go to the main window (openFileRef).
    openSessionPaneTile(tileStore, sessionId, kind, { paneWindow: PANE_WINDOW });
  }, []);
  // poppedOut (TR3): the tile left for its own window (cccc2cf0a XO calls closeSidePane, not the tile's onClose), so a
  // /btw child is not closed with it.
  const closePaneTile = useCallback((kind, sessionId = currentRef.current ?? HOME_TILE_KEY, { poppedOut = false } = {}) => {
    if (sessionId === HOME_TILE_KEY && tileOwnerRef.current !== HOME_TILE_KEY) sessionId = tileOwnerRef.current;
    // A pane window's pane closes with its window, which docks it back into the window that popped it out.
    // TR3: the /btw popout's last tab closing closes its child as the docked pane does, and the window with it (no
    // dock back: entryPoint "close").
    if (PANE_WINDOW) {
      if (kind !== PANE_WINDOW.pane) return;
      if (kind === "session") void btwControllerRef.current?.onPaneClosed(sessionId, tileStore.getSession(sessionId)?.btwSessionId);
      dockPaneWindow({ close: kind === "session" });
      return;
    }
    if (!sessionId) return;
    if (kind === "files" && guardFileEdits(() => closePaneTile(kind, sessionId), { sessionId })) return;
    const entry = tileStore.getSession(sessionId);
    if (!entry?.tileLayout) return;
    const next = removeTile(baseTileLayout(entry), kind);
    const remaining = [...tileIds(next)].filter((id) => id !== CHAT_TILE_ID);
    tileStore.setSession(sessionId, { tileLayout: remaining.length ? next : null, baseLayout: null, expandedTile: null, ...(kind === "tasks" ? {taskViews:[]} : {}), ...(kind === "preview" ? { unifiedNewTabHidden: true } : {}) });
    if (kind === "session" && !poppedOut) void btwControllerRef.current?.onPaneClosed(sessionId, entry.btwSessionId);
    if (kind === "tasks") { const saved = agentOpeners.current.get(sessionId); const savedEl = saved?.elementRef?.deref?.(); const opener = savedEl?.isConnected ? savedEl : saved?.childId ? scope().querySelector(`.source-chat-tile-content [data-agent-thread-id="${CSS.escape(saved.childId)}"] .sag-trigger`) : null; opener?.focus({preventScroll:true}); agentOpeners.current.delete(sessionId); }
  }, []);
  // TR3: a /btw popout (pane "session") holds the child its view shows; a pane window never counts its own popout.
  const isBtwOpenElsewhere = id => splitStore.sideShowing(id) !== null || btwPopoutHolds(popouts, id, { self: PANE_WINDOW });
  const btwPane = useBtwPane({ currentRef, stateRef: latestState, sessionsRef, metadata: sessionMetadata, boot,
    call, rpc, dispatch, tileStore, openPane: openPaneTile, hidePane: closePaneTile, onError: setError, fallback: setSideChat,
    openElsewhere: isBtwOpenElsewhere,
    registered: result => {
      setSessions(list => [result.thread, ...list.filter(thread => thread.id !== result.sessionId)]);
      setSessionMetadata(metadata => ({ ...metadata, [result.sessionId]: result.sessionMetadata }));
    } });
  btwControllerRef.current = btwPane.controller;
  const btwSessionId = tileEntry?.btwSessionId;
  const btwTabs = current ? btwPaneTabs(sessions, sessionMetadata, current, btwSessionId) : [];
  // TR3: the shown child's view for Pop out / tear-off (null for none or a /btw draft: cccc2cf0a W, cc43287c9 EN).
  const btwThreadName = sessions.find(thread => thread.id === btwSessionId)?.name;
  const btwView = btwSessionId ? btwPopoutView({ childId: btwSessionId, meta: sessionMetadata[btwSessionId],
    title: typeof btwThreadName === "string" && btwThreadName ? btwThreadName.replace(/^btw: /, "") : PANE_NAMES.session }) : null;
  const btwViewRef = useRef(null); btwViewRef.current = btwView;
  // The /btw popout's tab strip switched child: main keeps the view it docks back, closes and restores with.
  const btwViewKey = btwView ? `${btwView.sessionId}\u0000${btwView.title}` : "";
  useEffect(() => {
    if (PANE_WINDOW?.pane !== "session" || side !== 0 || !btwViewRef.current || current !== PANE_WINDOW.sessionId) return;
    call("popout-session-view", { sessionView: btwViewRef.current }).catch(() => {});
  }, [btwViewKey, current]);
  // R2-btw NBS-5 (cccc2cf0a KO → shared-11 v_(id, true)): the /btw child the session tile shows is marked read once and,
  // while shown, kept out of the automatic unread mark (x_ in the turn/completed handler). Side 0 binds the host.
  useBtwReadStateHost(side === 0, { metadata: sessionMetadata, update: updateSessionMetadata, onReadError: actionFailed("mark-read"),
    paneShows: id => id === currentRef.current || splitStore.isShown(id),
    reportShown: ids => call("window-side-sessions", { sessions: ids }) });
  const shownBtwChild = (PANE_WINDOW?.pane !== "side-chat" && current && openPanes.has("session") && btwSessionId) || undefined;
  useShownSession(shownBtwChild, true);
  // R4g-btw BT3 (X7-14): the other windows' automatic unread marks skip it too (main.cjs window-side-sessions).
  useReportShownSession(shownBtwChild);
  const closeBtwTab = (id, focus = false) => {
    if (state.active[id] || btwPane.tabPending[id]) return;
    if (id === btwSessionId) {
      const next = nextBtwTab(btwTabs, id, isBtwOpenElsewhere);
      if (next) btwPane.select(current, next.id, { focus });
      else { closePaneTile('session'); return; }
    }
    void btwPane.controller.closeChild(current, id);
  };
  // R3-nested NBS-4 (2.42304.0 cccc2cf0a RO): the side-chat tab menu (LO: Unpin when pinned, Detach to top level when
  // shared-11 df holds) and IO's yield after a Detach from it, A = E(t, D()): the next, then previous tab not shown
  // elsewhere, else the pane closes. Nothing is archived on the way (the detached session is now a top-level one).
  // `order`: the strip before the detach (E runs over the pre-detach x), from SourceBtwTabs.
  const btwTabMenu = btwTabMenuState({ sessions, metadata: shownSessionMetadata, tabs: btwTabs,
    supported: !!boot?.connected && boot?.core?.capabilities?.btwChildSessions === true });
  const yieldBtwTab = (id, focus = false, order = btwTabs) => {
    const next = nextBtwTab(order, id, isBtwOpenElsewhere);
    if (next) btwPane.select(current, next.id, { focus }); else closePaneTile('session');
  };
  const [taskFocus,setTaskFocus]=useState(null);
  const [workflowLoadedSession,setWorkflowLoadedSession]=useState(null);
  const refreshBackgroundRef=useRef(null);
  useEffect(()=>{if(!current){setWorkflowLoadedSession(null);return;}let alive=true;call('workflow-list',{threadId:current}).then(rows=>{if(alive){setWorkflowRuns(old=>rows.reduce(mergeWorkflow,old));setWorkflowLoadedSession(current);}}).catch(e=>{if(alive){setError(e.message);setWorkflowLoadedSession(current);}});return()=>{alive=false;};},[current]);
  const openWorkflow=id=>{changeTileView({taskViews:[]});setTaskFocus('workflow:'+id);openPaneTile('tasks');};
  useEffect(()=>{if(!current||!boot?.connected||session?.archived||session?.otherEngine||foreignCoreOf(session,sessionsCoreRef.current)){refreshBackgroundRef.current=null;return;}let live=true,timer,inFlight=false,recheck=false;const id=current,connectionId=state.approvalConnectionId;
    const shared=backgroundTerminalsSync.read(connectionId,id);
    if(shared)dispatch({type:'backgroundSync',id,connectionId,knownTerminals:shared});
    const offSync=backgroundTerminalsSync.subscribe(data=>{if(live&&data?.connectionId===connectionId&&data.sessions?.[id])dispatch({type:'backgroundSync',id,connectionId,knownTerminals:data.sessions[id]});});
    const poll=async()=>{if(!live)return;if(inFlight){recheck=true;return;}inFlight=true;recheck=false;clearTimeout(timer);const requestId=Symbol('background-read');dispatch({type:'backgroundReadStarted',id,connectionId,requestId});try{const snapshot=await call('background-read',{threadId:id});if(live)dispatch({type:'backgroundSnapshot',id,connectionId,requestId,snapshot});}catch(e){if(live)dispatch({type:'backgroundSnapshot',id,connectionId,requestId,snapshot:{errors:[e.message],terminalsError:e.message,terminals:[]}});}finally{inFlight=false;if(live){if(recheck){recheck=false;void poll();}else{const delay=typeof document!=='undefined'&&document.visibilityState==='hidden'?6000:2000;timer=setTimeout(poll,delay);}}}};
    refreshBackgroundRef.current=()=>{if(live){clearTimeout(timer);void poll();}};
    const onVisibility=()=>{if(live&&!inFlight&&typeof document!=='undefined'&&document.visibilityState==='visible'){clearTimeout(timer);void poll();}};
    document.addEventListener?.('visibilitychange',onVisibility);
    void poll();return()=>{live=false;refreshBackgroundRef.current=null;clearTimeout(timer);document.removeEventListener?.('visibilitychange',onVisibility);offSync();dispatch({type:'backgroundStale',id});};},[current,boot?.connected,state.approvalConnectionId,session?.archived,session?.otherEngine,session?.foreignCore]);
  useEffect(()=>{const bg=current?state.background?.[current]:null;if(bg?.connectionId&&bg.connectionId===state.approvalConnectionId&&bg.knownTerminals&&bg.fresh!==false){const liveIds=new Set((bg.terminals||[]).map(t=>t?.itemId).filter(Boolean));backgroundTerminalsSync.write(bg.connectionId,current,bg.knownTerminals,{liveIds});}},[current,state.approvalConnectionId,state.background?.[current]?.knownTerminals,state.background?.[current]?.terminals,state.background?.[current]?.fresh]);
  const openBackgroundTask=itemId=>{changeTileView({taskViews:[]});setTaskFocus('bash:'+itemId);openPaneTile('tasks');};
  // A task-event row (source-task-event.jsx, L2): the Background tasks pane, on the run its <task-id> names when listed.
  const openTaskEvent=event=>{const task=event?.taskKey?tasks.find(entry=>entry.id===event.taskKey):event?.taskId?tasks.find(entry=>entry.kind==='workflow'&&entry.run?.taskId===event.taskId):null;changeTileView({taskViews:[]});if(task)setTaskFocus(task.id);openPaneTile('tasks');};
  // Finished background commands and agents as Claude's task-event rows at the end of the turn they finished in.
  const bgKnownTerminals=state.background?.[current]?.connectionId===state.approvalConnectionId?state.background[current].knownTerminals||null:null;
  const backgroundItemIds=useMemo(()=>new Set(Object.keys(bgKnownTerminals||{})),[bgKnownTerminals]);
  const taskEventsTurnTimes=state.turnTimes?.[current],taskEventsActiveTurnId=state.active[current];
  const taskEventsKey=useMemo(()=>tasks.map(task=>`${task.id}\0${task.kind}\0${task.status}\0${task.completedAt??''}\0${task.startedAt??''}\0${task.turnId??''}\0${task.itemId??''}\0${task.description??''}\0${task.summary??''}`).join('\n'),[tasks]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const taskEventsByTurn=useMemo(()=>backgroundTaskEventsByTurn(tasks,{items:ownItems,turnTimes:taskEventsTurnTimes,activeTurnId:taskEventsActiveTurnId,backgroundItemIds}),[taskEventsKey,ownItems,taskEventsTurnTimes,taskEventsActiveTurnId,backgroundItemIds]);
  const stopBackgroundTask=async task=>{const expected={connectionId:state.approvalConnectionId,connectionEpoch:state.approvalConnectionEpoch};
    if(task.kind==='workflow')return isModelWorkflow(task.run)?call('rpc',{method:'codeDesktop/workflow/stop',params:{threadId:current,runId:task.run.runId??task.run.id,attemptId:task.run.attemptId},expected}).then(rpcResult):call('workflow-stop',{id:task.run.id});
    if(task.kind==='agent')await call('interrupt',{threadId:task.threadId,turnId:task.turnId,...(task.stoppable===true&&!task.turnId?{threadOnly:true}:{}),expected});
    else {const result=await call('background-terminate',{threadId:current,processId:task.processId,expected});if(!result.terminated)throw Error(t('The process was not terminated.'));const at=Date.now();dispatch({type:'backgroundStopped',id:current,connectionId:expected.connectionId,itemId:task.itemId,processId:task.processId,at});backgroundTerminalsSync.markStopped(expected.connectionId,current,{itemId:task.itemId,processId:task.processId,at});}
  };
  const openAgent = (item, childId, opener) => {
    const sessionId = currentRef.current;
    if (!sessionId || !childId) return;
    const entry = tileStore.getSession(sessionId), views = entry?.taskViews || [];
    const description = agentView(state, item, childId).name;
    const view = {kind:"subagent", threadId:childId, toolId:item.id, ownerId:item.senderThreadId || sessionId, description};
    if (opener && !opener.closest('.sag-pane')) agentOpeners.current.set(sessionId, { elementRef: typeof WeakRef === "function" ? new WeakRef(opener) : null, childId });
    openPaneTile("tasks",sessionId);
    if (views.at(-1)?.threadId !== childId || views.at(-1)?.toolId !== item.id) tileStore.setSession(sessionId,{taskViews:[...views,view].slice(-32)});
  };
  const loadAgent = async (id) => {
    const baselineState = latestState.current;
    const baselineItems=baselineState.items[id],baselineActiveVersion=baselineState.activeVersions?.[id];
    const known=baselineState.threads[id],route=historyRoute(known);
    const response=await rpc("thread/read",historyReadParams(id,known));
    const history=await loadThreadHistory(rpc,{threadId:id,thread:response.thread,route});
    const turns=history.turns || [];
    const settled=!latestState.current.active?.[id] && response.thread?.status?.type !== "active" && !turns.some((turn) => turn?.status === "inProgress");
    const hasSnapshotItems=turns.some((turn) => Array.isArray(turn?.items) && turn.items.length > 0);
    dispatch({type:"hydrate",id,thread:{...response.thread,turns},baselineItems,baselineActiveVersion,...(settled && hasSnapshotItems ? {replaceHistory:true} : {})});
  };
  const setPanel = useCallback((value) => {
    if (value !== null) { openPaneTile(value); return; }
    const id = tileOwnerRef.current;
    if (tileStore.getSession(id)?.tileLayout) tileStore.setSession(id, { tileLayout: null, baseLayout: null, expandedTile: null });
  }, [openPaneTile]);
  const togglePaneTile = (kind) => (openPanes.has(kind) ? closePaneTile(kind) : openPaneTile(kind));
  // Built-in terminal pane (source-terminal-pane.jsx): ⌃` / ⌘J, View › Show/Hide Terminal and the titlebar button, in
  // the chat section of a session or of the New session page (its folder). Opening moves focus into the shell; hiding
  // it from inside hands focus back to the composer. A tab the agent opens (run_in_terminal) shows its session's pane.
  const [terminalFocus, setTerminalFocus] = useState(0);
  const terminalAvailable = section === "new" && !!workdir && !!api?.terminal;
  const effectiveTerminalAvailable = cloudViewActive ? (section === "new" && !!cloudApi) : terminalAvailable;
  const terminalOwner = ownerKeyOf(current ?? null, current ? null : workdir);
  // '!' shell mode through the terminal pane, for a core without its own (shell-mode-model.mjs): a local session only.
  const shellOptions = { terminal: terminalAvailable && !!current };
  const terminalVersion = useSyncExternalStore(terminalStore().subscribe, terminalStore().version, () => 0);
  const terminalBusy = useMemo(() => !!terminalOwner && terminalStore().busy(terminalOwner), [terminalOwner, terminalVersion]);
  // Preview pane (source-preview-pane.jsx): ⇧⌘P, View › Show/Hide Preview, the titlebar button and the agent's preview
  // tools; one per session (a page needs the session's folder). previewRunning draws the titlebar's activity dot.
  // B39 (cf580efe9 fa owner / c5da7eb42 Bd {type: "landing"}): the New session page has its own browser too, owned by
  // its folder ("home:<folder>", as the terminal's owner) and showing "Browse the web" (no session, so no agent).
  const previewOwner = ownerKeyOf(current ?? null, current ? null : workdir);
  const previewAvailable = section === "new" && !!previewOwner && !!api;
  // R2-topbar TT-02 (2.42304.0 c73f45bc3 Rh landing Files): the Code New session page also offers Files on its folder.
  const filesAvailable = section === "new" && !!workdir && (!!session || mode === "code");
  // R3-topbar TT-03 (c73f45bc3 Zh hiddenMainPaneCount → Vh): how many toggles this side's titlebar folded into ⋮.
  const [titlebarHidden, setTitlebarHidden] = useState(0);
  // R4f-rail SR-6 / SR-7 (2.42304.0 cc43287c9 jre → wW): this side's session rail (source-session-rail.jsx useSessionRail,
  // jre's state machine) and its toggle model, jre's `railToggle: on ? bn : void 0` ({ onScreen, raises, panelId,
  // onToggle }), for the titlebar and its ⋮ menu. Jt: a Code session view (presets on, D10; not a pane window); ce: the
  // session section "new" shows; Ee: the core has no history for it; Xt: another tile beside the chat.
  // titlebarRailFolded is the titlebar's report that the toggle folded into ⋮ (wW `railToggle: De ? y : void 0`).
  // g10: the rail re-measures once the frame's fold (narrow viewport, or g10's pane squeeze) has landed (source-session-rail.jsx).
  const frameNarrow = useSyncExternalStore(officialFrameStore.subscribe, () => officialFrameStore.getState().isNarrowViewport === true);
  const sessionRail = useSessionRail({ enabled: mode === "code" && !PANE_WINDOW, sessionId: section === "new" ? current : null,
    sessionNotFound: !!current && historyUnavailable === current, besidePane: openPanes.size > 1, remeasureKey: frameNarrow,
    cloudSessionId: cloudViewActive ? activeCloudSession.id : null });
  // R4i-rail RL2, cc43287c9 Mte `mr = tp(Zn, e => e.railMode)`: no PR band in rail mode (the rail shows the PR rows).
  const railHidesBand = useSessionRailHidesBand(sessionRail);
  const sessionRailToggle = sessionRail.railToggle;
  const [titlebarRailFolded, setTitlebarRailFolded] = useState(false);
  const previewSnapshot = usePreviewSnapshot(previewAvailable ? previewOwner : null, api);
  const previewRunning = (previewSnapshot?.servers ?? []).some(server => ['running', 'starting'].includes(server.status));
  const stoppingTaskIds = useSyncExternalStore(taskRowsStore.subscribe, () => taskRowsStore.stopping(current, "task"), () => taskRowsStore.stopping(current, "task"));
  const stoppingServerIds = useSyncExternalStore(taskRowsStore.subscribe, () => taskRowsStore.stopping(current, "server"), () => taskRowsStore.stopping(current, "server"));
  const currentBg = current && state.background?.[current]?.connectionId === state.approvalConnectionId ? state.background[current] : null;
  const currentBgStarts = current ? state.backgroundStarts?.[current] ?? null : null;
  const sharedTerminals = current && state.approvalConnectionId ? backgroundTerminalsSync.read(state.approvalConnectionId, current) : null;
  const backgroundFresh = currentBg?.fresh !== false;
  const backgroundSettled = !!boot?.connected && !!currentBg && currentBg.fresh !== false && !currentBg.terminalsError && !(currentBg.error && !currentBg.childrenError);
  const workflowsLoaded = workflowLoadedSession === current;
  const sessionLoaded = !loading && !!boot?.connected && !!current && Object.hasOwn(state.items || {}, current);
  const taskStatusFlags = { connected: !!boot?.connected, backgroundFresh, backgroundSettled, workflowsLoaded, sessionLoaded, backgroundSnapshot: currentBg, backgroundStarts: currentBgStarts, sharedTerminals };
  const runningCoreTaskIdsKey = restorableRunningTaskIds(tasks, { snapshot: currentBg, starts: currentBgStarts, sharedKnown: sharedTerminals, backgroundFresh }).join("\0");
  useEffect(() => {
    if (!current || !runningCoreTaskIdsKey) return;
    dismissedTasksStore.restore(current, runningCoreTaskIdsKey.split("\0"));
  }, [current, runningCoreTaskIdsKey]);
  useEffect(() => {
    if (!current || !stoppingTaskIds.size) return;
    const settled = settledStoppingTaskIds(stoppingTaskIds, tasks, {
      connected: !!boot?.connected,
      backgroundSettled,
      workflowsLoaded,
      monitorsLoaded: false,
      sessionLoaded,
    });
    if (settled.length) taskRowsStore.releaseStopping(current, "task", settled);
  }, [current, tasks, stoppingTaskIds, boot?.connected, backgroundSettled, workflowsLoaded, sessionLoaded]);
  useEffect(() => {
    if (!current || !stoppingServerIds.size || previewSnapshot?.sessionId !== current || !Array.isArray(previewSnapshot.servers)) return;
    const settled = [...stoppingServerIds].filter(id => !previewSnapshot.servers.some(server => `preview:${server?.name}` === id && server.status !== "failed" && server.status !== "stopped"));
    if (settled.length) taskRowsStore.releaseStopping(current, "server", settled);
  }, [current, previewSnapshot, stoppingServerIds]);
  const previewReopening = useRef(false);
  const canReopenPreview = previewAvailable && previewSnapshot?.canReopenTab && (openPanes.has('preview') || previewSnapshot.lastTabClosed);
  const toggleTerminalPane = () => {
    if (!effectiveTerminalAvailable) return;
    if (!openPanes.has("terminal")) { openPaneTile("terminal"); setTerminalFocus(nextTerminalFocusRequest()); return; }
    const inside = !!document.activeElement?.closest?.(TERMINAL_FOCUS_SELECTOR);
    closePaneTile("terminal");
    // This side's composer (split view: never the other side's).
    if (inside) requestAnimationFrame(() => (cloudViewActiveRef.current ? cloudTextarea.current : scope().querySelector(".source-chat-tile-content .ProseMirror"))?.focus({ preventScroll: true }));
  };
  const openCloudTerminalTile = useCallback((id, { pickerHint = undefined } = {}) => {
    if (!id) return;
    openPaneTile("terminal", `cloud:${id}`);
    setTerminalFocus(nextTerminalFocusRequest());
    if (pickerHint !== undefined) {
      setCloudPickerHints((prev) => (prev[id] === pickerHint ? prev : { ...prev, [id]: pickerHint }));
    }
  }, [openPaneTile]);
  // "Open in terminal" (the git band's folder menu, a Files tree folder): a tab in the built-in pane in that folder, as
  // the official app does (git-status-card wt = openTerminalTab); Terminal.app only where there is no pane.
  const openTerminalIn = async (dir) => {
    if (!terminalAvailable || typeof dir !== "string" || !dir) return call("open-terminal", { cwd: dir || workdir });
    const sessionId = currentRef.current ?? null, homeWorkspace = sessionId ? null : workdir, owner = ownerKeyOf(sessionId, homeWorkspace);
    // Listed first, so the pane opening doesn't also start its default tab.
    await terminalStore().load(owner, sessionId, homeWorkspace).catch(() => null);
    await terminalStore().create(owner, sessionId, homeWorkspace, {}, { cwd: dir });
    openPaneTile("terminal");
    setTerminalFocus(nextTerminalFocusRequest());
  };
  // A transcript shell block's "Run in terminal": a new tab of this side's terminal pane in the session folder, with
  // the command typed in (code-block-actions.mjs).
  const runInTerminal = useCallback(async (text, language) => {
    const command = terminalCommandText(text, language);
    if (!command) return;
    const sessionId = currentRef.current ?? null, homeWorkspace = sessionId ? null : workdir, owner = ownerKeyOf(sessionId, homeWorkspace);
    await terminalStore().load(owner, sessionId, homeWorkspace).catch(() => null);
    const info = await terminalStore().create(owner, sessionId, homeWorkspace, {});
    openPaneTile("terminal");
    terminalStore().input(info.id, command);
  }, [workdir, openPaneTile]);
  // B20: a transcript code block's Run (c11959232 terminalRun "ur", c19e90103 Bg): the command is typed at an idle
  // prompt of this side's terminals (a new tab when none is), its output streams into the block, and the pane opens
  // without taking focus (c03935b01 Vt, requestQuietOpen). When the composer could take it, the run is a bash turn
  // instead: a tab of its own, and the output goes to the model when it ends (cc43287c9 sb/oh, runCodeBlockTurn).
  const codeBlockTurn = useRef(null);
  const codeBlockArmed = mode === "code" && !!current && terminalAvailable && !!boot?.connected && !session?.archived;
  const codeBlockCore = coreName(boot?.core);
  const codeBlockActions = useMemo(() => {
    if (!terminalAvailable) return null;
    const store = terminalStore();
    return {
      sessionKey: current ?? `home:${workdir}`, powerShell: false,
      inlineRun: store.inlineRun, subscribeInline: store.subscribeInline, runRecord: store.runRecord,
      run: (id, command) => {
        // c11959232 ur (Qo): no run starts while a bash turn's run is going (its output still has to reach the model).
        const going = store.inlineRun();
        if (bashTurnRunGoing(going, store.runRecord)) { toasts?.add(t("A shell command is already running"), { variant: "danger" }); return; }
        const sessionId = currentRef.current ?? null, homeWorkspace = sessionId ? null : workdir;
        store.runInline({ id, sessionId, homeWorkspace, command,
          onTab: () => { if (runOpensPane({ captured: false })) openPaneTile("terminal"); } }).catch(() => null);
      },
      cancel: () => store.cancelInlineRun(),
      openInTerminal: (id) => {
        const tab = store.inlineTab(id);
        if (tab) store.select(tab.owner, tab.id);
        openPaneTile("terminal");
        setTerminalFocus(nextTerminalFocusRequest());
      },
      bashTurn: codeBlockArmed ? { target: codeBlockCore, run: (id, command) => { void codeBlockTurn.current?.(id, command); } } : null,
    };
  }, [terminalAvailable, current, workdir, openPaneTile, codeBlockArmed, codeBlockCore, toasts]);
  useEffect(() => terminalStore().onOpened((event) => {
    if (typeof event?.sessionId === "string" && event.sessionId) openPaneTile("terminal", event.sessionId);
  }), [openPaneTile]);
  const changeTileLayout = useCallback((next, changedKeys) => {
    const id = tileOwnerRef.current;
    const flexByKind = tileStore.getState().lastPaneFlexByKind;
    const remembered = rememberPaneFlex(next, changedKeys, flexByKind);
    if (remembered !== flexByKind) tileStore.setGlobal({ lastPaneFlexByKind: remembered });
    tileStore.setSession(id, { tileLayout: next });
  }, []);
  // A reopened layout whose chat was dragged below its 320 px minimum (SourceTileLayout restoreKey), saved for the
  // session it was read for.
  const restoreTileLayout = useCallback((next, owner) => { tileStore.setSession(owner, { tileLayout: next }); }, []);
  const toggleExpandTile = useCallback((kind) => {
    const id = tileOwnerRef.current, entry = tileStore.getSession(id);
    if (!entry?.tileLayout) return;
    if (entry.expandedTile === kind) { tileStore.setSession(id, { tileLayout: entry.baseLayout ?? entry.tileLayout, baseLayout: null, expandedTile: null }); return; }
    const base = baseTileLayout(entry);
    if (!tileIds(base).has(kind)) return;
    tileStore.setSession(id, { tileLayout: fromSpec({ direction: "row", children: [kind] }), baseLayout: base, expandedTile: kind });
  }, []);
  const moveTileEdge = useCallback((kind, edge) => {
    const id = tileOwnerRef.current, entry = tileStore.getSession(id);
    if (!entry?.tileLayout) return;
    tileStore.setSession(id, { tileLayout: moveTileToEdge(baseTileLayout(entry), kind, edge), baseLayout: null, expandedTile: null });
  }, []);
  const changeTileView = useCallback((patch) => { tileStore.setSession(tileOwnerRef.current, patch); }, []);
  // Pop-out (official Ix/tear-off: requestPopOut -> openPopout -> closeSidePane).
  // The tile leaves the layout only after the window was actually created.
  const popoutTile = useCallback(async (kind, position = null) => {
    const id = currentRef.current;
    if (!id) return false;
    if (kind === "files" && guardFileEdits(() => popoutTile(kind, position), { sessionId: id })) return false;
    // TR3 (cccc2cf0a XO): the /btw tile pops out with the child it shows (sessionView).
    const btw = kind === "session" ? btwPopoutRequest({ parentId: id, view: btwViewRef.current, position }) : null;
    if (kind === "session" && !btw) return false;
    try {
      await call("popout-open", btw ?? { sessionId: id, pane: kind, position });
      closePaneTile(kind, id, { poppedOut: true });
      return true;
    } catch (error) { setError(error.message); return false; }
  }, [closePaneTile]);
  const tearOffTile = useCallback((tileId, screen) => {
    // B27 (c03935b01 $a): Tasks and Terminal tear off too; the Preview's popout is behind a flag in the reference (eo).
    if (!PANE_KINDS.includes(tileId) || tileId === "preview" || !api || !currentRef.current) return false;
    // TR3 (cc43287c9 `a==="session"&&EN(o.sessionView?.sessionId)!==void 0)return!1`): only a /btw draft stays.
    if (tileId === "session" && !btwViewRef.current) return false;
    // W14-code cccc-20: the Runs pane has no pane window (main.cjs POPOUT_KINDS).
    if (tileId === "runs") return false;
    popoutTile(tileId, { x: Math.round(screen.x - 120), y: Math.round(screen.y - 14) });
    return true;
  }, [popoutTile]);
  const chatAnchor = useMemo(() => {
    const root = displayLayout.root;
    const last = root.children[root.children.length - 1];
    return root.direction === "row" && last?.kind === "tile" && last.tileId === CHAT_TILE_ID && root.children.length > 1 ? "right" : "left";
  }, [displayLayout]);
  const tileDefs = useMemo(() => [{ id: CHAT_TILE_ID, name: t("Chat"), overflowMin: { width: 320, anchor: chatAnchor } }, ...PANE_KINDS.map((id) => ({ id, name: PANE_NAMES[id] ?? id }))], [chatAnchor]);
  // A pane window shows one session's data, pushed by the Apps that hold that session: split sides and other windows
  // that never opened it have nothing for it and must not overwrite the popped-out pane with an empty one.
  const holdsSession = (id) => state.items[id] !== undefined || state.plans[id] !== undefined || state.planDocs?.[id] !== undefined;
  // B22 (cccc2cf0a Xh o = xs(id) || permissionMode === "plan"): the Plan pane takes comments while a plan review waits
  // for the session (its own request or a sub-agent's, ownerThreadId) or while the session is in Plan.
  const planReviewPending = (id) => !!id && boot?.connected !== false && state.connected !== false && state.approvals.some((request) => isPlanReviewRequest(request)
    && (request.params?.threadId ? ownerThreadId(state, request.params.threadId) === id : id === current));
  const planCommentsOpen = (id) => planCommentsEnabled({ pendingReview: planReviewPending(id), permission: id === current ? effectivePermission : null });
  // The plan comments go along (and again whenever they change), so the pane window shows the ones this window holds.
  useEffect(() => {
    const sync = () => {
      for (const entry of popouts) if (entry.pane === "plan" && holdsSession(entry.sessionId))
        call("popout-sync", { sessionId: entry.sessionId, pane: "plan", data: { plan: state.plans[entry.sessionId] ?? null, document: state.planDocs?.[entry.sessionId] ?? null,
          commentsEnabled: planCommentsOpen(entry.sessionId) }, comments: planCommentsStore.get(entry.sessionId) }).catch(() => {});
    };
    sync();
    return popouts.some((entry) => entry.pane === "plan") ? planCommentsStore.subscribe(sync) : undefined;
  }, [popouts, state.plans, state.planDocs, state.approvals, state.connected, boot?.connected, current, effectivePermission]);
  const prevPlanDocsRef = useRef(state.planDocs);
  useEffect(() => {
    const prev = prevPlanDocsRef.current || {};
    const next = state.planDocs || {};
    for (const [id, doc] of Object.entries(next)) {
      if (prev[id] && doc && prev[id] !== doc) planCommentsStore.clear(id);
    }
    prevPlanDocsRef.current = next;
  }, [state.planDocs]);
  // A popped-out Changes pane outside a git repo shows the same session diff as the docked one (turn diff, else edits).
  const popoutDiffsSent = useRef(new Map());
  useEffect(() => {
    const sent = popoutDiffsSent.current, live = new Set();
    for (const entry of popouts) if (entry.pane === "changes" && holdsSession(entry.sessionId)) {
      const sessionItems = state.items[entry.sessionId];
      const diff = state.diffs[entry.sessionId] || fileChangesDiff(sessionItems, { cwd: state.threads?.[entry.sessionId]?.cwd || workdir }) || null;
      live.add(entry.sessionId);
      if (sent.has(entry.sessionId) && sent.get(entry.sessionId) === diff) continue;
      sent.set(entry.sessionId, diff);
      call("popout-sync", { sessionId: entry.sessionId, pane: "changes", data: { diff } }).catch(() => {});
    }
    for (const id of [...sent.keys()]) if (!live.has(id)) sent.delete(id);
  }, [popouts, state.items, state.diffs, state.threads, workdir]);
  const openFileRef = useCallback((ref) => {
    if (!ref || typeof ref.path !== "string") return;
    // B27: a pane window has no Files pane; the window showing the session opens the file (main.cjs popout-open-file).
    if (PANE_WINDOW) { call("popout-open-file", { ref: { path: ref.path, line: ref.line, endLine: ref.endLine } }).catch(() => {}); return; }
    setPanel("files");
    setFileRequest({ path: ref.path, line: ref.line, endLine: ref.endLine, sequence: Date.now() + Math.random() });
  }, []);
  function requestFileSearch(mode = "filter") {
    if(!session||!workdir||section!=="new"||settings||actionDialog||rename||whatsNew||layerOpen())return;
    openPaneTile("files");
    setFileRequest({filter:mode,sequence:Date.now()+Math.random()});
  }
  // The ⌘K search's 'Start a session' row (official palette 'Write a message…' + Send): the text goes to the Home composer
  // and is sent there, in the Home folder, core and mode, as a Home send would.
  const pendingSearchSend = useRef(null);
  // w13-close-cowork-ui scheduled-03 (ccd3f68fe nu `y({prompt:t.text,title:m.formatMessage($l[e.title]),…})`): a Scheduled
  // page template's task is created under the template's title; the send names the new session with it.
  const pendingSearchTitle = useRef(null);
  const startSessionFromSearch = (text, surface, { title } = {}) => {
    if (!text || settings) return;
    pendingSearchSend.current = text;
    pendingSearchTitle.current = typeof title === "string" && title.trim() ? title.trim() : null;
    navigate(null, surface ? { surface } : undefined); // surface: a Scheduled page template's Cowork task (w13-close-cowork-ui)
    // After the Home view restored its own draft: the search text replaces it; an unsent one is dropped after a moment.
    setTimeout(() => setDraft(text), 0);
    setTimeout(() => { if (pendingSearchSend.current === text) { pendingSearchSend.current = null; pendingSearchTitle.current = null; } }, 3000);
  };
  useEffect(() => {
    const text = pendingSearchSend.current;
    if (!text || current || draft !== text) return;
    const title = pendingSearchTitle.current;
    pendingSearchSend.current = null;
    pendingSearchTitle.current = null;
    void send(title ? { title } : undefined);
  });
  // File › Open File… (⌘O): a file in the open session's folder opens in its Files pane; any other starts a session draft
  // in the file's folder and opens it once that session starts (pendingFileOpen).
  const pendingFileOpen = useRef(null);
  async function openFileFromMenu() {
    try {
      const picked = await call("open-file-dialog", { inside: session && workdir ? workdir : undefined });
      if (!picked?.path) return;
      if (picked.inside && session) { openFileRef({ path: pathChoices(picked.path, workdir)?.relative || picked.path }); return; }
      pendingFileOpen.current = picked;
      navigate(null);
      setCwd(picked.folder);
      toasts?.add(t("Send a message to start a session in {folder}. {file} opens in Files when it starts.", { folder: picked.folder.split("/").pop() || picked.folder, file: picked.path.split("/").pop() }));
    } catch (error) { setError(error.message); }
  }
  useEffect(() => {
    const pending = pendingFileOpen.current;
    if (!pending || !current || !workdir || !session) return;
    if (pending.path !== workdir && !pending.path.startsWith(`${workdir}/`)) return;
    pendingFileOpen.current = null;
    const timer = setTimeout(() => openFileRef({ path: pathChoices(pending.path, workdir)?.relative || pending.path }), 0);
    return () => clearTimeout(timer);
  }, [current, workdir, session]);
  // A request is consumed by the pane that handled it and never replayed on a
  // later remount (pane closed and reopened, Plan/Changes tab, other session).
  const consumeFileRequest = useCallback((sequence) => {
    setFileRequest((request) => (request && request.sequence === sequence ? null : request));
  }, []);
  useEffect(() => { setFileRequest(null); }, [current]);
  // Changes-pane file header actions (c219730b0 Ze/$e over aa, panes-diff-view-current.js:3700-3774).
  // Diff paths are relative to the root the patch came from: the Git toplevel
  // (workspace-git-status cwd) or, for Codex turn diffs, the session workdir.
  // Open file follows the transcript chip path (openFileRef -> Files pane
  // preview tab), relative to the workdir when inside it. Copy is c3e58cab4
  // (addSuccess "Copied to clipboard." after the write); Attach as context is
  // c856385e2 Hn attachFileToChat over the composer's real path-referenced file
  // attachment (stageFiles -> mention), as the paste/drop referenced lane does.
  const diffRoot = gitStatus?.isRepo ? gitStatus.cwd : workdir;
  const diffFileActions = {
    root: diffRoot,
    onCopy: (text) => copyWithToast(text, t("Copied to clipboard.")),
    // W14-code r6 pierre: the official Changes body's ⌘-click on a line number opens the file at that line (c44d00c7f Wl
    // `e(i, c ? Vl(c, o) : o)`); a header's Open file passes no line.
    onOpenFile: (filePath, line) => {
      const absolute = absoluteDiffPath(diffRoot, filePath);
      if (!absolute) return;
      openFileRef({ path: pathChoices(absolute, workdir)?.relative || absolute, ...(Number.isInteger(line) && line > 0 ? { line } : {}) });
    },
    onAttachFile: (filePath) => {
      const absolute = absoluteDiffPath(diffRoot, filePath);
      if (absolute) attachFilePath(absolute);
    },
    // B34 View image (cccc2cf0a Gb: local repository diffs only): one side of a changed image in the shown scope.
    ...(gitStatus?.isRepo ? { fetchImage: ({ path, side }) => call("workspace-git-image", { cwd: workdir, sessionId: current, path, side,
      scope: diffScope.param, ...(diffScope.base ? { base: diffScope.base } : {}) }) } : {}),
    // fetchFilePatch (R4i-files FI2) is attached below, after diffScope is declared (render-tdz).
  };
  function attachFilePath(absolute) { if(absolute)attachFilePaths([absolute]); }
  function attachFilePaths(paths,directories=[]) {
    if (!paths?.length || paths.length>100) return;
    stageAttachments((entries) => {
      const staged = stageFiles(entries, paths.map(absolute=>({ name: attachmentBasename(absolute), path: absolute, type: "", ...(directories.includes(absolute)?{isDirectory:true}:{}) })), { imagesAllowed, imageNotice });
      let next = staged.entries;
      for (const entry of staged.added) if (entry.kind === "image") next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
      return { entries: next, notices: staged.notices };
    });
  }
  // cc43287c9 Hm (:39615-39660): every folder the composer takes in (Add › Add folder, a pasted or dropped folder).
  // planFolderIntake decides: a draft keeps an outside folder as an extra folder (Zd → nu); otherwise a folder chip,
  // and in a session an outside folder is granted too (addDirectories → the session's additionalFolders, which
  // codeDesktop/thread/permissions hands the core). A refused grant takes its chips back (CNiYa5WL8N).
  async function addFolderPaths(paths) {
    const owner = currentRef.current;
    const plan = planFolderIntake(paths, { workdir, sessionOpen: !!owner });
    if (plan.draftFolders.length) setAdditionalFolders((list) => [...new Set([...list, ...plan.draftFolders.filter((dir) => dir !== cwd)])]);
    // Hm removes only the chips it just made (by id); staging dedupes by path, so a folder chip already attached stays.
    const attached = new Set(attachments.filter((entry) => entry.isDirectory).map((entry) => entry.path));
    if (plan.chips.length) attachFilePaths(plan.chips, plan.chips);
    if (!plan.grant.length || !owner) return;
    try {
      const next = [...new Set([...additionalFolders, ...plan.grant])];
      setAdditionalFolders(next);
      await updateSessionMetadata(owner, { additionalFolders: next });
      // addDirectories grants the live session at once: a running turn on a core with live permissions gets the folders
      // now (as the mode-change effect does); otherwise the next turn/start carries them.
      if (running && livePermissions && boot?.connected && resumed.current.has(owner) && currentRef.current === owner)
        rpc("codeDesktop/thread/permissions", { threadId: owner, ...turnPermissionParams({ permission: effectivePermission, mode, cwd: workdir || cwd, additionalFolders: next, ...permissionHints() }) }).catch((e) => setError(e.message));
    } catch (error) {
      // QG: onDenied runs only while this session is still the current one (the composer state belongs to it).
      if (currentRef.current !== owner) return;
      const before = new Set(additionalFolders);
      setAdditionalFolders((list) => list.filter((dir) => before.has(dir) || !plan.grant.includes(dir)));
      setAttachments((entries) => entries.filter((entry) => !(entry.isDirectory && plan.grant.includes(entry.path) && !attached.has(entry.path))));
      const message = folderGrantError(plan.grant.length);
      if (toasts) toasts.add(message, { variant: "danger" }); else setError(error?.message || message);
    }
  }
  // cc43287c9 $m (:39668-39688): Add › Add folder opens the 'Add folder to session' picker and adds the folder; it
  // never changes the session's own folder. Absent without a working folder (zN pushes no row then).
  async function addFolderFromMenu() {
    const owner = currentRef.current;
    try {
      const dir = await call("folder", { additional: true });
      if (dir && currentRef.current === owner) { await addFolderPaths([dir]); textarea.current?.focus(); }
      // $m awaits the picker with no catch (a local session shows no failure copy; QWjSZCMRyP is the remote branch's):
      // a failed picker is only logged.
    } catch (error) { console.warn("Add folder to session failed", error); }
  }
  // A pasted or dropped path is checked by the /add-dir route (main 'folder' with a path: realpath, must be a
  // directory, then an approved workspace root); null for anything that is not a folder.
  function resolveFolderPaths(paths) {
    return Promise.all(paths.map((folder) => call("folder", { additional: true, path: folder }).catch(() => null)));
  }
  // cc43287c9 sg (:42384-42395, paste and folderDrop): a draft without a working folder takes the first folder as its
  // working folder (Id); otherwise the folders go through addFolderPaths (Hm).
  async function addFolderFiles(files) {
    const paths = files.map((file) => (typeof api?.pathForFile === "function" ? api.pathForFile(file) : "")).filter(Boolean);
    if (!paths.length) return;
    const owner = currentRef.current;
    const folders = (await resolveFolderPaths(paths)).filter(Boolean);
    if (currentRef.current === owner) takeFolderPaths(folders);
  }
  function takeFolderPaths(paths) {
    const plan = planFolderPaste(paths, { draft: !currentRef.current, workdir, sessionOpen: !!currentRef.current });
    if (!plan) return;
    if (plan.workingFolder) setCwd(plan.workingFolder);
    else void addFolderPaths(paths);
    requestAnimationFrame(() => textarea.current?.focus());
  }
  // Paste/drop intake: a path-backed entry with no MIME type may be a Finder folder the clipboard did not mark as a
  // directory, so it is checked on disk first and takes the folder route when it is one; everything else stages as before.
  async function stageComposerIntake(files, options = {}) {
    const unknown = files.map((file) => ({ file, path: !file.type && typeof api?.pathForFile === "function" ? api.pathForFile(file) : "" })).filter((item) => item.path);
    const owner = currentRef.current;
    const resolved = unknown.length ? await resolveFolderPaths(unknown.map((item) => item.path)) : [];
    if (currentRef.current !== owner) return;
    const folders = unknown.map((item, index) => ({ ...item, real: resolved[index] })).filter((item) => item.real);
    const rest = folders.length ? files.filter((file) => !folders.some((item) => item.file === file)) : files;
    if (rest.length) stageComposerFiles(rest, options);
    if (folders.length) takeFolderPaths(folders.map((item) => item.real));
  }
  // 'Attach selection/message as context' (scroll-messages-current.js:33677-33686 S; cc43287c9-BMbiZYzF.js:32293-32305
  // ju). The source adds a context snippet to the composer and schedules its focus: the text becomes a Quote snippet
  // pill (addSnippet; sent ahead of the message as a Markdown quote), and the editor takes focus. The second argument
  // names the caller ('transcript'; the Files pane in B11); it does not change the snippet.
  // eslint-disable-next-line no-unused-vars
  const attachQuoteToDraft = useCallback((text, source = "transcript") => {
    const snippet = quoteBlock(text) ? makeSnippet(text) : null;
    if (!snippet) return false;
    setAttachments((entries) => addSnippet(entries, snippet));
    // R2-composer cc43287c9 :43844 (selection reply Af): ignoreStrayEnter() then scheduleFocus() (composer-focus-handoff.mjs).
    selectionReplyFocus({ composer: () => textarea.current });
    return true;
  }, []);
  // The terminal pane's "Attach selection as context" (⇧⌘L, its body menu): the selected output becomes a context
  // snippet pill in the composer (Claude's attachAsContext), and the composer takes focus.
  const attachTerminalOutput = useCallback((text, metadata) => {
    const snippet = makeSnippet(text, metadata);
    if (!snippet) return;
    setAttachments((entries) => addSnippet(entries, snippet));
    requestAnimationFrame(() => textarea.current?.focus());
  }, []);
  // 'Add to prompt' from a pane (inline-comments.mjs addToPrompt: plan comments, changed-line comments): a context
  // snippet pill (Claude's addSnippet), sent ahead of the message; the composer takes focus.
  // The side that takes it cancels the event, so addToPrompt reports that the comment landed.
  useEffect(() => {
    const add = (event) => {
      if (!splitActiveRef.current || event.defaultPrevented) return;
      const snippet = makeSnippet(typeof event?.detail?.text === "string" ? event.detail.text.trim() : "");
      if (!snippet) return;
      event.preventDefault();
      setAttachments((entries) => addSnippet(entries, snippet));
      requestAnimationFrame(() => textarea.current?.focus());
    };
    window.addEventListener(ADD_TO_PROMPT_EVENT, add);
    return () => window.removeEventListener(ADD_TO_PROMPT_EVENT, add);
  }, []);
  // 'Add to prompt' relayed from a pane window (main.cjs popout-add-to-prompt → "add-to-prompt"): the side showing that
  // session takes the queued text as snippets, now or when it opens the session.
  useEffect(() => {
    const take = (sessionId) => {
      if (!sessionId || sessionId !== currentRef.current || !promptAdditions.has(sessionId)) return;
      const snippets = promptAdditions.takeEntries(sessionId).map((entry) => makeSnippet(entry.text, entry.meta)).filter(Boolean);
      if (!snippets.length) return;
      setAttachments((entries) => snippets.reduce((next, snippet) => addSnippet(next, snippet), entries));
      requestAnimationFrame(() => textarea.current?.focus());
    };
    take(current);
    const unsubscribe = promptAdditions.subscribe(take);
    // R4f-popout F3 (layout-04): this side's composer reports its live draft for the session it shows (2.42304.0 Bo/Uo),
    // which the relay reads before a pane window's comment lands (popout-r4f-relay.mjs Vo).
    const unregister = PANE_WINDOW ? () => {} : paneComposers.register(current, () => liveComposer.current);
    return () => { unsubscribe(); unregister(); };
  }, [current]);
  const actionPending = operationPending(operation);
  // boot.core (main.cjs connect): engine and capabilities from initialize.
  // A start that failed reports no core (main.cjs init {connected:false, config}): name the chosen core, not Codex.
  const engine = bootEngine(boot);
  const unsupportedMethods = boot?.core?.capabilities?.unsupportedMethods;
  const steerSupported = canSteerCore(boot?.core);
  const sessionsShareable = !!boot?.connected && boot?.core?.capabilities?.threadShare === true;
  // Plan/chat/review mode hint for the DeepSeek core (permission-policy.mjs); Codex gets none.
  // networkAccess rides along to turnPermissionParams (threadPermissionParams ignores it): Settings › Code ›
  // Sandbox network access lets workspace-write commands reach the network, a local proxy included.
  const permissionHints = () => {
    const liveBoot = bootRef.current ?? boot;
    return { hints: coreSupports(liveBoot?.core, "permissionHints"), afterPlan: afterPlan.current, networkAccess: liveBoot?.config?.sandboxNetworkAccess === true,
      autoReview: liveBoot?.core?.capabilities?.autoReview === true };
  };
  // Mode, Model and Effort stay usable during a turn (c360a9e1c-GPs-MV9u.js:4544-4575, :4942, :2829): the source
  // applies a mode change to the live session. A core that lists capabilities.livePermissions (the DeepSeek bridge)
  // takes the turn/start permission params for the running thread at once (codeDesktop/thread/permissions →
  // applyPermissions); Codex has no such request, so there the change goes out with the next turn/start. Model and
  // effort always apply from the next turn/start or steer.
  const livePermissions = boot?.core?.capabilities?.livePermissions === true;
  const appliedMode = useRef(null);
  useEffect(() => {
    const key = `${current}\u0000${effectivePermission}\u0000${mode}`, previous = appliedMode.current;
    appliedMode.current = key;
    if (previous === null || previous === key || !previous.startsWith(`${current}\u0000`)) return;
    // Main keeps the session's Mode for the work it starts by itself (a recorded Bypass auto-approving the app's tools,
    // Monitor / scheduled / workflow turns): Bypass counts only while it is this session's Mode.
    if (current) void call("session-permission", { threadId: current, permission: effectivePermission, mode }).catch(() => {});
    if (!current || !running || !boot?.connected || !resumed.current.has(current)) return;
    const refused = (e) => { if (mode === "code" && toasts) toasts.add(t("Permission mode couldn’t be changed. You can try again."), { variant: "danger" }); else setError(e.message); };
    const params = turnPermissionParams({ permission: effectivePermission, mode, cwd: workdir || cwd, additionalFolders, ...permissionHints() });
    if (!livePermissions) {
      // Codex starts a queued message (thread/queue/add) by itself with the thread's sticky turn settings: the new
      // Mode is set as the thread's setting for its next turns (thread/settings/update), so a message queued while
      // this turn runs runs with the Mode the composer shows, not the running turn's.
      if (coreForEngine(boot?.core?.engine).id !== "codex" || coreSupports(boot?.core, "permissionHints")) return;
      rpc("thread/settings/update", { threadId: current, approvalPolicy: params.approvalPolicy, approvalsReviewer: params.approvalsReviewer, sandboxPolicy: params.sandboxPolicy }).catch(refused);
      return;
    }
    // W14-code composer-08 (c227f4d5e RR ODzSENH0LC): a live mode change the core refuses is a danger toast.
    rpc("codeDesktop/thread/permissions", { threadId: current, ...params }).catch(refused);
  }, [current, effectivePermission, mode]);
  // Skills in '/' (cc183b3ab-BNeMUZS1.js:619-700): the user-invocable skills of the Customize catalog
  // (customize-store, skills/list; customize-model skillInvocable); session-command-model.mjs keeps the ones with a slash name.
  const customizeSnapshot = useSyncExternalStore(customizeStore.subscribe, customizeStore.getSnapshot, customizeStore.getSnapshot);
  const workflowState = useMemo(() => resolveWorkflowSettings({ config: boot?.config || {}, env: boot?.workflowEnv || {}, managed: boot?.workflowManaged || {}, parallelism: boot?.workflowParallelism ?? 4 }),
    [boot?.config, boot?.workflowEnv, boot?.workflowManaged, boot?.workflowParallelism]);
  // A row that runs the core's own workflow tool (requiresWorkflowTool: MiMo's /deep-research) is left out while the
  // session withholds that tool: Dynamic workflows off, or OpenClaude Desktop's engine chosen for this core.
  const coreWorkflowToolOn = workflowState.enabled && workflowEngine(boot?.core, boot?.config?.workflowEngines) === "agent";
  const offeredSkills = useMemo(() => customizeSnapshot.skills.skills.filter((row) => row.requiresWorkflowTool !== true || coreWorkflowToolOn), [customizeSnapshot.skills.skills, coreWorkflowToolOn]);
  const commandSkills = useMemo(() => offeredSkills.filter(skillInvocable)
    .map((row) => ({ name: row.skillName || row.name, description: row.description, path: row.path, argumentHint: row.argumentHint || "" })), [offeredSkills]);
  // Custom slash commands (C3): <userData>/commands and <workdir>/.code-desktop/commands via custom-commands-store.mjs
  // (main custom-commands.cjs watches both folders); rows merged with built-in > project > global > skills precedence.
  const customCommandsSnapshot = useSyncExternalStore(customCommandsStore.subscribe, customCommandsStore.getSnapshot, customCommandsStore.getSnapshot);
  const customCommandsPrefs = JSON.stringify(normalizeCustomCommands(boot?.config?.customCommands));
  useEffect(() => { if (boot) customCommandsStore.load(workdir || cwd, { force: true }); }, [workdir, cwd, customCommandsPrefs, !!boot]);
  const customCommandsEntry = customCommandsSnapshot.entries[workdir || cwd || ""];
  const customCommands = useMemo(() => customCommandsEntry ? mergeCommands({ global: customCommandsEntry.global, project: customCommandsEntry.project,
    builtinIds: sessionCommands.flatMap((entry) => [entry.id, ...(entry.aliases || [])]), skillNames: commandSkills.map((skill) => skill.name) }) : [], [customCommandsEntry, commandSkills]);
  // Saved workflows as /<name> while OpenClaude Desktop's engine runs this core's workflows (loaded below workflowState).
  const [savedWorkflowRows, setSavedWorkflowRows] = useState([]);
  const commandContext = { current, archived:session?.archived, connected:!!boot?.connected && !state.approvalClosed,
    loading, running, sending, pending:actionPending, hasHistory:items.length > 0, unsupportedMethods, skills: commandSkills, customCommands: savedWorkflowRows.length ? [...customCommands, ...savedWorkflowRows] : customCommands,
    // '/compact [instructions]' is offered only where the core takes them (session-command-model sessionCommandHint).
    compactInstructions: coreSupports(boot?.core, "compactInstructions"),
    // /usage's description (session-command-model sessionCommandDescription): a per-token core has no plan limits.
    perTokenBilling: coreSupports(boot?.core, "perTokenBilling"),
    // E81 (overrides D29): subtaskCommand is appFeatures.sideSessions, the main process GrowthBook 2371478310 that the
    // 3.6556.2 desktop's static defaults (jPKPzV-P Uon / Hon) force on with no account, so /subtask is listed; the run is
    // r3b-tasks-subtask.mjs over the host fork (cc43287c9 Ec `t === "subtask"`, caec4a2d4 sendInBackground).
    subtaskCommand: true };
  // The '/' list's loading skeleton and 'Type / again to retry' header (c5cd1b4dc :3586-3625): the skills (skills/list)
  // and the custom commands (custom-commands-store), each a real load; a retry asks again for the ones that failed.
  {
    const listState = slashListState({ skills: boot?.connected ? customizeSnapshot.skills : null, customCommands: customCommandsEntry ?? null });
    commandContext.commandsLoading = listState.loading;
    commandContext.commandsFailed = listState.failed;
    commandContext.retryCommands = () => {
      if (customizeSnapshot.skills.status === "error" && boot?.connected) customizeStore.loadSkills({ cwd: workdir || cwd, force: true });
      if (customCommandsEntry?.status === "error") customCommandsStore.load(workdir || cwd, { force: true });
    };
  }
  // Settings › Models per-model options (model-names-model.mjs): display names, default effort and image input, keyed on
  // the running core's id; every model menu, button and row reads this list.
  const modelNamesCore = bootModelsCoreId(boot);
  const models = useMemo(() => namedModels(boot?.models || [], boot?.config, modelNamesCore), [boot?.models, boot?.config?.modelSettings, boot?.config?.modelNames, modelNamesCore]);
  const chosen = models.find((m) => m.model === model);
  // OpenCode's catalog spans providers (Zen, Claude, OpenAI, imported ones): its model menus list them first, each one's
  // models in a submenu (model-menu-model.mjs modelProviderGroups).
  const modelMenuByProvider = coreForEngine(boot?.core?.engine).id === "opencode";
  // A saved model the current core does not list (a Codex model on the DeepSeek core) or a
  // catalog that arrived after init falls back to the catalog default instead of "Default model".
  // A model removed in Settings › Models (removedByUser) is left the same way, for the default or the first one kept.
  useEffect(() => {
    if (!models.length || models.some((m) => m.model === model && !m.removedByUser)) return;
    const kept = models.filter((m) => !m.removedByUser && !m.hidden);
    const fallback = kept.find((m) => m.isDefault) || kept[0] || models.find((m) => m.isDefault) || models[0];
    if (fallback.model === model) return;
    setModel(fallback.model);
    setEffort((value) => fallback.supportedReasoningEfforts?.some((e) => e.reasoningEffort === value) ? value : fallback.defaultReasoningEffort || "medium");
  }, [models, model]);
  // Settings › Code › Dynamic workflows in effect (the environment and managed settings main reported win).
  // Saved workflows as /<name> (Claude Code getWorkflowCommands) while OpenClaude Desktop's engine runs this core's workflows:
  // its Workflow tool runs them by name.
  // A core with its own saved-workflow library (capabilities.savedWorkflows: ZCode's .zcode/workflows) offers that one
  // while its own engine runs its workflows (main.cjs 'saved-workflows' picks the list).
  const workflowCommandsOn = workflowState.enabled && (workflowEngineChoice(boot?.core, boot?.config?.workflowEngines) === "codeDesktop" || boot?.core?.capabilities?.savedWorkflows === true);
  useEffect(() => {
    const root = workdir || cwd;
    if (!workflowCommandsOn || !root || !boot?.connected) { setSavedWorkflowRows([]); return undefined; }
    let alive = true;
    call("saved-workflows", { cwd: root }).then((list) => { if (alive) setSavedWorkflowRows(workflowCommandRows(list)); }, () => { if (alive) setSavedWorkflowRows([]); });
    return () => { alive = false; };
  }, [workflowCommandsOn, workdir, cwd, boot?.connected, boot?.config?.workflowEngines]);
  const efforts = useMemo(() => chosen?.supportedReasoningEfforts || [], [chosen?.supportedReasoningEfforts]);
  // Ultracode (6.28899.6): a switch under the Effort levels, not a level. Offered in Code while Dynamic workflows are on
  // and the model supports high+ effort (model-menu-model.mjs ultracodeAvailable); the picked level is what the core runs.
  const ultracodeOffered = mode === "code" && ultracodeAvailable(efforts, workflowState.enabled);
  const ultracodeOn = ultracodeOffered && (current ? sessionMetadata[current]?.ultracode === true : homeUltracode);
  // Flipping it: Home in memory; a session in its metadata (main keeps it), shown at once.
  const setUltracode = (on) => {
    const id = currentRef.current;
    if (!id) { setHomeUltracode(!!on); return; }
    setSessionMetadata((value) => ({ ...value, [id]: { ...value[id], ultracode: on ? true : undefined } }));
    Promise.resolve(updateSessionMetadata(id, { ultracode: !!on })).catch((reason) => {
      setSessionMetadata((value) => ({ ...value, [id]: { ...value[id], ultracode: on ? undefined : true } }));
      effortChangeFailed(reason);
    });
  };
  // The keyword in a human-typed draft (electron/prefs/workflow-keyword.mjs, Claude's detector): highlighted, and the
  // composer says the turn will be a dynamic workflow unless alt+w ignores it.
  const keywordMatches = workflowState.enabled && workflowState.keywordTrigger ? ultracodeMatches(draft) : [];
  useEffect(() => { if (!keywordMatches.length && keywordIgnored) setKeywordIgnored(false); }, [keywordMatches.length, keywordIgnored]);
  // This side's large-workflow warning limits (its session's ultracode, the size guideline's cap), passed to its own
  // workflow rows and cards: split view's other side has its own.
  const workflowSizeCap = workflowState.sizeWarningAgents.source === "default" && workflowState.sizeSource !== "default" && workflowState.sizeGuideline !== "unrestricted" ? { small: 5, medium: 10, large: 50 }[workflowState.sizeGuideline] : workflowState.sizeWarningAgents.value;
  const workflowWarningLimits = useMemo(() => ({ agents: workflowSizeCap, tokens: workflowState.sizeWarningTokens.value, suppressed: ultracodeOn }),
    [workflowSizeCap, workflowState.sizeWarningTokens.value, ultracodeOn]);
  // cc43287c9 Uq/qq: the large-workflow band above the composer for this session's first running workflow that passes
  // these limits — 'This workflow is larger than most.', Hq's detail, Stop workflow (stopBackgroundTask) and dismiss.
  const workflowSizeEntries = useSyncExternalStore(workflowSizeStore.subscribe, workflowSizeStore.entries, workflowSizeStore.entries);
  const workflowSizePick = pickWorkflowSizeWarning(tasks, workflowSizeEntries, workflowWarningLimits);
  const [workflowSizeStopping, setWorkflowSizeStopping] = useState(null);
  useEffect(() => { syncWorkflowSizeStore(workflowSizeStore, tasks, workflowSizePick); });
  // W14-code r8 r8c-04 / sh8-02: h6's name (s6), p6's title and o6's named detail, and View workflow (c6 onView: the Tasks
  // pane with the workflow focused) before Stop, as v6 orders them on the slot card.
  const workflowSizeName = workflowSizePick ? workflowSizeTaskName(workflowSizePick.task) : null;
  const workflowSizeStop = workflowSizePick && { label: t("Stop workflow"), busy: workflowSizeStopping === workflowSizePick.task.id, run: () => {
      const task = workflowSizePick.task; setWorkflowSizeStopping(task.id);
      Promise.resolve(stopBackgroundTask(task)).catch((e) => setError(e?.message || String(e))).finally(() => setWorkflowSizeStopping((id) => id === task.id ? null : id));
    } };
  const workflowSizeView = workflowSizePick && { label: t("View workflow"), run: () => openWorkflow(workflowKey(workflowSizePick.task.run)) };
  const workflowSizeNotice = workflowSizePick ? { kind: "workflowSize", dismissKey: "workflow-size:" + workflowSizePick.task.id,
    summary: workflowSizeTitle(workflowSizeName), details: workflowSizeDetail(workflowSizePick.warning, undefined, workflowSizeName !== null),
    onDismiss: () => workflowSizeStore.set(workflowSizePick.task.id, "dismissed"),
    stop: workflowSizeStop, view: workflowSizeView, actions: [workflowSizeView, workflowSizeStop] } : null;
  // W14-code r5 css5-effort-popover (E95): 3.6556.2 c8e04f916 EffortControl has no Plan mode row, so the host's Plan
  // effort row and its plan-effort read / write are gone (Plan still reasons at Codex's own plan_mode_reasoning_effort).
  // Speed: Standard or a faster tier the model lists (Fast, Ultrafast…; preferences.mjs speedTiersForModel).
  // fastTier is the tier the on/off controls turn on: the chosen speed's, else Fast, else the first one listed.
  const speedTiers = speedTiersForModel(chosen);
  const activeTier = tierForSpeed(chosen, speed);
  const fastTier = activeTier || fastTierForModel(chosen) || speedTiers[0] || null;
  const fastEnabled = !!activeTier;
  // W14-code r4 R4T-08c (E95): the open Code session's facts for the renderer's official /status card (c96d752d0 WG / MHe):
  // source-code-session-info.jsx puts them in the stores MHe reads (meta query, live session store).
  useCodeSessionInfo(mode === "code" ? current : null, { model: chosen?.displayName || model, effort, efforts: chosen?.supportedReasoningEfforts || null,
    fast: fastEnabled, permission: effectivePermission, cwd: workdir, additionalFolders, homePath: boot?.host?.home || "", metadata: current ? sessionMetadata[current] ?? null : null,
    session: session ? { id: session.id, cwd: session.cwd, createdAt: session.createdAt, createdAtMs: session.createdAtMs, forkedFromId: session.forkedFromId,
      parentThreadId: session.parentThreadId, scheduledTaskId: session.scheduledTaskId } : null,
    core: { name: coreName(boot?.core), version: typeof boot?.core?.engineVersion === "string" ? boot.core.engineVersion : "" } });
  // W14-code r5 gates-r5-05 (cf74bc599 fS `f = r || pa(u) || !nu()`): a Code session's skeleton continues what was shown
  // (hold "handoff") only before the window navigated to another session; after that, with no cached rows, it is
  // "delayed" (cacf551c6 m), revealed by cds-placeholder-reveal.
  const sessionNavigation = useRef({ first: undefined, navigated: false });
  if (current && sessionNavigation.current.first === undefined) sessionNavigation.current.first = current;
  else if (current && current !== sessionNavigation.current.first) sessionNavigation.current.navigated = true;
  // W14-code r5 R5T-01: the Session info card's Desktop app row (shared-25 Ki DesktopInfo.getSystemInfo): this app's version
  // and the boot's host facts.
  useEffect(() => { setDesktopSystemInfo(desktopSystemInfo(boot?.host, clientVersion)); }, [boot?.host]);
  // Catalog inputModalities without "image" (DeepSeek's text-only models): no image staging.
  const imagesAllowed = modelAcceptsImages(chosen);
  // Image input switched off in Settings › Models (chosen.imagesOff) names that switch, and no core fallback applies.
  const imageNotice = imageRefusedNotice(chosen);
  // A core that reads images for a model without vision (capabilities.imageFallback 'path': MiMo) takes them as files.
  const imageFallback = !imagesAllowed && chosen?.imagesOff !== true && boot?.core?.capabilities?.imageFallback === "path";
  commandContext.dynamicWorkflows = workflowState.enabled;
  // What the running core serves (boot.core; before the first connect, the chosen core): /btw, /workflow, its own
  // commands, and its name for "Not available with {core} yet".
  const runningCore = boot?.core || boot?.config?.core || undefined;
  commandContext.coreName = runningCore ? coreName(runningCore) : "";
  commandContext.sideQuestions = sideQuestionsSupported(runningCore);
  commandContext.workflows = workflowsSupported(runningCore);
  commandContext.workflowEngine = workflowEngine(runningCore, boot?.config?.workflowEngines);
  commandContext.permissionMode = effectivePermission;
  // /cd forks into another folder: a core reporting forkCwd false keeps its folder (only Qwen moves a session).
  commandContext.forkCwd = boot?.core?.capabilities?.forkCwd;
  // /cd on a core that moves the session itself (OpenCode's /move: moveCwd) instead of forking it.
  commandContext.moveCwd = boot?.core?.capabilities?.moveCwd === true;
  // /feedback reaches a bridge core's own feedback channel (Kimi Code), not only Codex's.
  commandContext.feedbackUpload = boot?.core?.capabilities?.feedbackUpload === true;
  // /import: Codex's externalAgentConfig/* (the Claude Code import), only on the Codex core.
  commandContext.claudeImport = !!runningCore && coreForEngine(typeof runningCore === "string" ? runningCore : runningCore.engine).id === "codex";
  // Codex goals (capabilities.nativeGoals, main.cjs coreFeatures): /goal runs thread/goal/* (runCoreCommand).
  const nativeGoals = !!boot?.connected && boot?.core?.capabilities?.nativeGoals === true;
  // Codex's /init (native Codex, no core commands of its own): a turn that writes AGENTS.md (runCoreCommand).
  const nativeInit = !!boot?.connected && coreForEngine(boot?.core?.engine).id === "codex" && !coreSupports(boot?.core, "permissionHints") && !coreSupports(boot?.core, "coreCommands");
  commandContext.coreCommands = [...coreCommands,
    ...(nativeGoals && !coreCommands.some((row) => row?.name === "goal") ? [nativeGoalCommand()] : []),
    ...(nativeInit && !coreCommands.some((row) => row?.name === "init") ? [nativeInitCommand()] : [])];
  // ⌘; reads it from its keydown listener.
  const sideQuestionsRef = useRef(true);
  sideQuestionsRef.current = commandContext.sideQuestions;
  // The core's own slash commands (capabilities.coreCommands): listed for the open session and folder, and listed again
  // when the core says they changed (codeDesktop/commands/changed). No capability, or a failed list: none.
  const coreCommandsListed = !!boot?.connected && coreSupports(boot?.core, "coreCommands");
  useEffect(() => {
    if (!coreCommandsListed) { setCoreCommands((list) => list.length ? [] : list); return undefined; }
    let live = true;
    const load = () => rpc("codeDesktop/commands/list", { ...(current ? { threadId: current } : {}), ...(workdir || cwd ? { cwd: workdir || cwd } : {}) })
      .then((result) => { if (live) setCoreCommands(Array.isArray(result?.data) ? result.data : Array.isArray(result?.commands) ? result.commands : []); })
      .catch(() => { if (live) setCoreCommands([]); });
    void load();
    const unsubscribe = api?.onEvent?.((event) => { if (event?.method === "codeDesktop/commands/changed") void load(); });
    return () => { live = false; unsubscribe?.(); };
  }, [coreCommandsListed, boot?.core, current, workdir, cwd]);
  commandContext.fastAvailable = !!fastTier;
  commandContext.effortAvailable = efforts.length > 0;
  const serviceTier = activeTier ? activeTier.id : "default";
  // An approval belongs to the session that owns its thread. A sub-agent runs
  // on its own threadId (thread_processor.rs:3609-3640) and is deliberately
  // never a session, so matching threadId against `current` alone would leave
  // its serverRequest with no surface at all and block that turn behind an
  // empty screen; ownerThreadId walks the parent chain back to the session.
  const approvalOwner = (approval) => ownerThreadId(state, approval.params?.threadId);
  const approvals = boot?.connected === false || state.connected === false ? [] : state.approvals.filter(
    (a) => !a.params?.threadId || approvalOwner(a) === current,
  );
  // HE (approval-current.js:2814-2846): a running command row is "blocked"
  // while one of its own approval requests is still unresolved, and its
  // running footer is withheld. The link is the request's itemId; an MCP elicitation's is its in-progress
  // mcpToolCall when it is unambiguous (same server and turn, matching arguments; approval-card-model elicitationItem).
  // fix-r2 U-36: a plan review (exit_plan_mode's question) names its call too; the plan row is awaiting_approval meanwhile.
  const emptyApprovalItemsRef = useRef(new Set());
  const pendingApprovalItems = useMemo(() => {
    if (!approvals.length) return emptyApprovalItemsRef.current;
    return new Set([...pendingCommandItemIds(approvals), ...approvals.filter(a => a.method === "item/fileChange/requestApproval").map(a => a.params?.itemId).filter(Boolean),
      ...pendingUserInputItemIds(approvals),
      ...approvals.filter(isPlanReviewRequest).map(a => a.params?.itemId).filter(Boolean),
      ...pendingElicitationItemIds(approvals, items)]);
  }, [approvals, items]);
  // R07 one card at a time (cc43287c9 :31744 om → mc, :37426): only the oldest answerable
  // request mounts; the rest stay pending and their rows keep 'Needs approval' above.
  const shownApprovals = visibleApprovals(approvals);
  // A pending card's Esc / ⌘⏎ also work from this composer while it is empty (use-card-hotkeys, official
  // isOwnComposer + hasComposerDraft): the card reads the editor and the draft flag at key time.
  cardComposerDraft.current = !!draft.trim() || attachments.length > 0;
  const cardComposer = useMemo(() => ({ composerRef: textarea, draftRef: cardComposerDraft }), []);
  // R4g-btw BT4 (X7-16): the approval slot's qj inputs, cc43287c9 Mte `no` (onFocusHandBack → toComposer) and the
  // composer's hasComposerDraft (hasDraft), read at the moment a card leaves.
  const approvalLanding = useMemo(() => ({ toComposer: () => approvalHandBackFocus(textarea.current), hasDraft: () => cardComposerDraft.current }), []);
  // W14-code r5 R5T-REG-04 'Open plan' (cc43287c9 `Bg = () => Yh("plan")`, `_O = $h ? Bg : void 0` → handleOpenPlan →
  // the approval card's onOpenPlan): the Plan side pane opens, where the window has side panes ($h, c03935b01 pu
  // hasSidePanes; a pane window has none). Before: the plan row scrolled to and focused, which the renderer's
  // display:contents rows could not do.
  const openPlanPane = PANE_WINDOW ? undefined : () => openPaneTile("plan");
  // R07 Dd (cc43287c9 :32430-32453; send paths :33199, :34705): a message sent while a
  // question waits answers it with the 'sent a message instead' marker (yk re,
  // approval-current.js:8048-8066), through the card's ticket and visible-thread check.
  // Plan reviews, isOther:false/secret questions and sub-agent questions stay pending.
  async function dismissPendingQuestions(threadId) {
    const runtime = approvalRuntime.current;
    for (const request of state.approvals) {
      if (request.method !== "item/tool/requestUserInput" || request.params?.threadId !== threadId) continue;
      const response = dismissQuestionPayload(request), ticket = response && runtime.ticketFor(request);
      if (!ticket) continue;
      await runtime.submit(ticket, "dismiss", (payload) => respondApproval(request, payload), { response,
        getVisibleThreadId: () => (currentRef.current && approvalOwner(request) === currentRef.current ? request.params?.threadId : currentRef.current) });
    }
  }
  // Full-text sidebar search on a core that has it (capabilities.threadSearch: Codex thread/search): a moment after the
  // last keystroke, the sessions whose conversation matches join the title matches (main.cjs thread-search).
  const [searchMatches, setSearchMatches] = useState(null);
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2 || !boot?.connected || !(coreSupports(boot?.core, "threadSearch") || mode === "chat" || mode === "cowork")) { setSearchMatches(null); return; } // w13-chatfn-history: Chat (and the Cowork home, chat + cowork rows) searches the local index without thread/search
    let live = true;
    const timer = setTimeout(() => {
      call("thread-search", { searchTerm: term }).then((result) => {
        if (live) setSearchMatches({ query: term, ids: new Set((Array.isArray(result?.data) ? result.data : []).map((match) => match.id)) });
      }, () => { if (live) setSearchMatches(null); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [search, boot?.connected, boot?.core, mode]);
  const groups = useMemo(() => {
    const g = {};
    // The ⌘K palette's query never filters the sidebar (source-sidebar-palette.jsx searches on its own).
    sessions.forEach((s) => {
      (g[s.cwd || cwd] ??= []).push(s);
    });
    return Object.entries(g);
  }, [sessions, cwd]);
  // F08 Folder grouping (sidebar-session.js:20892-20903 IJ): resolve the repo identity of every folder the
  // sidebar shows, off the render path; until an entry arrives the sidebar keys that folder on its cwd.
  // Whatever the grouping: the Action Center row meta (cc43287c9 tA :5416-5417) reads it too.
  const repoFolderKey = [...new Set([cwd, ...sessions.map((thread) => thread.cwd)].filter((dir) => typeof dir === "string" && dir))].sort().join("\u0000");
  useEffect(() => {
    const missing = repoFolderKey ? repoFolderKey.split("\u0000").filter((dir) => !Object.hasOwn(repoIdentities, dir)) : [];
    if (missing.length === 0 || !api) return;
    // An identity does not depend on the request that found it, so a late answer is still merged.
    call("repo-identities", { cwds: missing })
      .then((found) => { if (found && typeof found === "object") setRepoIdentities((previous) => ({ ...previous, ...found })); })
      .catch(() => {});
  }, [repoFolderKey]);
  // An identity can change while the app runs (the agent or the terminal ran `git init` or `git remote add`): the open
  // folder's is read again when its git status disagrees about being a repository, after each of its turns and when
  // the window gains focus, so the sidebar's project group and the PR action follow without a restart.
  const refreshRepoIdentity = useCallback((dir) => {
    if (!api || typeof dir !== "string" || !dir) return;
    call("repo-identities", { cwds: [dir], fresh: true })
      .then((found) => { const next = found?.[dir]; if (next && typeof next === "object") setRepoIdentities((previous) => JSON.stringify(previous[dir]) === JSON.stringify(next) ? previous : { ...previous, [dir]: next }); })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const workdirIdentity = workdir ? repoIdentities[workdir] : undefined;
  useEffect(() => {
    if (!workdir || !gitStatus || workdirIdentity === undefined) return;
    if (!!gitStatus.isRepo !== !!workdirIdentity?.isRepo) refreshRepoIdentity(workdir);
  }, [workdir, gitStatus?.isRepo, workdirIdentity?.isRepo]); // eslint-disable-line react-hooks/exhaustive-deps
  const workdirRef = useRef(workdir);
  workdirRef.current = workdir;
  useEffect(() => {
    const onFocus = () => refreshRepoIdentity(workdirRef.current);
    globalThis.addEventListener?.("focus", onFocus);
    return () => globalThis.removeEventListener?.("focus", onFocus);
  }, [refreshRepoIdentity]);
  prewarmContextRef.current = { cwd: workdir || cwd, permission: effectivePermission, mode, additionalFolders };
  // Proactively pre-warm a matching spare agent process (e.g. Antigravity `agy acp`) whenever Home's folder,
  // surface, permission mode or added folders change so the first message skips the multi-second cold boot.
  const additionalFoldersKey = additionalFolders.join("\0");
  useEffect(() => {
    if (side !== 0 || current || !boot?.connected || !coreSupports(boot?.core, "prewarm")) return;
    const targetCwd = workdir || cwd;
    if (!targetCwd) return;
    const timer = setTimeout(() => {
      void call("cores", { op: "prewarm", cwd: targetCwd, permission: effectivePermission, mode, additionalFolders }).catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [side, current, boot?.connected, boot?.core?.id, boot?.core?.capabilities?.prewarm, workdir, cwd, effectivePermission, mode, additionalFoldersKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    setWorkspaceInfo(null);
    if (workdir)
      call("workspace-info", { cwd: workdir })
        .then((r) => live && setWorkspaceInfo(environmentWorkspace(r, !current && mode === 'code' && savedEnvironment?.target.cwd === workdir ? savedEnvironment : null)))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [workdir, current, mode, savedSelectionKey]);
  useEffect(() => {
    const refresh = () => setGitRefresh(value => value + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  // The status read error last raised as the composer's error card: a poll (every 10s while running, each focus) that
  // fails the same way again keeps it in the Changes state only, so a dismissed card doesn't come back every 10s.
  const gitErrorShown = useRef("");
  useEffect(() => {
    // Only a session/cwd switch discards the known repository state; refetches
    // (turn start/end, focus, 10s poll) keep the previous data like the official
    // react-query `ui` does, so the band never unmounts between polls. The
    // revisited session's last band is held meanwhile (bandHold below).
    setGitStatus(null);
    setGitStatusError("");
    setGitDiff(null);
    setGitDiffError("");
    gitErrorShown.current = "";
  }, [current, workdir]);
  useEffect(() => {
    // Official cc70f2bdf ui: the diff-stats query refetches on window focus and
    // every 10s while the Code session is responding (30s while unfocused; paused
    // while hidden). Pane windows and Chat sessions skip workspace-git-status.
    if (PANE_WINDOW || mode === "chat" || !current || !workdir) return undefined;
    let live = true, inFlight = false, timer = null, missedWhileHidden = false;
    // A menu Refresh re-reads the diff after the fresh status lands, in the same
    // update as any change-key move, so the diff effect runs exactly once.
    const refreshedDiff = () => { if (diffRefreshRequested.current) { diffRefreshRequested.current = false; setDiffRefresh(value => value + 1); } };
    const query = () => {
      if (inFlight) return;
      inFlight = true;
      call("workspace-git-status", { cwd: workdir, sessionId: current })
        .then(result => { if (live) { gitErrorShown.current = ""; rememberGitBand(current, result); setGitStatus(previous => sameGitStatus(previous, result) ? previous : result); setGitStatusError(""); refreshedDiff(); } })
        .catch(reason => { if (live) { const message = t("Could not read repository changes: {reason}", { reason: reason.message }); setGitStatusError(message); if (gitErrorShown.current !== message) { gitErrorShown.current = message; setError(message); } refreshedDiff(); } })
        .finally(() => { inFlight = false; });
    };
    const pollDelay = () =>
      typeof document !== "undefined" && typeof document.hasFocus === "function" && !document.hasFocus()
        ? GIT_STATUS_BLURRED_RESPONDING_INTERVAL
        : GIT_STATUS_RESPONDING_INTERVAL;
    const schedule = () => {
      if (!live || !running || mode !== "code") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (!live) return;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
          missedWhileHidden = true;
          return;
        }
        query();
        schedule();
      }, pollDelay());
    };
    const onVisibility = () => {
      if (!live || typeof document === "undefined" || document.visibilityState !== "visible") return;
      if (missedWhileHidden) {
        missedWhileHidden = false;
        query();
      }
      if (timer === null) schedule();
    };
    const onBlur = () => {
      if (live && running && mode === "code") schedule();
    };
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      missedWhileHidden = true;
    } else {
      query();
      schedule();
    }
    document.addEventListener?.("visibilitychange", onVisibility);
    window.addEventListener?.("blur", onBlur);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener?.("visibilitychange", onVisibility);
      window.removeEventListener?.("blur", onBlur);
    };
  }, [current, workdir, mode, running, gitRefresh]);
  // B08 (cd5a31703 Gde/afe, notes 'cached on the git-status poll'): look the branch's PR up when the checkout or branch
  // changes, on window focus (gitRefresh) and, bypassing main's 30s cache, when a turn ends (the agent may have just
  // opened or merged it). The previous answer for the same key stays while a refresh runs.
  const prLookupWasRunning = useRef(running);
  useEffect(() => {
    const ended = prLookupWasRunning.current && !running;
    prLookupWasRunning.current = running;
    if (!prLookupKey) return undefined;
    let live = true;
    const [cwdForLookup, branchForLookup] = prLookupKey.split("\u0000");
    setPrLookup((previous) => previous?.key === prLookupKey ? previous : { key: prLookupKey, status: "pending" });
    call("workspace-pull-request", { cwd: cwdForLookup, branch: branchForLookup, fresh: ended })
      .then((result) => { if (live && result && typeof result.status === "string") setPrLookup({ ...result, key: prLookupKey }); })
      .catch((reason) => { if (live) setPrLookup({ key: prLookupKey, status: "error", message: reason?.message ?? String(reason) }); });
    return () => { live = false; };
  }, [prLookupKey, running, gitRefresh]);
  // The current session worked on this branch: its PR (and later state changes) belongs to the session.
  const observedPr = prLookup?.status === "found" && prLookup.key === prLookupKey ? prLookup.pr : null;
  useEffect(() => {
    const known = current ? observedPullRequests.current.get(current) : null;
    if (!current || !observedPr || (known && JSON.stringify(known) === JSON.stringify(observedPr))) return;
    observedPullRequests.current.set(current, observedPr);
    setSessions((rows) => rows);
  }, [current, observedPr]); // eslint-disable-line react-hooks/exhaustive-deps
  const changeKey = gitChangeKey(gitStatus);
  // F12 Changes diff scope (panes-tile-current.js:2949-3110 zm; Od he = {kind:"branch"}): per session,
  // "All changes vs {base}" by default, "Uncommitted changes", a commit, or another base via "Compare against".
  const diffScope = useDiffScope({ call, cwd: workdir, sessionId: current, status: gitStatus, active: openPanes.has("changes"), refreshKey: diffRefresh });
  const diffScopeKey = JSON.stringify([diffScope.param ?? null, diffScope.base ?? null]);
  // R4i-files FI2 (diffgit-08-lazy, cb61be3a2 xt getGitDiffFilePatch): a withheld file's patch in the shown working-tree
  // scope; a commit's patch is never withheld (lazyDiffScope). Attached here, not in the diffFileActions literal, so the
  // render never reads diffScope before its declaration.
  if (gitStatus?.isRepo && lazyDiffScope(diffScope.param)) diffFileActions.fetchFilePatch = ({ filePath, previousPath }) => call("workspace-git-file-patch", { cwd: workdir,
    sessionId: current, path: filePath, ...(previousPath ? { previousPath } : {}), scope: diffScope.param, ...(diffScope.base ? { base: diffScope.base } : {}) });
  // W14-code r7 (r7pa-05; cb61be3a2 getDiffFileContent → c44d00c7f fetchFileLines): a listed file's old and new text in the
  // shown scope, read when the official Changes body expands unchanged lines it has no text for.
  if (gitStatus?.isRepo) diffFileActions.fetchFileLines = ({ filePath, previousPath }) => call("workspace-git-file-text", { cwd: workdir,
    sessionId: current, path: filePath, ...(previousPath ? { previousPath } : {}), scope: diffScope.param, ...(diffScope.base ? { base: diffScope.base } : {}) });
  const shownDiffScope = useRef(null);
  // B15 (c44d00c7f Xc, cb61be3a2 Je carriedOver): the scope {key, param} gitDiff was read for. A scope
  // change keeps the previous comparison on screen, dimmed, until the new one lands (carriedOverDiff).
  const [loadedDiffScope, setLoadedDiffScope] = useState(null);
  // cb61be3a2 Je loadRetrying: a refetch started from the failed state ("Try again" / Refresh) is running.
  const [diffRetrying, setDiffRetrying] = useState(false);
  useEffect(() => {
    // The Changes panel re-reads the full worktree diff only when the panel opens
    // or the change signal moves; the previous diff stays on screen meanwhile.
    if (!openPanes.has("changes") || !changeKey) { setGitDiff(null); setGitDiffError(""); setDiffRetrying(false); return undefined; }
    if (shownDiffScope.current !== diffScopeKey) { shownDiffScope.current = diffScopeKey; setGitDiffError(""); }
    let live = true;
    const loaded = { key: diffScopeKey, param: diffScope.param };
    call("workspace-git-diff", { cwd: workdir, sessionId: current, completeContext: true, scope: diffScope.param, ...(diffScope.base ? { base: diffScope.base } : {}),
      ...(lazyDiffScope(diffScope.param) ? INLINE_PATCH_BUDGET : {}) })
      .then(result => { if (live) { setGitDiff(result); setLoadedDiffScope(loaded); setGitDiffError(""); setDiffRetrying(false); } })
      .catch(reason => { if (live) { setGitDiff(""); setLoadedDiffScope(loaded); setGitDiffError("Could not load repository diff: " + reason.message); setDiffRetrying(false); } });
    return () => { live = false; };
  }, [openPanes, workdir, changeKey, diffRefresh, diffScopeKey]);
  const shownGitDiff = carriedOverDiff(gitDiff, loadedDiffScope, diffScopeKey);
  // Yg(path, {probe: true}): whether the Changes pane's diff lists a file (parsed only when a turn edits row is clicked).
  // The repository diff loads only while the Changes pane is open: until it is loaded the answer is "yes" (the reveal
  // waits in diff-reveal.mjs for the diff), so only a loaded diff without the file sends the row to the Files pane.
  const turnFileInChanges = (path) => {
    if (!canViewChanges) return false;
    const patch = gitStatus?.isRepo ? shownGitDiff.diff : sessionDiff;
    if (typeof patch !== "string" || (gitStatus?.isRepo && (shownGitDiff.carriedOver || gitDiffError))) return true;
    return !!matchDiffPath(path, diffFileEntries(parseUnifiedDiff(patch).sections).map((entry) => entry.filePath));
  };
  const refreshChanges = useCallback(() => { diffRefreshRequested.current = true; setDiffRetrying(true); setGitRefresh(value => value + 1); }, []);
  const recentOpenedThreadsRef = useRef([]);
  const lastIdleEvictAtRef = useRef(0);
  const loadedThreadCount = Object.keys(state.items || {}).length;
  useEffect(() => {
    currentRef.current = current;
    if (current) {
      const next = recentOpenedThreadsRef.current.filter((id) => id !== current);
      next.push(current);
      if (next.length > 64) next.splice(0, next.length - 64);
      recentOpenedThreadsRef.current = next;
    }
    const splitShown = (splitStore.getState().sides || []).map((entry) => entry?.current).filter(Boolean);
    const popoutIds = (popouts || []).map((entry) => entry?.sessionId).filter(Boolean);
    lastIdleEvictAtRef.current = Date.now();
    dispatch({
      type: "evict-idle-threads",
      keepIds: [current, ...splitShown, ...popoutIds].filter(Boolean),
      recentOrder: recentOpenedThreadsRef.current,
      maxIdle: 6,
    });
  }, [current]);
  useEffect(() => {
    if (loadedThreadCount <= 12) return;
    const now = Date.now();
    if (now - lastIdleEvictAtRef.current < 5000) return;
    lastIdleEvictAtRef.current = now;
    const splitShown = (splitStore.getState().sides || []).map((entry) => entry?.current).filter(Boolean);
    const popoutIds = (popouts || []).map((entry) => entry?.sessionId).filter(Boolean);
    dispatch({
      type: "evict-idle-threads",
      keepIds: [currentRef.current, ...splitShown, ...popoutIds].filter(Boolean),
      recentOrder: recentOpenedThreadsRef.current,
      maxIdle: 6,
    });
  }, [loadedThreadCount]);
  async function refreshSession(id) {
    // A sub-agent thread reaches this connection with its own threadId
    // (thread_processor.rs:3609-3640) but is not a session: neither the
    // official sidebar nor thread/list surfaces it (filters.rs:121-150).
    if (childThreads.current.has(id)) return;
    try {
      const r = await rpc("thread/read", { threadId: id, includeTurns: false });
      if (isSubAgentThread(r.thread)) { childThreads.current.add(id); return; }
      setSessions((s) => [r.thread, ...s.filter((t) => t.id !== id)]);
    } catch {}
  }
  // thread/queue/list for the visible session; stale sessions are dropped.
  // A failure (e.g. a thread the server has not loaded) leaves the bar empty.
  async function loadQueue(id) {
    if (!id) return;
    try {
      const result = await rpc("thread/queue/list", { threadId: id });
      if (currentRef.current !== id) return;
      setQueue((previous) => queueFromList(shownQueueList(result), id, previous.threadId === id ? previous : emptyQueue(id)));
    } catch {
      if (currentRef.current === id) setQueue((previous) => (previous.threadId === id ? previous : emptyQueue(id)));
    }
  }
  function revokePreview(entry) {
    if (entry?.previewUrl?.startsWith("blob:")) { try { URL.revokeObjectURL(entry.previewUrl); } catch {} }
  }
  // Per-session drafts (composer-draft-store.mjs; code-workspace.js:1888-1915, cc43287c9-BMbiZYzF.js:28617 and
  // :6425-6450): leaving a session stashes its text, staged attachments and '@' mentions under
  // `epitaxy-${sessionId}` (the home draft under one key), entering one restores its entry. Stashed
  // attachments keep their preview URLs; only a clear (successful send or command) or a discard revokes.
  // The live values are read from a ref, so a navigation from a mount-time listener stashes the latest draft.
  const composerDrafts = useRef(new Map()), liveComposer = useRef(null);
  liveComposer.current = { text: draft, attachments, mentions };
  // R05 persisted drafts (shared-7-DsClUbcz.js ox 'composer-draft:' + cx/px key, Xx/Qx/Rx; cc43287c9 :6428-6457,
  // :7300-7330 restored_draft): the live composer is mirrored to localStorage (debounced, written at once on a switch
  // and flushed before unload, so ⌘R or a restart keeps it). A key the in-memory map lacks (boot → Home, openSession)
  // is read back; its attachment refs are staged again through 'attachments:inspect' (missing files drop out), and
  // the stored entry is left alone until that finishes.
  const draftRestores = useRef(new Set()), pendingDraftWrite = useRef(null);
  function persistComposer(key, value) {
    if (!draftRestores.current.has(key)) persistDraft(browserStorage(), key, value);
  }
  function restorePersistedDraft(key) {
    const stored = readPersistedDraft(browserStorage(), key);
    if (!stored) return null;
    const files = stored.attachments.filter(entry => entry.kind !== "snippet");
    const snippets = stored.attachments.filter(entry => entry.kind === "snippet").map(entry => makeSnippet(entry.text, entry)).filter(Boolean);
    if (files.length) rehydrateDraftAttachments(key, files);
    return { text: stored.text, mentions: stored.mentions, attachments: snippets };
  }
  function rehydrateDraftAttachments(key, refs) {
    draftRestores.current.add(key);
    const stage = (files) => (entries) => {
      const staged = stageFiles(entries, files, { imagesAllowed: true });
      let next = staged.entries;
      for (const entry of staged.added) if (entry.kind === "image") next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
      return next;
    };
    call("attachments:inspect", { paths: refs.map((ref) => ref.path) })
      .then((files) => {
        if (!Array.isArray(files) || files.length === 0) return;
        if (draftKey(currentRef.current) === key) { setAttachments(stage(files)); return; }
        const entry = composerDrafts.current.get(key);
        if (entry) composerDrafts.current = new Map(composerDrafts.current).set(key, { ...entry, attachments: stage(files)(entry.attachments) });
      })
      .catch(() => {})
      .finally(() => { draftRestores.current.delete(key); });
  }
  function switchComposerDraft(leaving, entering, leavingSurface = modeRef.current, enteringSurface = modeRef.current, leavingProject = projectDraftRef.current, enteringProject = projectDraftRef.current) {
    pendingDraftWrite.current = null;
    persistComposer(draftKey(leaving, leavingSurface, leavingProject), liveComposer.current);
    const stashed = saveDraft(composerDrafts.current, draftKey(leaving, leavingSurface, leavingProject), liveComposer.current);
    let restored = takeDraft(stashed, draftKey(entering, enteringSurface, enteringProject));
    if (!stashed.has(draftKey(entering, enteringSurface, enteringProject))) restored = { map: restored.map, draft: restorePersistedDraft(draftKey(entering, enteringSurface, enteringProject)) ?? restored.draft };
    composerDrafts.current = restored.map;
    liveComposer.current = restored.draft;
    setDraft(restored.draft.text);
    setAttachments(restored.draft.attachments);
    setMentions(restored.draft.mentions);
  }
  // A send or command resolved after its session was left: drop that session's stashed copy if it still
  // holds the submitted text, and release its previews.
  function clearStashedDraft(sessionId, text) {
    const cleared = clearDraft(composerDrafts.current, draftKey(sessionId), { text });
    composerDrafts.current = cleared.map;
    cleared.draft?.attachments.forEach(revokePreview);
    forgetDraft(browserStorage(), draftKey(sessionId), { text });
  }
  useEffect(() => {
    const key = draftKey(current), value = { text: draft, attachments, mentions }, pending = { key, value };
    pendingDraftWrite.current = pending;
    // A write someone else took over (a switch, the unload flush, a Home send handing its draft on) is skipped.
    const timer = setTimeout(() => { if (pendingDraftWrite.current !== pending) return; pendingDraftWrite.current = null; persistComposer(key, value); }, 300);
    return () => clearTimeout(timer);
  }, [current, mode, projectDraftId, draft, attachments, mentions]);
  useEffect(() => {
    const flush = () => { const pending = pendingDraftWrite.current; pendingDraftWrite.current = null; if (pending) persistComposer(pending.key, pending.value); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    // Boot opens Home: its stored draft comes back unless something already filled the composer.
    if (side === 0 && !currentRef.current && !liveComposer.current.text && liveComposer.current.attachments.length === 0) {
      const stored = restorePersistedDraft(homeDraftKey);
      // Its snippets (Excerpt / Quote) come back now; file refs join them once rehydrateDraftAttachments has staged them.
      if (stored) { liveComposer.current = stored; setDraft(stored.text); setAttachments(stored.attachments); setMentions(stored.mentions); }
    }
    // A secondary split side closing (unmount) keeps its draft like a reload does.
    return () => { flush(); window.removeEventListener("pagehide", flush); window.removeEventListener("beforeunload", flush); };
  }, []);
  // R05 'Send and stay here' (cc43287c9 :35140-35200, :31913 [Kc,qc] backgroundSpawnCount, :27612 Jr): Home
  // launches held while a detached spawn is in flight; the Home composer is disabled until it settles, then refocused.
  const [backgroundSpawns, setBackgroundSpawns] = useState(0), backgroundSpawnsRef = useRef(0), spawnFocus = useRef(false);
  // B29: the step a Home send's worktree is at ({token, phase}; main 'worktree-phase'), and the Git dialog (rY/nY).
  const [spawnPhase, setSpawnPhase] = useState(null);
  const [gitDialog, setGitDialog] = useState(null);
  const shownGitDialog = useDialogRetention(gitDialog);
  useEffect(() => {
    if (backgroundSpawns > 0 || !spawnFocus.current) return;
    spawnFocus.current = false;
    if (!currentRef.current) textarea.current?.focus();
  }, [backgroundSpawns]);
  // R05 branch step 2 (cc43287c9 :12084-12145 me/he/ge, GR :15920-16120): the dirty-tree dialog's payload.
  const [branchSwitch, setBranchSwitch] = useState(null), branchPick = useRef(null), branchFolder = useRef(workdir);
  branchFolder.current = workdir;
  const shownBranchSwitch = useDialogRetention(branchSwitch);
  // R4e-envbranch home-15 review (cc43287c9 JZ ve/_e/ye → branchCheckPending → the draft's gh holdSubmit): the
  // start-branch check in flight ({target, folder}), the saved-branch marker the effect below has taken, and a Home start
  // held behind the check (heldStart {priority, key}; heldRevision plays onQueuedSubmitReady's Eh).
  const [branchCheck, setBranchCheck] = useState(null), branchCheckRef = useRef(null), startCheckSeen = useRef(null);
  const heldStart = useRef(null), [heldRevision, bumpHeldStart] = useReducer((value) => value + 1, 0);
  // D(e): record the pick; the real branch stays in checkedOut until a worktree-less spawn switches to it.
  function recordBranch(branch, head) {
    setWorkspaceInfo((info) => (info ? { ...info, branch, checkedOut: head || checkedOutBranch(info) } : info));
  }
  // he → me: with worktree off, a branch other than the checked-out one checks the working tree first (a failed
  // check counts as dirty); a clean tree records it, a dirty one opens GR. A newer pick or folder wins.
  // R4e-envbranch home-15 (cc43287c9 Te, branch-picker-model startBranchCheck): a conflicting or dirty tree first asks
  // qZ whether the branch is missing (a fresh local-branch list without it and branch-on-origin false); a missing one
  // clears the pick back to the checked-out branch with Te's warning (uniqueKey branch-missing:<branch>).
  // `environment`: the target is a named environment's saved branch (me → onSelectBranch), already shown in the draft.
  async function selectBranch(target, { environment = false } = {}) {
    await runSelectBranch({
      target,
      environment,
      workdir,
      workspaceInfo,
      worktree,
      savedBranch: savedEnvironment?.settings?.branch,
      branchPick,
      branchFolder,
      branchCheckRef,
      setBranchCheck,
      endBranchCheck,
      recordBranch,
      setBranchSwitch,
      call,
      branchMissingNotice,
      toasts,
      setError,
    });
  }
  // ye(n) / G's _e(void 0): a settled check ends its own pending state, a pick that needs no check ends any; a held start
  // is then looked at again (the effect below).
  function endBranchCheck(pending) {
    finishBranchCheck({ pending, branchCheckRef, setBranchCheck, heldStart, bumpHeldStart });
  }
  // R4e-envbranch home-15: a named environment's saved branch (saved-environment-model startBranchCheck, once per
  // application) goes through selectBranch like a pick.
  useEffect(() => {
    applySavedBranchCheck({ workspaceInfo, startCheckSeen, selectBranch });
  }, [workspaceInfo?.startBranchCheck]); // eslint-disable-line react-hooks/exhaustive-deps
  // branchCheckPending: a check in flight, or a saved branch shown in the draft that the effect above hasn't taken yet.
  function startBranchCheckPending() {
    return isStartBranchCheckPending({ workspaceInfo, branchCheckRef, startCheckSeen });
  }
  // xh holdTargetKey's host part; the start branch is be = ve ?? j (the pending target, else the draft's branch).
  function heldStartKeyNow() {
    return currentHeldStartKey({ current, workdir, worktree, branchCheckRef, workspaceInfo });
  }
  // w10-shell-submit-queue (3.6556.2 c227f4d5e wF `Xt.current!==null&&Xt.current.text!==e&&en()`): the held start keeps
  // the draft text it was held with (stamped here, before the settle effect below looks at it); an edit drops it and the
  // edited draft stays unsent.
  // w11-submit-queue-wiring: a drop is en's `Qt(!1)` too — the busy Send (heldSubmitQueued) re-renders.
  useEffect(() => {
    if (trackHeldStartText({ heldStart, text: draft }) === "drop") bumpHeldStart();
  }, [draft, heldRevision]); // eslint-disable-line react-hooks/exhaustive-deps
  // OP gt / Ni (parent: gh || releaseQueuedSubmit()): a held start goes out once the check settles with its key unchanged,
  // and is dropped (the draft keeps its text) when the key changes or the dirty-tree dialog opens. w10-shell-submit-queue
  // review fix (3.6556.2 wF gs `zt.current||Yt.current`, re-run by `!Qe&&!e&&!Rt&&gs()`): the release waits while the
  // composer is disabled (canSubmit off) or a send is in flight, and goes out when that clears.
  // w11-submit-queue-wiring: a held submit that leaves (en: released or dropped) re-renders the busy Send (`Qt(!1)`).
  useEffect(() => {
    const held = heldStart.current;
    if (heldStartReleaseWaits({ heldStart, pending: startBranchCheckPending(), key: heldStartKeyNow(), branchSwitch, disabled: !boot?.connected || loading, inFlight: sending || actionPending })) return;
    settleHeldStart({ heldStart, pending: startBranchCheckPending(), key: heldStartKeyNow(), branchSwitch, send });
    if (held && !heldStart.current) bumpHeldStart();
  }, [branchCheck, heldRevision, branchSwitch, workspaceInfo?.branch, workdir, current, worktree, boot?.connected, loading, sending, actionPending]); // eslint-disable-line react-hooks/exhaustive-deps
  // Late staging results (markReady / markFailed) reach the live composer and every stashed draft.
  function updateComposerAttachments(update) {
    setAttachments(update);
    composerDrafts.current = mapDraftAttachments(composerDrafts.current, update);
  }
  function removeComposerAttachment(id) {
    setAttachments((entries) => { entries.filter((entry) => entry.id === id).forEach(revokePreview); return removeAttachment(entries, id); });
  }
  function stageSelectedElement(event) {
    if (event.sessionId !== currentRef.current) return;
    if (event.context.screenshot && !imagesAllowed && !imageFallback) { stagingNotices([imageNotice]); return; }
    const entry = makeSelectedElementAttachment(event.context, { previewId: event.sessionId, tabId: event.tabId, asFile: imageFallback });
    let pending, scheduled = false;
    setAttachments(entries => {
      const next = addSelectedElementAttachment(entries, entry);
      pending = next.find(item => item.context === entry.context);
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(async () => {
          if (!pending?.context.screenshot) return;
          const id = pending.id;
          try {
            const bytes = Uint8Array.from(atob(pending.context.screenshot), char => char.charCodeAt(0));
            const result = await call('attachments:stage', { name: 'element-screenshot.png', type: 'image/png', bytes });
            updateComposerAttachments(entries => entries.some(item => item.id === id) ? markReady(entries, id, { path: result.path }) : entries);
          } catch (error) {
            const exists = liveComposer.current.attachments.some(item => item.id === id)
              || [...composerDrafts.current.values()].some(draft => draft.attachments.some(item => item.id === id));
            updateComposerAttachments(entries => markFailed(entries, id).entries);
            if (exists) { if (mode === "code" && toasts) toasts.add(IMAGE_PROCESS_ERROR, { variant: "danger" }); else setError(IMAGE_PROCESS_ERROR); }
          }
        });
      }
      return next;
    });
    if (imageFallback && entry.context.screenshot) toasts?.add(imageFallbackNote(), { variant: 'neutral' });
    requestAnimationFrame(() => { if (currentRef.current === event.sessionId) textarea.current?.focus(); });
  }
  // U-2: the composer image tile's URL is the claude-media:// URL main mints for the staged path (src/local-media-url.mjs).
  const filePreviewUrl = (filePath) => localMediaUrl(filePath) ?? "";
  // Paste (image lane, official q/ue) and Finder drop: files with a real path
  // are referenced in place; clipboard images are persisted by the main
  // process so localImage can carry an actual path. Notices use the official
  // toast copy on the existing error surface. A model without image input
  // refuses images on both lanes (the composer passes imagesAllowed too).
  function stageComposerFiles(files, { imagesOnly = false, imagesAllowed: allowed = imagesAllowed } = {}) {
    const descriptors = files.map((file) => {
      const filePath = typeof api?.pathForFile === "function" ? api.pathForFile(file) : "";
      return { file, name: file.name, size: file.size, type: file.type, path: filePath || "" };
    });
    // The updater only computes; what follows (notices, toasts, staging clipboard images) runs once React has
    // actually applied it. React may defer an updater past this call (a screenshot staged after an await while other
    // updates are queued), so the follow-up is scheduled from inside the updater with that run's outcome, never from a
    // microtask that could find nothing collected yet. A repeated run replaces the outcome; the follow-up runs once.
    let outcome = null, scheduled = false;
    setAttachments((entries) => {
      const referenced = descriptors.filter((item) => item.path);
      const clipboard = descriptors.filter((item) => !item.path);
      let next = entries, notices = [];
      const first = stageFiles(next, referenced, { imagesOnly, imagesAllowed: allowed, imageFallback, imageNotice });
      next = first.entries; notices = notices.concat(first.notices);
      for (const entry of first.added) if (entry.kind === "image") next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
      const second = stageFiles(next, clipboard.map((item) => ({ name: item.name, size: item.size, type: item.type, previewUrl: URL.createObjectURL(item.file) })), { imagesOnly: true, imagesAllowed: allowed, imageFallback, imageNotice });
      next = second.entries; notices = notices.concat(second.notices.filter((notice) => !notices.includes(notice)));
      const infos = [...new Set([...(first.infos ?? []), ...(second.infos ?? [])])];
      const pending = second.added.map((entry) => ({ entry, file: clipboard.find((item) => item.name === entry.name && item.size === entry.size)?.file }));
      outcome = { notices, infos, pending };
      if (!scheduled) { scheduled = true; queueMicrotask(() => followStaging(outcome)); }
      return next;
    });
  }
  function followStaging({ notices, infos, pending }) {
    if (infos.length && toasts) toasts.add(infos.join("\n"), { variant: "neutral" });
    if (notices.length && mode === "code" && toasts) stagingNotices(notices);
    else if (notices.length) {
      const text = notices.join("\n");
      setError(text);
      // notifyMaxImages (c099c328d :1565-1577): 'Maximum of {max} images allowed.' goes away after 8s.
      if (notices.some((notice) => isMaxImagesNotice(notice))) setTimeout(() => setErrorText((value) => (value === cleanErrorReason(text) ? "" : value)), MAX_IMAGES_TIMEOUT);
    }
    (async () => {
      for (const { entry, file } of pending) {
        try {
          if (!file) throw new Error(t("Failed to process image. You can try again."));
          const bytes = new Uint8Array(await file.arrayBuffer());
          const staged = await call("attachments:stage", { name: entry.name, type: entry.mime, bytes });
          updateComposerAttachments((entries) => (entries.some((item) => item.id === entry.id) ? markReady(entries, entry.id, { path: staged.path }) : entries));
        } catch (reason) {
          // The entry leaves wherever it now lives (live or stashed); the official notice follows only while it existed.
          const known = liveComposer.current.attachments.some((item) => item.id === entry.id)
            || [...composerDrafts.current.values()].some((stash) => stash.attachments.some((item) => item.id === entry.id));
          updateComposerAttachments((entries) => markFailed(entries, entry.id).entries);
          // c0fbbe82d Ha: a failed image is addError `p(f.formatMessage({…id:"5zZ44MiUDg"}),{error:t,…})`, a danger toast in Code.
          if (known) { revokePreview(entry); if (mode === "code" && toasts) toasts.add(t(IMAGE_PROCESS_ERROR), { variant: "danger" }); else setError(t(IMAGE_PROCESS_ERROR)); }
        }
      }
    })();
  }
  // Trusted files:search on the composer lane for "@" mentions (50 results,
  // superseded/cancelled requests resolve to an empty list).
  const mentionRequest = useRef(0);
  // The core's references for a folder (capabilities.references: OpenCode's `references` config), kept a minute.
  const mentionReferences = useRef(new Map());
  async function coreReferences(folder) {
    if (!folder || !coreSupports(boot?.core, "references")) return [];
    const cached = mentionReferences.current.get(folder);
    if (cached && Date.now() - cached.at < 60000) return cached.data;
    const data = await rpc("codeDesktop/references/list", { cwd: folder }).then((value) => (Array.isArray(value?.data) ? value.data : []), () => []);
    mentionReferences.current.set(folder, { at: Date.now(), data });
    return data;
  }
  // What the core's own @ names besides files (capabilities.mentionTargets: Qwen's @mcp: / @ext:), kept a minute.
  const mentionTargetCache = useRef(new Map());
  async function coreMentionTargets(folder) {
    if (!coreSupports(boot?.core, "mentionTargets")) return [];
    const key = folder || "";
    const cached = mentionTargetCache.current.get(key);
    if (cached && Date.now() - cached.at < 60000) return cached.data;
    const data = await rpc("codeDesktop/mentions/list", folder ? { cwd: folder } : {}).then((value) => (Array.isArray(value?.data) ? value.data : []), () => []);
    mentionTargetCache.current.set(key, { at: Date.now(), data });
    return data;
  }
  async function searchMentionFiles(query) {
    const trimmed = query.trim().slice(0, 64);
    const root = current ? undefined : (workdir || cwd);
    if (!current && !root) return [];
    const requestId = `mention-${++mentionRequest.current}`;
    try {
      // A bare '@' browses: the project's files, shallowest first (the official provider lists the index for '').
      const [result, references, targets] = await Promise.all([
        call("files:search", { pane: "composer", requestId, sessionId: current ?? null, homeWorkspace: current ? undefined : root, query: trimmed, browse: !trimmed }),
        coreReferences(workdir || cwd).catch(() => []),
        coreMentionTargets(workdir || cwd).catch(() => []),
      ]);
      const needle = trimmed.toLowerCase();
      // References first ('@docs'), then the core's own targets and sessions, then the project's files.
      const named = references.filter((entry) => !needle || entry.name.toLowerCase().includes(needle))
        .map((entry) => ({ reference: true, path: entry.name, target: entry.path, description: entry.description || entry.source?.repository || entry.path }));
      const literal = targets.filter((entry) => !needle || entry.name.toLowerCase().includes(needle) || entry.text.toLowerCase().includes(needle))
        .map((entry) => ({ literal: true, kind: entry.kind, name: entry.name, text: entry.text, description: [entry.kind === "extension" ? t("Extension") : t("Connector"), entry.description].filter(Boolean).join(" · ") }));
      // Sessions (ca80fca8d vN): the user's other sessions, '@[title]', which the app's own list_events tool reads
      // (agent-tools/sessions.mjs; sessionMentionsBlock on send). ZCode reads this folder's sessions itself as
      // '[#title](#id)' (capabilities.sessionMentions, ReadSessionContext).
      const folder = workdir || cwd;
      const native = coreSupports(boot?.core, "sessionMentions");
      const others = sessionMentionMatches(sessions.filter((entry) => !native || !sessionParentId(entry)), { current, query: trimmed, folder: native ? folder : null, native, archived: sessionArchived });
      // Agents (jj, agentMentionsEnabled = draft && agentsSupported): the core's own primary agents for the new session.
      const agents = !current && primaryAgents ? agentMentionMatches(primaryAgents.rows, trimmed) : [];
      // TN order: agents, sessions, then files (with the core's references and @ targets ahead of them).
      const files = mergeSessionOutputMatches(trimmed, result?.error ? [] : (result?.matches || []), mentionOutputs());
      return [...agents, ...others, ...named, ...literal, ...files];
    } catch { return []; }
  }
  async function searchSideMentionFiles(query) {
    if (!current) return [];
    const trimmed = query.trim().slice(0, 64);
    const result = await call("files:search", { pane: "side-composer", requestId: `side-mention-${++mentionRequest.current}`, sessionId: current, query: trimmed, browse: !trimmed });
    return mergeSessionOutputMatches(trimmed, result?.error ? [] : (result?.matches || []), mentionOutputs());
  }
  function mentionOutputs() {
    return current ? sessionOutputFiles(state.items[current], { workingDir: workdir || cwd, originCwd: sessionMetadata[current]?.originCwd,
      additionalDirectories: additionalFolders, homePath: boot?.host?.home, platform: boot?.host?.platform }) : [];
  }
  function rememberMention(option) {
    // An agent row chooses the new session's agent (jj onSelect → setSelectedAgent); nothing stays in the draft.
    if (option?.kind === "agent") { setAgentChoices((choices) => ({ ...choices, "": option.agent })); return; }
    setMentions((list) => (list.some((entry) => entry.path === option.path) ? list : [...list, { path: option.path, name: option.label, ...(option.target ? { target: option.target } : {}),
      ...(option.literal ? { literal: true } : {}), ...(option.session ? { session: option.session } : {}) }]));
  }
  // The mention chip's menu (c856385e2 Z for a ccd-files mention): Copy ▸ with the c3e58cab4 'Copied to clipboard.'
  // toast, Open in ▸ Files pane. Paths are relative to the root the '@' search ran in.
  // onOpenLink: the composer link bubble's Open link (ca80fca8d KM: http(s)/mailto/tel in the browser).
  const mentionActions = { root: workdir || cwd, onCopy: (text) => copyWithToast(text, t("Copied to clipboard.")), onOpen: (path) => openFileRef({ path }),
    onOpenLink: (url) => call("external", { url }).catch(actionFailed("open-link")) };
  // Queue bar actions over the real Codex queue with optimistic removal and
  // rollback; edit = delete + restore into the draft (official onEdit).
  async function queueCancel(id) {
    const threadId = queue.threadId, entry = queue.entries.find((item) => item.id === id);
    if (!threadId || queue.lockedIds.includes(id)) return;
    setQueue((current) => lockEntry(current, id));
    try {
      await rpc("thread/queue/delete", { threadId, queuedSubmissionId: id });
      if (entry?.clientUserMessageId) cancelAside(threadId, entry.clientUserMessageId, { remove: true });
      setQueue((current) => (current.threadId === threadId ? optimisticRemove(current, id).queue : current));
    } catch (reason) {
      setQueue((current) => unlockEntry(current, id));
      setError(reason.message);
      loadQueue(threadId);
    }
  }
  async function queueEdit(id) {
    const threadId = queue.threadId, entry = queue.entries.find((item) => item.id === id);
    if (!threadId || !entry || queue.lockedIds.includes(id)) return;
    // W14-code composer-10 (cc43287c9 Lc with mergeOverDraft, c227f4d5e cD): the message goes over a draft only when the
    // draft is text (not bash mode) and the message brings no images back; otherwise a draft refuses it (UfDkK7lgLJ).
    // The merge is c9180c9af's [message, draft] joined by a blank line.
    const restored = editableDraft(entry);
    const restagesImages = restored.attachments.some((item) => /\.(?:png|jpe?g|gif|webp|heic|bmp)$/i.test(item.path || item.name || ""));
    if (draft.trim() && (draft.startsWith("!") || restagesImages)) {
      const message = t("The input already has a draft. Clear it to pull this message back in.");
      // W14-code r4-composer-06: cc43287c9 UfDkK7lgLJ `{…, timeout: nT}` (nT = c03935b01 Oi = 8e3).
      if (toasts) toasts.add(message, { variant: "danger", timeout: MAX_IMAGES_TIMEOUT }); else setError(message);
      return;
    }
    setQueue((current) => lockEntry(current, id));
    try {
      await rpc("thread/queue/delete", { threadId, queuedSubmissionId: id });
      setQueue((current) => (current.threadId === threadId ? optimisticRemove(current, id).queue : current));
      // W14-code composer-15 (c227f4d5e tD): a message longer than 1e6 characters comes back as a Saved draft pill, not
      // editor text; the draft stays as it is.
      if (isHeldText(restored.text)) setAttachments((entries) => [...entries, makeHeldText(restored.text)]);
      else setDraft((value) => [restored.text, value.trim() ? value : ""].filter((part) => part.length > 0).join("\n\n"));
      // Lc v: attachments that couldn't come back are dropped with addWarning (LPNNW+cd/e, `{timeout: nT}`), raised once
      // after the updater (r4-composer-04/06).
      if (restored.attachments.length) stageAttachments((entries) => {
        const staged = stageFiles(entries, restored.attachments.map((item) => ({ name: item.name || attachmentBasename(item.path), path: item.path, type: "" })), { imagesAllowed, imageNotice });
        let next = staged.entries;
        for (const added of staged.added) if (added.kind === "image") next = markReady(next, added.id, { previewUrl: filePreviewUrl(added.path) });
        return { entries: next, notices: staged.notices };
      }, (notices) => { if (!notices.length) return; const dropped = t("Some attachments couldn’t return to the input and were dropped."); if (toasts) toasts.add(dropped, { variant: "warning", timeout: MAX_IMAGES_TIMEOUT }); else setError(dropped); });
      textarea.current?.focus();
    } catch (reason) {
      setQueue((current) => unlockEntry(current, id));
      setError(reason.message);
      loadQueue(threadId);
    }
  }
  // Send now (cf74bc599 nS/oS onSteer; cc43287c9 :38930-38946 queueBarSendNow → zr promote): the entry leaves the
  // queue (thread/queue/delete; deleted:false = the queue already started it) and goes into the running turn through
  // turn/steer, as Enter does while a turn runs. A refused steer puts it back at its old slot (thread/queue/add +
  // thread/queue/reorder) and says why.
  async function queueSteer(id) {
    const threadId = queue.threadId, index = queue.entries.findIndex((item) => item.id === id), entry = queue.entries[index];
    const turnId = threadId ? state.active[threadId] : null;
    if (!entry || !canSendNow(queue, id, { turnId, connected: !!boot?.connected, archived: !!session?.archived, steeringId: queueSteering, steerable: steerSupported })) return;
    setQueueSteering(id);
    setQueue((current) => lockEntry(current, id));
    let removed = false;
    try {
      const deleted = await rpc("thread/queue/delete", { threadId, queuedSubmissionId: id });
      removed = true;
      setQueue((current) => (current.threadId === threadId ? optimisticRemove(current, id).queue : current));
      if (deleted?.deleted === false) return;
      const clientUserMessageId = entry.clientUserMessageId || crypto.randomUUID();
      // The entry has already left the queue: a steer that throws (no live connection) is a refusal too, so it is re-added.
      const outcome = await call("steer", { threadId, expectedTurnId: turnId, input: entry.input, clientUserMessageId }).catch((reason) => ({ ok: false, message: reason?.message || "" }));
      if (outcome.ok) {
        const inputText = steerInputText(entry.input);
        const text = editableDraft(entry).text;
        setPendingSteers((all) => ({ ...all, [threadId]: [...(all[threadId] ?? []), { id: clientUserMessageId, input: entry.input, text, turnId, preview: entry.preview, inputText, baseline: steerTextCount(latestState.current.items?.[threadId], inputText) }] }));
        triggerAside({ threadId, messageUuid: clientUserMessageId, text, input: entry.input, lane: "next" });
        return;
      }
      const added = await rpc("thread/queue/add", { threadId, input: entry.input, clientUserMessageId });
      const addedId = added?.queuedSubmission?.id;
      if (addedId) {
        const listed = await rpc("thread/queue/list", { threadId }).catch(() => null);
        const order = restoredOrder((Array.isArray(listed?.data) ? listed.data : []).map((item) => item?.id), addedId, index);
        if (order) await rpc("thread/queue/reorder", { threadId, queuedSubmissionIds: order }).catch(() => {});
      }
      throw new Error(isNotSteerable(outcome) ? t("This turn can’t take new messages right now. The message stays queued.") : outcome.message || t("The message could not be sent to the running turn."));
    } catch (reason) {
      if (!removed) setQueue((current) => unlockEntry(current, id));
      // W14-code r5-shared-05: c6b8adeaf po's onError is addError "Couldn’t send the message now. It’s still in the queue."
      // (w0P9++Gewb, messageForLogging "epitaxy: queued promote failed") in Code; the reason only in the log.
      if (mode === "code" && toasts) { console.warn("epitaxy: queued promote failed", reason); codeDanger(t("Couldn’t send the message now. It’s still in the queue.")); }
      else setError(reason.message);
    } finally {
      setQueueSteering(null);
      loadQueue(threadId);
    }
  }
  async function queueReorder(fromId, toId) {
    const threadId = queue.threadId;
    if (!threadId) return;
    const { queue: next, rollback, ids } = optimisticReorder(queue, fromId, toId);
    if (next === queue) return;
    setQueue(next);
    try { await rpc("thread/queue/reorder", { threadId, queuedSubmissionIds: ids }); }
    catch (reason) {
      setQueue((current) => (current.threadId === threadId ? rollback(current) : current));
      // W14-code r5-shared-05: c6b8adeaf lo's onError is addError "Couldn’t reorder the queued messages. Try again."
      // (BVj7/FoCUK, messageForLogging "epitaxy: queued reorder failed") in Code; the reason only in the log.
      if (mode === "code" && toasts) { console.warn("epitaxy: queued reorder failed", reason); codeDanger(t("Couldn’t reorder the queued messages. Try again.")); }
      else setError(reason.message);
    }
  }
  async function init() {
    initInFlightRef.current = true;
    setLoading(true);
    try {
      const b = await call("init");
      registerCores(b.extensionCores); // imported Extension Pack cores (extension-packs.cjs)
      setBoot(withoutArchivedProjects(b)); // library-fix Q7: an archived project is in no picker or sidebar list
      setLocalPreferences(appearancePreferences(b.config));
      setSpeed(savedSpeed(b.config));
      setSidebarPreferences(b.config.sidebarPreferences || {});
      setSessionMetadata(b.config.sessionMetadata || {});
      setCustomGroups(b.config.customGroups || []);
      setSidebarSections(sidebarSectionsFor(b.config)); // as the sidebar-state snapshot: derived until the sections layout seeds it
      setPinnedOrder(Array.isArray(b.config.pinnedOrder) ? b.config.pinnedOrder : []);
      setProjectOrder(Array.isArray(b.config.projectOrder) ? b.config.projectOrder : []);
      sidebarRevision.current = b.config.sidebarRevision || 0;
      setDisplayName(b.config.displayName || "");
      // shared-2 $m: a stored number is clamped by qm (200..420), else Km.DEFAULT.
      setSidebarWidth(storedSidebarWidth(b.config.sidebarWidth));
      // shared-2 Zm {collapsed, sidebarWidth}: collapsed is restored with the width.
      collapsedRef.current = b.config.sidebarCollapsed === true;
      setCollapsed(collapsedRef.current);
      setFullScreen(b.fullScreen || false);
      setZoomFactor(Number.isFinite(b.zoomFactor) ? b.zoomFactor : 1);
      setPermission(savedPermission(b.config));
      setCwd(b.config.cwd);
      setTheme(b.config.theme);
      if (!currentRef.current) {
        // A session popout is a Code window (cd377abb5 si: File › New Window opens a code-draft).
        const next = NO_SIDEBAR ? 'code' : validSurface(b.config.mode) ? resolveSurface(b.config.mode, { coworkEnabled: b.coworkEnabled === true }) : 'code';
        if (next !== modeRef.current) switchComposerDraft(null, null, modeRef.current, next);
        setMode(next);
        surfaceFolders.current.code = b.config.cwd;
        if (next !== 'code') {
          const workspace = await call('surface-workspace', { surface: next });
          if (!currentRef.current && modeRef.current === next) setCwd(workspace.cwd);
          surfaceFolders.current[next] = workspace.cwd;
        }
      }
      const selected =
        b.models?.find((m) => m.model === b.config.model) ||
        b.models?.find((m) => m.isDefault) ||
        b.models?.[0];
      setModel(selected?.model || "");
      setEffort(
        selected?.supportedReasoningEfforts?.some(
          (e) => e.reasoningEffort === b.config.effort,
        )
          ? b.config.effort
          : selected?.defaultReasoningEffort || "medium",
      );
      // r3-composer-02: only b.error is a failure; b.warnings (main.cjs account/models refused, a save that failed) are notes.
      const localizeBootWarning = (msg) => {
        if (typeof msg !== "string") return "";
        const notInstalled = /^(.+?)\s+is not installed\. Install it in Settings › Cores, or put `?([^`\s]+)`? on your PATH\.$/.exec(msg.trim());
        if (notInstalled) {
          return t("{name} is not installed. Install it in Settings › Cores, or put {binary} on your PATH.", { name: notInstalled[1], binary: notInstalled[2] });
        }
        return msg;
      };
      if (mode === "code" && toasts) { setError(b.error || ""); for (const warning of b.warnings ?? []) codeWarning(localizeBootWarning(warning)); }
      else setError(b.error || b.warnings?.map(localizeBootWarning).join("\n") || "");
      if (b.approvalSnapshot)
        dispatch({ event: { ...b.approvalSnapshot, kind: "approval-snapshot" } });
      for (const notice of Array.isArray(b.connectionNotices) ? b.connectionNotices : []) dispatch({ event: notice });
      for (const operation of b.sessionOperations || []) dispatch({event:{...operation, kind:'session-operation', connectionId:b.approvalSnapshot?.connectionId, connectionEpoch:b.approvalSnapshot?.connectionEpoch}});
      // The window layout waits for a session listing: on a cold start, paint optimistically from remembered
      // threadMetadata (0ms) so the sidebar never blocks behind N × thread/read RPCs, then refresh in the background.
      if (side === 0 && b.connected) pendingWindowLayout.current = b.windowLayout ?? null;
      let listed = null;
      if (b.connected) {
        const own = b.config.threadIds || [];
        const threadMeta = b.config.threadMetadata || {};
        const engine = coreEngine(b.core);
        const ownForEngine = own.filter((id) => {
          const owner = sessionEngine(threadMeta[id]);
          return owner === null || owner === engine;
        });
        const canOptimisticInit = ownForEngine.length > 0 && ownForEngine.some((id) => Boolean(threadMeta[id]));
        if (canOptimisticInit) {
          listed = applyOptimisticSessions(b);
          const layoutTarget = b.windowLayout?.current;
          const layoutReady = !layoutTarget || sessionsRef.current.some((thread) => thread.id === layoutTarget && !foreignCoreOf(thread, sessionsCoreRef.current));
          if (side === 0 && layoutReady) restorePendingWindowLayout();
          void loadSessions(b, { restoreLayout: !layoutReady }).catch(() => {});
        } else {
          listed = await loadSessions(b, { restoreLayout: false });
        }
      }
      // The context usage main kept for threads still attached across a window reload (no core replays it then).
      if (b.connected && b.threadUsage && typeof b.threadUsage === "object") dispatch({ type: "usage-restore", usage: b.threadUsage });
      // Split view / windows: the secondary side opens the session it was split with; the primary side restores this
      // window's layout (a relaunch, or the session a new window was opened for: main.cjs windowLayout).
      if (side > 0 && initialSession && b.connected) navigate(initialSession);
      if (side === 0 && b.connected && listed && pendingWindowLayout.current !== undefined) restorePendingWindowLayout();
      // A foreign session clicked before the core switch reloaded this window (openForeignSession) opens now.
      if (side === 0 && b.connected) { const pending = takePendingForeignOpen(globalThis.sessionStorage, coreEngine(b.core)); if (pending) (navigateRef.current ?? navigate)(pending.id); }
      // A move to another core that a core switch reloaded this window in the middle of (driveCoreMove) carries on.
      if (side === 0 && b.connected) { const move = takePendingMove(globalThis.sessionStorage); if (move) void driveCoreMove(move, coreEngine(b.core)); }
    } catch (e) {
      setError(e.message);
    } finally {
      initInFlightRef.current = false;
      setLoading(false);
      setInitSettled(true);
    }
  }
  function resetCoreScopedCaches() {
    if (side === 0) customizeStore.reset();
    mentionReferences.current.clear();
    mentionTargetCache.current.clear();
    setToolsCatalog(null);
    setPlanLimits(null);
  }
  function applyPartitionedSessions(b, { active, archived, otherEngine, missing, missingIds, foreign = [] }, { optimistic = false } = {}) {
    const own = b.config.threadIds || [], archivedIds = b.config.archivedThreadIds || [];
    const listedActive = [...active, ...foreign.filter((row) => !row.archived)].sort((a, c) => (c.updatedAt ?? 0) - (a.updatedAt ?? 0));
    setSessions([...listedActive, ...archived, ...foreign.filter((row) => row.archived)]);
    setHiddenSessions(optimistic ? { otherEngine, missing: 0, missingIds: [] } : { otherEngine, missing, missingIds });
    sessionsCoreRef.current = coreEngine(b.core);
    // Tile layouts of hidden sessions are kept for when their core is back; wait for an authoritative listing before pruning.
    if (!optimistic) tileStore.prune([HOME_TILE_KEY, ...own, ...archivedIds, ...cloudSessionsRef.current.map((entry) => `cloud:${entry.id}`)]);
    sessionsOptimisticRef.current = optimistic;
    sessionsLoadedRef.current = true;
    setSessionsLoaded(true);
    return { active, archived };
  }
  function applyOptimisticSessions(b) {
    const own = b.config.threadIds || [], archivedIds = b.config.archivedThreadIds || [];
    const sessionMeta = b.config.sessionMetadata || {};
    const partitioned = partitionSessionsOptimistic({
      ids: own, metadata: b.config.threadMetadata || {}, archivedIds, engine: coreEngine(b.core),
      previousRows: sessionsRef.current, foreign: true, surfaceOf: (id) => sessionSurface(id, sessionMeta),
    });
    return applyPartitionedSessions(b, partitioned, { optimistic: true });
  }
  // Session list (thread/read per owned id + archived metadata). Marks the list
  // loaded so the home leaves its remembered-shape placeholder. Sessions of
  // the other core and unreadable ids are counted for the sidebar notice and
  // stay in config, so switching cores brings them back.
  const pendingWindowLayout = useRef(undefined);
  function restorePendingWindowLayout() {
    if (pendingWindowLayout.current === undefined) return;
    const layout = pendingWindowLayout.current;
    pendingWindowLayout.current = undefined;
    restoreWindowLayout(layout);
  }
  async function loadSessions(b, { restoreLayout = true } = {}) {
    const seq = ++sessionsLoadSeq.current;
    const own = b.config.threadIds || [], archivedIds = b.config.archivedThreadIds || [];
    const engine = coreEngine(b.core);
    const threadMeta = b.config.threadMetadata || {};
    // Skip thread/read RPCs for sessions whose remembered metadata already proves they belong to another core.
    const results = await Promise.allSettled(
      own.map((threadId) => {
        const owner = sessionEngine(threadMeta[threadId]);
        if (owner !== null && owner !== engine) return Promise.reject(null);
        return rpc("thread/read", { threadId, includeTurns: false });
      }),
    );
    if (seq !== sessionsLoadSeq.current) return null;
    // Multi-core sidebar (foreign-sessions-model.mjs): the other cores' Code sessions are listed too, from their
    // remembered metadata, each with its core; opening one switches to that core first (openForeignSession).
    const sessionMeta = b.config.sessionMetadata || {};
    const partitioned = partitionSessions({ ids: own, results, metadata: threadMeta, archivedIds, engine,
      foreign: true, surfaceOf: (id) => sessionSurface(id, sessionMeta) });
    const applied = applyPartitionedSessions(b, partitioned);
    // A listing that superseded init's own restores the layout init left pending (init restores after its own).
    if (restoreLayout) restorePendingWindowLayout();
    return applied;
  }
  // V3-w10-shell-auto-open-behavior (asar index.chunk-DNPOm2Zc rA → Fk, auto-open-files-watch.mjs): what an agent
  // edit's auto-open reads when it arrives. Browser tools = the hook is installed; launchAutoOpenFiles (G0); auto
  // verify of the session folder (isAutoVerifyEnabled: a launch.json whose autoVerify isn't false; known here for the
  // session this side's preview shows, and preview-agent-file re-checks it for every session); agentEditSessionState (gone / hidden / watched = shown in this window). A
  // sub-agent's edit belongs to its parent session (ownerThreadId).
  const autoOpenContext = useRef(null);
  autoOpenContext.current = (threadId) => {
    const id = childThreads.current.has(threadId) ? ownerThreadId(latestState.current, threadId) ?? threadId : threadId;
    const row = sessionsRef.current.find((thread) => thread.id === id), known = latestState.current.threads?.[id];
    const launch = id === previewOwner ? previewSnapshot?.launch : null;
    return { sessionId: id, cwd: known?.cwd || row?.cwd || null, browserTools: boot?.config?.agentPreview !== false,
      enabled: autoOpenFilesEnabled(boot?.config), autoVerify: launch?.exists === true && launch.autoVerify !== false,
      sessionState: autoOpenSessionState({ known: !!row || !!known, archived: row?.archived === true || known?.archived === true,
        visible: ((id === currentRef.current && previewAvailable) || splitStore.isShown(id)) && globalThis.document?.visibilityState !== "hidden" }) };
  };
  useEffect(() => {
    const handleEvent = (e) => {
      if(e.kind === "workflow") {setWorkflowRuns(old=>mergeWorkflow(old,e.run));return;}
      dispatch({ event: e });
      btwPane.queues.observe(e);
      keptAwakeStore.observe(e);
      sleepInterruptionStore.observe(e);
      if (side === 0) customizeStore.observe(e);
      if(e.kind === "desktop-navigate" && side === 0) openInFocusedSide(e.threadId);
      // A pane window's 'Add to prompt' (popout-add-to-prompt): queued for its session; a window not showing that
      // session opens it in the focused side, whose composer then takes the text.
      // A comment added, edited or removed in a popped-out Plan pane (main.cjs popout-plan-comments): kept here, where the
      // plan card sends the comments with Revise (the store is this renderer's, shared by its split sides).
      if (e.kind === "plan-comments" && side === 0 && typeof e.sessionId === "string") planCommentsStore.apply(e.sessionId, e.change);
      // R4f-popout F3 (layout-04, popout-r4f-relay.mjs, 2.42304.0 c03935b01 zo relay r): a comment over a draft asks
      // whether this window is on screen and, off screen, brings it forward; a session no side shows opens in a window
      // brought forward. A Terminal selection (attachContextToChat) is never raised.
      if (e.kind === "add-to-prompt" && side === 0 && typeof e.sessionId === "string" && typeof e.text === "string") {
        relayPanePrompt(e, { shown: (id) => splitStore.isShown(id) || currentRef.current === id, draft: paneComposers.draft,
          write: (id, text, meta) => promptAdditions.queue(id, text, meta), open: (id) => openInFocusedSide(id),
          getOnScreen: () => call("window-on-screen"), raise: () => { call("window-raise").catch(() => {}); } })
          .done.catch((reason) => setError(reason?.message ?? String(reason)));
      }
      if(e.kind === "desktop-archived") setSessions(rows=>rows.map(row=>row.id===e.threadId?{...row,archived:true}:row));
      // w13-coworkui-approval (cwf-33): main asked instead of a Cowork turn's Bypass / Auto (cowork-runtime/approval-policy.mjs
      // clampMode); ce401cf8e permission_mode_clamped's error toast (L3SmTmhYss / WO7zv5DRWf; no errorCategory locally).
      if (e.kind === "permission-mode-clamped" && side === 0) toasts?.add?.(e.permissionMode === "bypassPermissions" ? t("Bypass permissions isn’t available for this session. Asking for permissions instead.") : t("Auto mode isn’t available for this session. Asking for permissions instead."), { variant: "danger" });
      if (e.kind === "window") setFullScreen(e.fullScreen);
      if (e.kind === "zoom-factor" && Number.isFinite(e.zoomFactor)) setZoomFactor(e.zoomFactor);
      if (e.kind === "popouts") setPopouts(Array.isArray(e.popouts) ? e.popouts : []);
      // TR3 (c5638815a U parks the tile back): a docked /btw popout's tile shows its child again in this window.
      const btwDock = side === 0 ? btwDockTarget(e) : null;
      if (btwDock) tileStore.setSession(btwDock.parentId, { btwSessionId: btwDock.childId });
      // TR3 (shared-11 openPopout merging a new view): this /btw popout now shows another child of its parent.
      if (PANE_WINDOW?.pane === "session" && side === 0 && e.kind === "popout-session-view") seedBtwPaneWindow(tileStore, PANE_WINDOW.sessionId, e.sessionView);
      // B27: the side chat window closed. Its conversation comes back into this window's store; Open in main window
      // shows the panel again, while its X or the window's close button closed the side chat (cd377abb5 _i onClose).
      if (e.kind === "popout-docked" && e.pane === "side-chat" && typeof e.sessionId === "string" && side === 0) {
        if (e.data) sideChatStore.importThread(e.sessionId, e.data);
        // main sends the new popouts list only after this event: drop the closed window now, so the panel opening here
        // is not taken for a side chat still popped out (the re-pop effect would open an empty window again).
        setPopouts(list => list.filter(entry => !(entry.sessionId === e.sessionId && entry.pane === "side-chat")));
        if (e.entryPoint === "dock" && currentRef.current === e.sessionId) setSideChat({ open: true, pending: null });
      // R4g-btw BT3 (X7-14): a pane window closed because its session was archived or deleted does not dock back
      // (shared-11 closeSidePanePopoutsForSession drops the popout).
      } else if (e.kind === "popout-docked" && typeof e.sessionId === "string" && side === 0 && e.entryPoint !== "session-removed" && !(e.pane === "session" && e.entryPoint === "close")) openPaneTile(e.pane, e.sessionId);
      if (e.kind === "layout-command" && side === 0 && typeof e.requestId === "string") runLayoutCommandRef.current?.(e);
      // B27: a file reference opened in a popped-out Tasks or Terminal pane (main.cjs popout-open-file).
      if (e.kind === "open-file-ref" && side === 0 && typeof e.sessionId === "string" && e.ref && typeof e.ref.path === "string") {
        if (currentRef.current !== e.sessionId && !splitStore.isShown(e.sessionId)) openInFocusedSide(e.sessionId);
        if (currentRef.current === e.sessionId || !splitStore.isShown(e.sessionId)) requestAnimationFrame(() => openFileRef(e.ref));
      }
      // B27: the main window asks a popped-out side chat (this pane window) a /btw question or stages a selection.
      if (PANE_WINDOW?.pane === "side-chat" && e.kind === "popout-data" && e.pane === "side-chat" && e.data && typeof e.data === "object") {
        if (typeof e.data.stagedContext === "string" && e.data.stagedContext) sideChatStore.stageContext(PANE_WINDOW.sessionId, e.data.stagedContext);
        if (typeof e.data.pending === "string" && e.data.pending.trim()) void askSideQuestion({ rpc, threadId: PANE_WINDOW.sessionId, question: e.data.pending });
      }
      // The agent opened a page in a session's preview (preview_start / navigate): that session shows its Preview pane.
      if (e.kind === "preview-reveal" && typeof e.sessionId === "string" && side === 0) openPaneTile("preview", e.sessionId);
      // V3-w10-shell-auto-open-behavior: a file the agent wrote that the browser shows (HTML, SVG, images, PDFs, videos)
      // opens in its session's Preview pane — Fk's `!t.oI()` branch, `t.Tu.loadHtmlPreview(e, r, {sessionId: n})`
      // (no file tabs here): preview-agent-file loads it in the session's one agent-file tab, never over the user's
      // page; a failed open is dropped, as Fk's catch returns "skipped". V3-w11-sweep-shell-b: the pane opens once the
      // file did (the service also holds back HTML under the session folder's auto verify, `{ opened: false }`).
      const autoOpen = side === 0 && !PANE_WINDOW ? autoOpenTarget(e, autoOpenContext.current) : null;
      if (autoOpen) call("preview-agent-file", { sessionId: autoOpen.sessionId, path: autoOpen.path }).then((result) => { if (result?.opened !== false) openPaneTile("preview", autoOpen.sessionId); }, () => {});
      if (e.kind === "toggle-sidebar" && side === 0) toggleSidebarRef.current?.();
      // Menu commands go to the focused split side; the sidebar search lives in the primary side.
      if (e.kind === "navigate" && (e.delta === -1 || e.delta === 1) && splitActiveRef.current) travelShortcutRef.current?.(e.delta);
      if (MENU_COMMANDS.has(e.kind) && (e.kind === "open-search" ? side === 0 : splitActiveRef.current)) menuCommandRef.current?.(e);
      // Edit ▸ Find (app-menu.cjs ISr): the transcript's find bar (source-find-bar.jsx) opens or steps.
      if (e.kind === "find-open" && splitActiveRef.current && !dispatchTerminalFind(e.kind)) transcriptRef.current?.openFind?.();
      if (e.kind === "find-step" && splitActiveRef.current && !dispatchTerminalFind(e.kind,e.forward!==false)) transcriptRef.current?.stepFind?.(e.forward !== false);
      if (e.kind === "open-settings" && side === 0) { setMenu(null); setActionDialog(null); setWhatsNew(false); setShowSearch(false); setRename(null); setSettings(true); }
      if (e.kind === "stats" && e.stats && Array.isArray(e.stats.dailyActivity)) setStatsSnapshot(e.stats);
      // An Extension Pack was imported or removed: register its cores and re-render what keys on them.
      if (e.kind === "extensions" && Array.isArray(e.cores)) { registerCores(e.cores); setBoot(value => value ? { ...value, extensionCores: e.cores } : value); }
      if (e.kind === "connection") {
        if (!e.connected) {
          reconnectSeq.current += 1;
          resumed.current.clear();
          startingSessionsRef.current.clear();
          childThreads.current.clear();
          setQueue(emptyQueue(currentRef.current));
          setPendingSteers({});
          setSessions((rows) => rows.some((row) => row.status?.type === "active")
            ? rows.map((row) => row.status?.type === "active" ? { ...row, status: { type: "notLoaded" } } : row)
            : rows);
        } else if (e.switched) {
          resumed.current.clear();
          startingSessionsRef.current.clear();
          childThreads.current.clear();
          setQueue(emptyQueue(currentRef.current));
          setPendingSteers({});
        }
        // boot.core survives a disconnect; a (re)connect refreshes it (main.cjs connectionEvent).
        // Before init() resolves boot stays null (the catalog is still loading); init carries the fresher state.
        setBoot((b) => b && ({ ...b, connected: e.connected, ...(e.core ? { core: e.core } : {}) }));
        // Hot in-place assistant rename when another window or this switch changed cores (no full window reload).
        const assistantChanged = e.connected && typeof e.assistant === "string" && e.assistant !== getAssistantName();
        if (assistantChanged) {
          setAssistantName(e.assistant);
          resetCoreScopedCaches();
        }
        if (e.error && !coreSwitchReload.current) setError(e.error);
        // The event carries no catalog: a reconnect this side didn't start (Restart core or a core switch in another
        // window or the other split side, main's own core-restart.cjs) leaves the model menu on the old core's list.
        // init waits for main's connect (model/list) and answers with it; the effect on `models` re-picks a model the
        // new list lacks.
        else if (e.connected && !coreSwitchReload.current) {
          const rSeq = ++reconnectSeq.current;
          const reconnectTarget = currentRef.current;
          if (currentRef.current) loadQueue(currentRef.current);
          if (manualReconnectRef.current && e.switched) return;
          // Cold start: initial init() is awaiting this exact connect() and will apply boot + loadSessions itself.
          if (initInFlightRef.current && !bootRef.current) return;
          call("init").then((fresh) => {
            if (rSeq !== reconnectSeq.current || latestState.current.connected === false) return;
            if (!fresh?.connected) return;
            // bugcheck-1206 #7: init's config holds archived projects too; they stay out of the pickers (withoutArchivedProjects).
            if (Array.isArray(fresh.models)) setBoot((b) => b && withoutArchivedProjects({ ...b, models: fresh.models, ...(fresh.core ? { core: fresh.core } : {}), ...(fresh.account !== undefined ? { account: fresh.account } : {}), ...(fresh.config ? { config: fresh.config } : {}) }));
            if (fresh.config && sessionsLoadedRef.current && sessionsCoreRef.current !== coreEngine(fresh.core)) {
              const listed = applyOptimisticSessions(fresh);
              resetCoreScopedCaches();
              if (reconnectTarget && currentRef.current === reconnectTarget && !listed?.active.some((t) => t.id === reconnectTarget) && !listed?.archived.some((t) => t.id === reconnectTarget)) {
                const openSession = openSessionRef.current;
                if (openSession) void openSession(null);
              }
            }
            if (fresh.config) void loadSessions(fresh).catch(() => {});
            const target = reconnectTarget && currentRef.current === reconnectTarget ? reconnectTarget : null;
            if (target && !manualReconnectRef.current) {
              const cur = latestState.current;
              const hasDisconnectUnknown = (cur.items?.[target] || []).some((item) => item?.[connectionInterrupted] === true)
                || (cur.childThreads?.[target] || []).some((cid) => cur.agentLifecycle?.[cid]?.status === "unknown");
              const openSession = openSessionRef.current;
              if (hasDisconnectUnknown && openSession) void openSession(target, { retry: true });
            }
          }, () => {});
        }
      }
      // A sign-in or sign-out changed what the core lists (account-operations modelsChanged → main.cjs onModels).
      if (e.kind === "models" && Array.isArray(e.models)) setBoot((b) => b && ({ ...b, models: e.models }));
      if (e.method === "thread/status/changed" && typeof e.params?.threadId === "string" && e.params.status)
        setSessions((rows) => rows.some((row) => row.id === e.params.threadId)
          ? rows.map((row) => row.id === e.params.threadId ? { ...row, status: e.params.status } : row)
          : rows);
      if ((e.method === "thread/started" || e.method === "codeDesktop/thread/updated") && e.params?.thread?.id && isSubAgentThread(e.params.thread)) childThreads.current.add(e.params.thread.id);
      if (e.method === "codeDesktop/sideQuestion/delta" && typeof e.params?.requestId === "string" && typeof e.params?.text === "string") {
        for (const active of asideInFlight.current.values()) {
          if (active.requestId !== e.params.requestId || active.cancelled) continue;
          active.streamed += e.params.text;
          const partial = normalizeAsideText(active.streamed);
          if (partial) {
            const { threadId, messageUuid } = active;
            setSessionAsides((all) => {
              const prev = all[threadId]?.find((item) => item.messageUuid === messageUuid);
              return { ...all, [threadId]: upsertAsideRecord(all[threadId], { messageUuid, status: "streaming", text: partial, at: prev?.at ?? Date.now(), question: prev?.question ?? "", matchText: prev?.matchText ?? "" }) };
            });
          }
          break;
        }
      }
      if (e.method === "turn/completed") { if (typeof e.params?.threadId === "string") { startingSessionsRef.current.delete(e.params.threadId); cancelSessionAsides(e.params.threadId); } refreshSession(e.params.threadId); if (e.params.threadId === currentRef.current) { loadQueue(e.params.threadId); refreshRepoIdentity(workdirRef.current); refreshBackgroundRef.current?.(); } }
      if (e.method === "item/completed" && e.params?.threadId === currentRef.current && e.params?.item?.type === "commandExecution" && e.params?.item?.processId && e.params?.item?.exitCode == null) refreshBackgroundRef.current?.();
      // Steers the model never took: an interrupted turn discards them on the server, so they come back to the
      // composer (Codex input_restore.rs); after a normal end they are dropped once the transcript is reloaded.
      if (e.method === "turn/completed" && pendingSteersRef.current[e.params?.threadId]?.length) {
        const threadId = e.params.threadId, left = pendingSteersRef.current[threadId].filter((entry) => !e.params?.turn?.id || entry.turnId === e.params.turn.id);
        setPendingSteers((all) => ({ ...all, [threadId]: (all[threadId] ?? []).filter((entry) => !left.includes(entry)) }));
        if (e.params?.turn?.status === "interrupted" && left.length) restoreSteers(threadId, left);
      }
      // F08 (context-menu-shared.js:19421-19437 kR, sidebar-groups.js:9030-9040): a turn that completes
      // for a sidebar row other than the open session leaves it 'Unread response'; opening it clears it.
      if (side === 0 && e.method === "turn/completed" && !splitStore.isShown(e.params?.threadId) && unreadOnTurnCompleted({ threadId: e.params?.threadId, currentId: currentRef.current,
        knownIds: new Set(sessionsRef.current.map((thread) => thread.id)), ownerOf: (id) => childThreads.current.has(id) ? null : ownerThreadId(latestState.current, id) }))
        markUnreadUnlessShown(e.params.threadId); // R2-btw NBS-5: x_ skips a /btw child a session tile shows (v_)
      if (e.method === "thread/queue/changed" && e.params?.threadId === currentRef.current) loadQueue(e.params.threadId);
      // The agent put itself into plan mode (ACP bridge codeDesktop/thread/mode: Kimi's EnterPlanMode, Gemini's
      // enter_plan_mode): the picker follows, so the next turn goes out as Plan and the plan card leaves it.
      if (e.method === "codeDesktop/thread/mode" && e.params?.threadId === currentRef.current && e.params.permission === "plan") agentModeRef.current?.("plan");
      // The core's suggested next prompt (MiMo /predict, Qwen follow-up suggestions); a new turn drops it.
      if (e.method === "codeDesktop/promptSuggestion" && typeof e.params?.threadId === "string" && typeof e.params.suggestion === "string" && e.params.suggestion.trim())
        setPromptSuggestions((all) => ({ ...all, [e.params.threadId]: e.params.suggestion.trim().slice(0, 400) }));
      if (e.method === "turn/started" && typeof e.params?.threadId === "string") { startingSessionsRef.current.delete(e.params.threadId); setPromptSuggestions((all) => all[e.params.threadId] ? { ...all, [e.params.threadId]: null } : all); }
      // An agent-generated title (thread/name/updated) names the sidebar row and the window title.
      if (e.method === "thread/name/updated" && typeof e.params?.threadId === "string" && typeof e.params.threadName === "string" && e.params.threadName.trim())
        setSessions((rows) => rows.map((row) => row.id === e.params.threadId ? { ...row, name: e.params.threadName.trim() } : row));
      // A pull request the core bound to a session (codeDesktop/thread/pr: Qwen after `gh pr create`).
      if (e.method === "codeDesktop/thread/pr" && typeof e.params?.threadId === "string" && e.params.pr && typeof e.params.pr === "object")
        setSessions((rows) => rows.map((row) => row.id === e.params.threadId ? { ...row, codeDesktop: { ...row.codeDesktop, pr: e.params.pr }, prState: row.prState ?? "open", prLink: typeof e.params.pr.url === "string" ? e.params.pr.url : row.prLink ?? null } : row));
      if (e.method === "account/rateLimits/updated") setPlanLimits((previous) => mergeRateLimits(previous, e.params?.rateLimits));
      if (e.method === "account/updated" || e.kind === "connection") setPlanLimits(null);
      // An early account event must not turn a null boot into a partial one: that ends modelsLoading with no
      // catalog ('Default model', disabled) while model/list is still pending. init returns both snapshots.
      if(e.kind==='account-auth')setBoot(b=>b&&({...b,auth:e.auth}));
      if(e.kind==='account-snapshot')setBoot(b=>b&&({...b,account:e.account}));
      // Codex's own sidebar sections imported in main (codex-sections.cjs): the new pins and groups.
      if(e.kind==='sidebar-state'&&e.state)applySidebarState(e.state);
      if (e.kind === "worktree-phase" && typeof e.phase === "string") setSpawnPhase((value) => value && value.token === e.token ? { ...value, phase: e.phase } : value);
      // Another window or the other split side changed the session list or the settings (main.cjs emitSessionList /
      // emitConfig): this side's list and appearance follow.
      if (e.kind === "session-list") applySessionList(e);
      if (e.kind === "rewind-undo" && typeof e.threadId === "string") setRewindHolds((holds) => { const next = { ...holds }; if (e.hold) next[e.threadId] = e.hold; else delete next[e.threadId]; return next; });
      if (e.kind === "config-updated" && e.config && typeof e.config === "object") applySharedConfig(e.config);
      if (e.kind === "computer-use-in-use" && Array.isArray(e.sessions)) setComputerUseSessions(e.sessions);
      if (e.kind === "computer-use-dock-state") setCuDocked(e.docked === true);
      // Watch-record (main.cjs notify): a recording this view started is done (or discarded).
      if (e.kind === "watch-record-complete") watchRecordComplete.current?.(e);
      if (e.kind === "quick-entry-submit" && side === 0 && !PANE_WINDOW) quickEntrySubmit.current?.(e);
    };
    const eventBatcher = createRendererEventBatcher({
      onDeltaBatch: (batch) => {
        dispatch({ type: "batch", events: batch });
        for (const e of batch) {
          btwPane.queues.observe(e);
          keptAwakeStore.observe(e);
          sleepInterruptionStore.observe(e);
          if (side === 0) customizeStore.observe(e);
        }
      },
      onEvent: handleEvent,
      isFocused: () => typeof globalThis.document === "undefined" || typeof globalThis.document.hasFocus !== "function" || globalThis.document.hasFocus(),
    });
    const flushBatcherOnFocus = () => eventBatcher.flush();
    const flushBatcherOnVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") eventBatcher.flush();
    };
    window.addEventListener?.("focus", flushBatcherOnFocus);
    document.addEventListener?.("visibilitychange", flushBatcherOnVisible);
    const unsub = api?.onEvent((e) => eventBatcher.push(e));
    init();
    call("computer-use:in-use").then((list) => { if (Array.isArray(list)) setComputerUseSessions(list); }, () => {});
    // Stats load beside init, not after the whole connect: main.cjs needs only the
    // core's initialize (or last launch's kept result). The 'stats' push event
    // refreshes them after turns.
    loadStats();
    call("home-shape").then((shape) => {
      setDisplayName((value) => value || shape?.displayName || "");
    }).catch(() => {});
    if (side === 0 && !NO_SIDEBAR) call("sidebar-bootstrap").then((snap) => {
      if (!snap?.config || bootRef.current || sessionsLoadedRef.current) return;
      registerCores(snap.extensionCores);
      setSidebarPreferences(snap.config.sidebarPreferences || {});
      setSessionMetadata(snap.config.sessionMetadata || {});
      setCustomGroups(snap.config.customGroups || []);
      setSidebarSections(sidebarSectionsFor(snap.config));
      setPinnedOrder(Array.isArray(snap.config.pinnedOrder) ? snap.config.pinnedOrder : []);
      setProjectOrder(Array.isArray(snap.config.projectOrder) ? snap.config.projectOrder : []);
      sidebarRevision.current = snap.config.sidebarRevision || 0;
      setSidebarWidth(storedSidebarWidth(snap.config.sidebarWidth));
      collapsedRef.current = snap.config.sidebarCollapsed === true;
      setCollapsed(collapsedRef.current);
      if (snap.config.displayName) setDisplayName((value) => value || snap.config.displayName);
      if (!currentRef.current) {
        const nextMode = NO_SIDEBAR ? 'code' : validSurface(snap.config.mode) ? resolveSurface(snap.config.mode, { coworkEnabled: snap.coworkEnabled === true }) : 'code';
        if (nextMode !== modeRef.current) switchComposerDraft(null, null, modeRef.current, nextMode);
        setMode(nextMode);
        if (snap.config.cwd) {
          surfaceFolders.current.code = snap.config.cwd;
          if (nextMode === 'code') setCwd((value) => value || snap.config.cwd);
        }
      }
      const bootLike = { config: snap.config, core: snap.core ? { engine: snap.core } : undefined };
      const engine = coreEngine(bootLike.core);
      const partitioned = partitionSessionsOptimistic({
        ids: snap.config.threadIds || [],
        metadata: snap.config.threadMetadata || {},
        archivedIds: snap.config.archivedThreadIds || [],
        engine,
        previousRows: sessionsRef.current,
        foreign: true,
        surfaceOf: (id) => sessionSurface(id, snap.config.sessionMetadata || {}),
      });
      if (partitioned.active.length > 0 || partitioned.archived.length > 0 || (partitioned.foreign?.length ?? 0) > 0) {
        applyPartitionedSessions(bootLike, partitioned, { optimistic: true });
      }
    }).catch(() => {});
    return () => {
      window.removeEventListener?.("focus", flushBatcherOnFocus);
      document.removeEventListener?.("visibilitychange", flushBatcherOnVisible);
      eventBatcher.dispose();
      unsub?.();
    };
  }, []);
  async function loadStats() {
    try { setStatsSnapshot(await call("stats")); }
    catch { setStatsSnapshot(null); }
  }
  // W14-code r4 sidebar-new R4DC-N1 (E95; asar jPKPzV-P Uon `3264789062:{rule:"follows",condition:"sessionsRunOnThisComputer"}`):
  // the host's Home Action Center (attention / pull request rows, the landing-clear shape, its remembered counts) was
  // never mounted and is gone; the sidebar's hover card (source-sidebar-hover-card.jsx) answers a waiting session.
  // O6: the acknowledgement covers the session's timestamp and its failure (errorAt), whichever is later.
  async function ackSession(item) {
    applySidebarState(await call("session-ack", { id: item.id, ackedAt: acknowledgementTime(sessionTimestampMs(item), sessionMetadata[item.id]?.errorAt) }));
  }
  // B29 (shared-19 D6/k6): a failed session the user opens has had its failure seen; Home stops listing it.
  // WINDOW_KINDS.PANE (popped-out Tasks / Terminal / Side chat / /btw pane) never counts as viewing the session.
  const viewedSession = current ? sessions.find((item) => item.id === current) : null;
  const viewedErrorUnacked = !PANE_WINDOW && !!viewedSession && !state.active[current] && unackedError({ archived: sessionArchived(viewedSession),
    errorAt: sessionMetadata[current]?.errorAt, ackedAt: sessionMetadata[current]?.ackedAt, timestamp: sessionTimestampMs(viewedSession) });
  useEffect(() => {
    if (viewedErrorUnacked && viewedSession) ackSession(viewedSession).catch(() => {});
  }, [viewedErrorUnacked, viewedSession?.id]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    // Only the resolved light/dark is written (never "system"); a flip finishes
    // running colour transitions on the next frame (shared-7 wh/jh).
    const update = () => { writeThemeMode(document, resolveThemeMode(theme, media.matches)); };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme]);
  const [fontRevision, setFontRevision] = useState(0);
  useEffect(() => {
    const bump = () => setFontRevision((n) => n + 1);
    const onStorage = (event) => {
      if (!event?.key || event.key === PERSISTED_INTERFACE_FONT_KEY || event.key === CHAT_FONT_STORAGE_KEY) bump();
    };
    window.addEventListener(FONT_CHANGE_EVENT, bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(FONT_CHANGE_EVENT, bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const rawPrefs = appearancePreferences(localPreferences);
  const prefs = { ...rawPrefs, interfaceFont: resolveInterfaceFont(rawPrefs.interfaceFont, tileStorage) };
  // fix-r2 U-33 / U-34: the official editorPrefs store's root writers (settings-pages-host.jsx).
  useOfficialEditorPrefsRoot(prefs);
  // Official rg/sR: html carries data-system-font / data-dyslexic-font, and every
  // cds-root gets data-font (anthropic → "sans", otherwise the system branch;
  // OpenDyslexic rides on that branch through --font-ui-dyslexic).
  const cdsFont = cdsFontFor(prefs);
  // host-wiring root: the 4.16336.0 CdsRoot's font is "anthropic" | "system" (shared-frame Nr; 4.16336.0 shared-92 Ox:
  // `t=e==="anthropic"?"anthropic":"system"` → cdsFont), not the 3.6556.2 "sans" token cdsFont keeps for the old roots.
  const cdsCoreFont = prefs.interfaceFont === "anthropic" ? "anthropic" : "system";
  useEffect(() => { setPersona(boot?.config?.persona); }, [boot?.config?.persona]);
  useEffect(() => {
    // appearance-root.mjs: the same writer a popped-out pane window uses (PopoutApp), so both look alike.
    applyAppearanceRoot(document.documentElement, prefs, { setThemes: setCodeThemes, colors: codeThemeColors, storage: tileStorage });
    window.dispatchEvent(new Event("local-motion-change"));
    // Keyed on the appearance values, not the object: a model or effort save re-creates localPreferences
    // (applyConfirmedPreferences) and must not re-apply appearance or announce a motion change.
  }, [JSON.stringify(prefs), fontRevision]);
  useEffect(() => { writeSessionViews(localStorage, sessionViews); }, [sessionViews]);
  useEffect(() => { applyCustomTheme(document, boot?.config); }, [JSON.stringify(boot?.config?.customTheme ?? null)]);
  // titlebar-release-notes.js:5166-5168 B: markSeen() as soon as the notes open,
  // so the nudge hides once they close and returns only for a new version.
  const whatsNewHasNotes = LOCAL_RELEASE_NOTE_VERSIONS.includes(clientVersion);
  useEffect(() => {
    if (!whatsNew) return;
    const value = markSeenValue({ version: clientVersion, hasNotes: whatsNewHasNotes });
    if (value == null) return;
    try { writeSeenVersion(globalThis.localStorage ?? null, value); } catch {}
    setWhatsNewSeen(value);
  }, [whatsNew, whatsNewHasNotes]);
  // B (titlebar-release-notes.js:5156-5236) is a CDS Dialog: it stays mounted through its exit transition.
  const shownWhatsNew = useDialogRetention(whatsNew);
  const setSessionView = (sessionId, view) => setSessionViews((map) => withSessionView(map, sessionId, view, prefs.transcriptView));
  // W14-code r3 r3-composer-04: cc43287c9 jV — every pick (none comes through MCP here) checks the default-view nudge (kV):
  // the ctrl+o cycle ("keyboard") after AV's VIEW_NUDGE_DELAY (the next pick cancels it), the menu and the thinking toggle
  // at once. The check runs the latest render's closure, so a delayed one reads the session and views of its own time.
  const viewNudge = useRef({ timer: null, run: null });
  useEffect(() => () => { clearTimeout(viewNudge.current.timer); viewNudge.current.timer = null; }, []);
  viewNudge.current.run = (view, sessionId, shownView) => {
    // Eg: nothing before the preferences are in (boot); Chat has no transcript view.
    if (!boot || !toasts || mode === "chat") return;
    if (!viewNudgeApplies({ view, sessionId, currentSessionId: activeTranscriptKeyRef.current, defaultView: prefs.transcriptView,
      shownView: shownView ?? effectiveView(sessionViews[sessionId], prefs.transcriptView, { hasThinking }) })) return;
    const nudges = readViewNudges(localStorage), { next, due } = recordViewPick(nudges, view, sessionViewHash(sessionId));
    if (next !== nudges) writeViewNudges(localStorage, next);
    if (!due) return;
    // OV: title Idee9t9yBO, description Faw+gR5VMf, the sm secondary "Make default" (duoFVOQw++) that makes it the default
    // (yT, "nudge") and says so (DV jErybbljtP); EV marks the view nudged once it is shown.
    const label = t(TRANSCRIPT_VIEW_LABELS[view]);
    toasts.add({ title: t("Make {mode} your default view?", { mode: label }),
      description: t("You’ve picked {mode} in more than one session. You can change the default anytime in Settings.", { mode: label }),
      action: { label: t("Make default"), onClick: () => {
        updatePreferences({ transcriptView: view }).catch(actionFailed("save-preference"));
        toasts.add(t("{mode} is now the default view.", { mode: label }));
      } } });
    writeViewNudges(localStorage, markViewNudged(readViewNudges(localStorage), view));
  };
  const pickSessionView = (sessionId, view, via) => {
    setSessionView(sessionId, view);
    clearTimeout(viewNudge.current.timer); viewNudge.current.timer = null;
    if (via === "keyboard") viewNudge.current.timer = setTimeout(() => { viewNudge.current.timer = null; viewNudge.current.run?.(view, sessionId); }, VIEW_NUDGE_DELAY);
    else viewNudge.current.run(view, sessionId, view);
  };
  const activeTranscriptKey = cloudViewActive ? `cloud:${activeCloudSession.id}` : current;
  activeTranscriptKeyRef.current = activeTranscriptKey;
  const activeTranscriptItems = cloudViewActive ? (activeCloudSnapshot?.items ?? []) : items;
  const hasThinking = sessionHasThinking(activeTranscriptItems);
  // w13-close-chat-messages (chatui-thinking-search-01): a Chat conversation has no ctrl+o view — cc1aae219's timeline
  // always draws a thought as c05b96c7f Gg's folded step — so it reads as the Thinking view (reasoning kept, steps shut).
  const transcriptView = mode === "chat" ? "thinking" : effectiveView(sessionViews[activeTranscriptKey], prefs.transcriptView, { hasThinking });
  // Closed dialogs stay mounted through their exit transition (source-dialog.jsx useDialogRetention); the rename
  // form is keyed by its session so typing (a new rename object per keystroke) does not remount it.
  const shownActionDialog = useDialogRetention(actionDialog), shownConfirmDelete = useDialogRetention(confirmDelete);
  // W14-code r2 复核 (c48ea26ad X): the nested answer requestSessionDelete got before this "Delete session?" confirm
  // (W14-code r4 fr4-05: only ever "nothing asked" now; an answered question deletes without this confirm).
  const deleteNestedAnswer = useRef(null);
  // W14-code r3 fr3-03: the family's worktree reads a delete's "Delete all" checkAll made, by the asked session's id
  // (askNestedFamily), handed to each member's confirm (c48ea26ad Be's probes `d`).
  const nestedFamilyProbes = useRef(new Map());
  const shownWorktreeConfirm = useDialogRetention(worktreeQueue[0] ?? null), worktreeQueueAdvanced = useRef(0);
  // R4i-sidebar SI2 (Y1-R3-sidebar2-4): yY (sidebar-bulk-model confirmCouldntCheck) pushes onto this queue, as onto EY's lY.
  useEffect(() => connectWorktreeConfirmQueue((entry) => setWorktreeQueue((queue) => [...queue, { id: `couldnt-check:${entry.openedAt}:${queue.length}`, ...entry }])), []);
  // W14-code r5 fr5-05: the sidebar's menu-open worktree probes (shared-21 ho = shared-46 aD) read through main's IPC.
  useEffect(() => connectWorktreeProbes(call), []);
  // W14-code r5 复核 (fr5-05 补做): c9c63e0ed probes the open local session once per id (`W=()=>{U&&l([{id:H,type:"local"}])}`,
  // deps [H,U]; l = shared-46 aD), so the header menu's Archive (and ⌘⇧⌫) can read a dirty worktree that is already in.
  useEffect(() => { if (mode === "code" && current) prefetchWorktreeProbes([current]); }, [current, mode]);
  // W14-code r5 fr5-05: shared-22 YI / QI — the sessions archived while their worktree turned out dirty (the worktree kept),
  // listed in one warning toast while it is open.
  const keptDirtyArchives = useRef([]);
  // W14-code r2 fr2-01: the bulk flow's IX / LX (sidebar-bulk-model runBulkSessions) ask through the same family model
  // (c39a247c4 nestedSessionsToAsk = c48ea26ad Y) and run an asked family through sessionAction, which asks first.
  const nestedFamilyHost = useRef(null);
  nestedFamilyHost.current = { sessions, metadata: sessionMetadata, active: state.active, connected: !!boot?.connected && boot?.core?.capabilities?.btwChildSessions === true };
  const sessionActionRef = useRef(null);
  useEffect(() => connectNestedFamilies({
    nestedSessionsToAsk: (id, action) => {
      const host = nestedFamilyHost.current;
      if (!host.connected) return null;
      const family = nestedSessionFamily(id, action, { sessions: host.sessions, metadata: host.metadata, isWorking: (member) => !!host.active[member] });
      return nestedFamilyAsks(family, action) ? { nested: family.nested, canStay: family.canStay } : null;
    },
    run: (action, session) => sessionActionRef.current?.(action, session),
  }), []);
  const shownBypass = useDialogRetention(bypassMode.confirming && !menu), shownRename = useDialogRetention(rename?.id ?? null);
  // renameSelected: Jd's h ref, set once this open's field has selected its name on focus (renameDialogFor resets it).
  const lastRename = useRef(null), renameInput = useRef(null), renameSelected = useRef(null);
  const latestRename = useRef(new Map());
  if (rename) lastRename.current = rename;
  const renameShown = rename ?? lastRename.current;
  const actionDialogProps = (kind) => ({ open: shownActionDialog.open && actionDialog?.kind === kind, onExited: shownActionDialog.onExited });
  // source-sidebar.jsx filters the list by `search` even while the field is hidden, so hiding it
  // (Escape, ⌘K, its toolbar toggle, opening Settings) also clears the query, before paint.
  useLayoutEffect(() => { if (!showSearch) setSearch(""); }, [showSearch]);
  useEffect(() => {
    function key(e) {
      if (!splitActiveRef.current) return;
      // The sidebar and its search belong to the primary side: the secondary side hands those keys over.
      if (side !== 0 && ["toggle-sidebar", "search", "search-palette"].includes(globalShortcutCommand(e))) {
        e.preventDefault();
        if (!e.repeat) splitStore.toPrimary("windowKey", globalShortcutCommand(e));
        return;
      }
      // globalShortcutCommand (shortcuts-dialog-model.mjs) matches each chord exactly as this
      // handler always has; the Keyboard shortcuts dialog lists the same chords.
      const command = globalShortcutCommand(e);
      // B27 pane window: its ⌘W closes the window (the pane docks back); the session's other chords belong to the window
      // showing the session.
      if (PANE_WINDOW) {
        if (command === "close-session" && !(actionDialog || layerOpen())) { e.preventDefault(); if (!e.repeat) dockPaneWindow({ close: PANE_WINDOW.pane === "side-chat" }); }
        return;
      }
      if (command === "settings") { e.preventDefault(); setMenu(null); setActionDialog(null); setWhatsNew(false); setShowSearch(false); setRename(null); setSettings(true); return; }
      // qp s (2.42304.0 shared-16, session-cycle-model.mjs): ⌘⇧[ / ⌘⇧], Ctrl+Tab / Ctrl+Shift+Tab and ⌥↑ / ⌥↓ walk
      // the sidebar's session rows through the new-session page. Same guards as ⌘[ / ⌘]; every other key ends a held
      // sequence. A consumed step preventDefaults, so Go > Previous/Next Session's accelerator does not fire too.
      if (settings || actionDialog || rename || whatsNew) sessionCycler.current.reset();
      else if (sessionCycler.current.keydown(e)) { e.preventDefault(); return; }
      if (settings) return;
      if(command === "go-to-file"){
        if(e.defaultPrevented||actionDialog||rename||whatsNew||layerOpen()||!session||!workdir||section!=="new")return;
        e.preventDefault();if(!e.repeat)requestFileSearch("filter");return;
      }
      // sidebar-main.js:14680 Vf("toggle_sidebar") cmd+b. preventDefault marks
      // the key handled, so Electron does not also run the View menu's
      // CmdOrCtrl+B accelerator (key equivalents reach the page first and only
      // unhandled ones go to the menu); repeats are swallowed as well. While
      // Settings is open the key stays unhandled and the menu event meets the
      // same guard, so one press toggles at most once. "cmd" is Meta on this
      // macOS-only build; Ctrl+B stays the text fields' move-backward binding.
      if (command === "toggle-sidebar") {
        e.preventDefault();
        if (!e.repeat) toggleSidebarRef.current?.();
        return;
      }
      // ⌥⌘P/R/A/U/G/O: the open session's pin, rename, archive, read/unread, PR and fork (sessionChordRef).
      // W14-code r5 gates-r5-01 (E81): on the Code surface cf74bc599's chord block is `ccd_palette_session_actions` (not in
      // Uon: off), so the chords stay unhandled there; Chat / Cowork (c518a31cc Ne `_ &&`) are left to their own wave.
      if (isSessionChordCommand(command)) {
        if (modeRef.current === "code" && !codeSessionActionsGate()) return;
        handleSessionChordKeydown(e, command, { actionDialog, rename, whatsNew, menu, run: (cmd, opts) => sessionChordRef.current?.(cmd, opts) });
        return;
      }
      // qM shortcut "cmd+[" / "cmd+]" (sidebar-session.js:10742-10743), the
      // key equivalents of Go > Back/Forward (index.chunk-D6ATlqeD.js gyr
      // Cyr("Command+[","Command+]")). Handled like ⌘B above: preventDefault
      // keeps the menu's registered hidden-twin accelerator from firing too.
      if (command === "back" || command === "forward") {
        e.preventDefault();
        if (!e.repeat) travelShortcutRef.current?.(command === "back" ? -1 : 1);
        return;
      }
      // shortcuts_modal cmd+/ (shared-22-Cz3C_T8d.js:11709, :11740-11749): preventDefault +
      // stopPropagation, then I() = v(!0) opens the dialog (an open one stays open). The single
      // local dialog slot is not taken from another dialog, the rename form or a confirm.
      if (command === "shortcuts") {
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) openShortcuts();
        return;
      }
      // search_palette cmd+shift+k (sidebar-groups.js:4999-5047 sw: preventDefault + stopPropagation,
      // then open in search mode): opens and focuses the search, never toggles it.
      if (command === "search-palette") {
        e.preventDefault(); e.stopPropagation();
        openSearchRef.current?.();
        return;
      }
      // aR toggleDiff cmd+shift+d / toggleBrowser cmd+shift+f (pane-shortcuts.mjs):
      // handled like ⌘B (preventDefault, repeats swallowed) and routed through
      // paneShortcutRef, inert under the same overlays as toggleSidebarRef.
      // toggleTerminal ctrl+` / cmd+j (shared-21 aR; terminal-pane-model.mjs): like the pane keys above.
      if (isTerminalToggle(e)) {
        if (actionDialog || rename || whatsNew || layerOpen()) return;
        e.preventDefault();
        if (!e.repeat) toggleTerminalPane();
        return;
      }
      const paneKind = paneShortcutKind(e);
      if (paneKind) {
        e.preventDefault();
        if (paneShortcut(e)) paneShortcutRef.current?.(paneKind);
        return;
      }
      // pR cmd+w (shared-21-D098Wd--.js:14357-14360) with File > Close Session (index.chunk-ChZ67Jhw.js
      // iwr/owr): while a session view shows, ⌘W closes its focused (or first open) pane, else the session
      // view, which ⇧⌘T can reopen. Elsewhere, or under a menu or dialog, the key stays unhandled and File's
      // own ⌘W item (Close Pane / Close Window) applies.
      if (command === "close-session") {
        if (menu || actionDialog || rename || whatsNew || layerOpen() || !(session || cloudViewActive || splitView.open || SESSION_POPOUT) || section !== "new") return;
        e.preventDefault();
        if (!e.repeat) closeSessionView();
        return;
      }
      // reopenClosed cmd+shift+t (shared-21 :14261-14266; cb24e6301-6olw3OC9.js useReopenClosedShortcut,
      // inert under a modal layer).
      if (command === "reopen-closed") {
        if (menu || actionDialog || rename || whatsNew || layerOpen()) return;
        e.preventDefault();
        if (!e.repeat) reopenClosedSession();
        return;
      }
      // jumpPrevPrompt / jumpNextPrompt cmd+alt+up/down (shared-21 :14186-14268): the open session's previous or next
      // prompt of the user scrolls to the top of the transcript and takes the feed's focus.
      if (command === "jump-prev-prompt" || command === "jump-next-prompt") {
        // W14-code r5 gates-r5-01: c518a31cc He / shared-21 jumpPrevPrompt `{ promptJump: p }` (ccd_prompt_jump, not in Uon: off).
        if (!promptJumpGate()) return;
        if (menu || actionDialog || rename || whatsNew || layerOpen() || !current || section !== "new") return;
        e.preventDefault();
        jumpToPrompt(command === "jump-prev-prompt" ? -1 : 1);
        return;
      }
      // backgroundTasks ctrl+b (matchBy key): the Tasks pane's background list. A focused text field keeps ⌃B (move
      // backward), as the official binding skips editable targets.
      if (command === "background-tasks") {
        if (menu || actionDialog || rename || whatsNew || layerOpen() || !session || section !== "new") return;
        if (e.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
        e.preventDefault();
        if (e.repeat) return;
        if (openPanes.has("tasks")) closePaneTile("tasks");
        else { changeTileView({ taskViews: [] }); openPaneTile("tasks"); }
        return;
      }
      // file_upload cmd+u: Add › Add files or photos for the composer (a session or Home).
      if (command === "file-upload") {
        if (menu || actionDialog || rename || whatsNew || layerOpen() || section !== "new") return;
        e.preventDefault();
        if (!e.repeat) attachRef.current?.();
        return;
      }
      // cycleTranscriptMode ctrl+o (shared-21 :14189; code-workspace.js:1957-1958, :2273-2280 _e): the open
      // session's view steps through qa filtered by availability (transcript-view-model.mjs). The keyboard
      // path (c360a9e1c-GPs-MV9u.js um, via "keyboard") shows no 'Switched transcript view' toast (3.6556.2 has no
      // thinking toggle on the working line either, r4-composer-03).
      if (command === "transcript-view") {
        if (menu || actionDialog || rename || whatsNew || layerOpen() || !activeTranscriptKey || section !== "new" || !!e.target?.closest?.(TERMINAL_FOCUS_SELECTOR) || expandedTile === "terminal") return;
        e.preventDefault();
        pickSessionView(activeTranscriptKey, nextTranscriptView(transcriptView, { hasThinking }), "keyboard");
        return;
      }
      if (command === "new-session") {
        e.preventDefault();
        navigate(null);
      }
      // shared-21 keybindings: closePane cmd+\ (Backslash), toggleExpandPane cmd+shift+\.
      if ((command === "close-pane" || command === "expand-pane") && !menu && !actionDialog) {
        const kind = focusedPaneKind() ?? PANE_KINDS.find((candidate) => openPanes.has(candidate));
        if (kind) { e.preventDefault(); if (command === "expand-pane") toggleExpandTile(kind); else closePaneTile(kind); }
      }
      // A hidden search never filters: the query is cleared whenever the field hides (layout effect below).
      // ⌘K toggles through searchShortcutAction: opening always shows a usable field (see searchShortcut);
      // it does not open behind an action dialog, the rename form, What's New or another modal layer.
      if (command === "search") {
        e.preventDefault();
        if (showSearch || !(actionDialog || rename || whatsNew || document.getElementById("root")?.inert === true)) searchShortcut(true);
      }
      // Base UI useDismiss (vendor-frame-BmPfNbgY.js:16734-16748): a popup or dialog that handled
      // Escape prevents it, so nothing else closes; otherwise only the topmost local layer does.
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (menu) setMenu(null);
        else if (rename) setRename(null);
        else if (actionDialog) setActionDialog(null);
        // Nb / uR (sidebar-groups.js:2689-2695, sidebar-main.js:15186-15200): Escape closes the open peek
        // and refocuses 'Show sidebar' (an open sidebar menu took the Escape first).
        else if (closePeek({ focusTrigger: true })) e.preventDefault();
        else if (showSearch) setShowSearch(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // Km s/l: releasing the modifier (or every modifier) and leaving the window end a held cycle. 3.6556.2 Pg x
  // (gr("mousedown",S,w), w={capture:!0}): a capture-phase mousedown without Ctrl/⌘/⌥ ends it too.
  useEffect(() => {
    const cycler = sessionCycler.current, keyup = (e) => cycler.keyup(e), blur = () => cycler.reset(), mousedown = (e) => cycler.mousedown(e);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    window.addEventListener("mousedown", mousedown, { capture: true });
    return () => { window.removeEventListener("keyup", keyup); window.removeEventListener("blur", blur); window.removeEventListener("mousedown", mousedown, { capture: true }); };
  }, []);
  // c360a9e1c-GPs-MV9u.js:4655-4775 Zd T: a CAPTURE-phase window keydown while the composer panel is active
  // (chin-shortcuts.mjs). Inert for defaultPrevented events, under Settings/dialogs/rename/search, while a
  // non-chin menu is open, or with no composer chin. Plain Digit1-9 in the open Mode menu pick the Nth
  // rendered item (numberedModeItems; the item's own click path selects, closes and refocuses) from any target,
  // repeats included like T (:4728-4737, no repeat guard), and Digit0 is claimed but selects nothing; Mode/Model/
  // Effort chords are preventDefault'ed + stopPropagation'ed, never open on a repeat, and resolve through
  // qd/w onto the same anchors the chin buttons use — a disabled or missing trigger (a pending send disables
  // Mode and Model; F05 keeps them live during a turn) is a no-op. toggleFastMode is claimed only when honored (s && !a): a Fast tier
  // exists and the model menu's own Fast control would be enabled. Escape keeps the existing handlers
  // (SourceMenu document listener, SourceComposer's window stop listener and the bubble handler above).
  // useLayoutEffect, not useEffect: the listener closes over state, and a passive effect is re-registered only in
  // React's later passive-effect task, so right after a DefaultLane commit (e.g. the Fast save resolving: DOM reads
  // 'Fast mode on', fastSaving false) the window still held the previous closure (fastSaving true) and dropped the
  // chord — reproduced deterministically by work/claude-ui-sweep/0.2.120/chin-listener-race-probe.mjs. A layout
  // effect swaps the listener synchronously inside the same commit as the DOM.
  useLayoutEffect(() => {
    function chin(e) {
      if (e.defaultPrevented || settings || actionDialog || rename || showSearch || whatsNew || workflowLaunch || bypassMode.confirming) return;
      const openKind = chinKindOfMenu(menu?.kind);
      if (menu && !openKind) return;
      if (!splitActiveRef.current) return;
      const chinNode = scope().querySelector(".sc-chin");
      if (!chinNode || chinNode.closest("[inert]")) return;
      const digit = openKind === "mode" ? modeMenuDigit(e) : null;
      if (digit !== null) {
        e.preventDefault(); e.stopPropagation();
        if (digit >= 1) document.querySelector(`.sp-permission-menu [data-number-key="${digit}"]:not([data-disabled])`)?.click();
        return;
      }
      const command = chinShortcutCommand(e);
      if (!command) return;
      if (e.target?.closest?.(TERMINAL_FOCUS_SELECTOR)) return;
      if (cloudViewActive) {
        if (expandedTile === "terminal" || command === "fast") return;
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat && activeCloudSession.status === "running") {
          const slash = command === "model" ? "/model" : command === "effort" ? "/effort" : "/permissions";
          void sendAntigravityCloudPrompt(activeCloudSession.id, slash, { clearDraft: false });
        }
        return;
      }
      if (command === "model" && isIncognitoSurface(mode)) return; // w13-chatfn-history: ⇧⌘I is the incognito shortcut in Chat & Cowork (shared-1 / shared-21 oO)
      if (command === "fast") {
        // ca80fca8d B$ (:29068-29075): honored whenever the model menu's own Fast control is (s && !a), a running
        // turn included: the speed is saved at once and the next turn goes out with it, like Mode and Model.
        if (!fastTier || fastSaving || sending || !boot?.connected) return;
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) changeSpeed(nextSpeed()).catch(fastModeFailed);
        return;
      }
      e.preventDefault(); e.stopPropagation();
      // E21 c227f4d5e Q6 p (effortInModelMenu): no effort chip of its own — the effort lives in the model menu.
      const effortInModelMenu = !chinNode.querySelector(".sc-effort-trigger");
      const request = resolveChinRequest({ command, openKind, repeat: e.repeat, effortCount: efforts.length, modelCount: models.length, effortInModelMenu,
        modeCount: PERMISSION_OPTIONS.filter(option => option.value !== "bypass" || bypassMode.available).length });
      if (!request) return;
      if (request.action === "close") { closeMenu(); return; }
      // x6 (cc43287c9 :28518-28522) / Q6 `S(e==="effort"&&p)`: the effort request opens the model menu on its Effort submenu.
      const effortOpen = command === "effort" && effortInModelMenu, kind = request.kind;
      const trigger = chinNode.querySelector(effortOpen ? ".sc-composer .sc-model-trigger, [data-env-bar-host] .sc-model-trigger" : { mode: ".sc-permission", model: ".sc-model-trigger", effort: ".sc-effort-trigger" }[kind]);
      if (!trigger || trigger.disabled) return;
      openMenu(CHIN_MENU_KINDS[kind], trigger, effortOpen ? { effortOpen: true } : undefined);
    }
    window.addEventListener("keydown", chin, true);
    return () => window.removeEventListener("keydown", chin, true);
  });
  // cc43287c9-Bchz60VT.js:45084-45180 session pane keydown (pane-keys-model.mjs): on this side's document, after the
  // focused element's own handlers (bubble phase), Arrow / Page keys scroll the transcript with an eased animation from
  // anywhere that does not own them, Tab from inside the transcript moves into the composer (tryFocusComposer), and a
  // printable key typed outside every editor, menu and dialog goes to the end of the composer (focusAndInsert). Only
  // the focused split side listens; Settings and the local dialog slots stand it down like an open layer does.
  // ca1d33d05 bn: F6 / Shift+F6 cycle the page areas (sidebar, content area or session title, composer, side panes,
  // notifications); one listener per window, mounted by the primary side.
  useFocusRegionNavigation(side === 0);
  const paneKeyFacts = useRef(null);
  paneKeyFacts.current = {
    blocked: !!(settings || actionDialog || rename || whatsNew || menu || workflowLaunch || bypassMode.confirming || environmentEditor) || section !== "new" || (cloudViewActive && expandedTile === "terminal"),
    landing: !current && !cloudViewActive,
    activeCloud: cloudViewActive,
  };
  useEffect(() => {
    function paneKey(event) {
      const facts = paneKeyFacts.current;
      const transcript = transcriptRef.current;
      if (event.defaultPrevented) { transcript?.cancelKeyScroll?.(); return; }
      if (!splitActiveRef.current || facts.blocked) return;
      if (event.target?.closest?.(TERMINAL_FOCUS_SELECTOR)) return;
      const composer = facts.activeCloud ? cloudTextarea.current : textarea.current;
      const viewport = transcript?.getViewport?.() ?? null;
      const locked = !composer?.focusAndInsert || composer.getAttribute("aria-disabled") === "true" || !!composer.closest("[inert]");
      const action = paneKeyAction(event, paneKeyContext(event, { doc: document, transcript: viewport, landing: facts.landing, locked }));
      if (!action || action.type === "cancel") return;
      if (action.type === "scroll") {
        if (transcript?.keyScroll?.(action.key)) event.preventDefault();
        return;
      }
      if (action.type === "tab") {
        if (locked) return;
        composer.focus();
        const active = document.activeElement;
        if (active === composer || composer.contains(active)) event.preventDefault();
        return;
      }
      event.preventDefault();
      composer.focusAndInsert(action.char);
    }
    document.addEventListener("keydown", paneKey);
    return () => { document.removeEventListener("keydown", paneKey); transcriptRef.current?.cancelKeyScroll?.(); };
  }, []);
  // w13-close-main-jsx-tests (coworkui-panel-03): c21f11e6d cN binds the activity panel toggle through shared-6 Sb
  // `{enabled, code: "KeyS", boundStore: um, toggle}`: a capture keydown on this side's document, no repeat, not already
  // handled, Shift without Alt and ⌘ alone on a Mac (⌃ alone elsewhere), then preventDefault + stopPropagation and the
  // toggle. Enabled while this side shows a Chat or Cowork session (the panel's host); on Code ⇧⌘S stays the Preview
  // pane's Select element. While bound, the titlebar button's tooltip shows "cmd+shift+s" (shared-16 Oc `C = vc(kc)`).
  // sidebar-titlebar r4-06: only c21f11e6d (Cowork) passes ca2ef848d Lre its activityPanelToggleSlot, so a Chat session
  // has no activity panel and binds no ⇧⌘S.
  const activityKeyBound = mode === "cowork" && !!current && section === "new";
  const activityToggleRef = useRef(null);
  // U-05: shared-6 toggleForSession: while the session body is narrow the toggle flips the overlay, not the in-flow column.
  const activityInFlow = !sessionBody.narrow && (surfaceActivity[current] ?? mode === "cowork");
  const activityShown = sessionBody.narrow ? sessionBody.overlayOpen : activityInFlow;
  const toggleActivity = () => sessionBody.narrow ? sessionBody.setOverlayOpen(open => !open) : setSurfaceActivity(value => ({ ...value, [current]: !(value[current] ?? mode === "cowork") }));
  activityToggleRef.current = toggleActivity;
  useEffect(() => {
    if (!activityKeyBound) return;
    const mac = isMacPlatform();
    function activityKey(event) {
      if (event.repeat || event.defaultPrevented || event.code !== "KeyS" || !event.shiftKey || event.altKey) return;
      if (!(mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) || !splitActiveRef.current) return;
      event.preventDefault(); event.stopPropagation();
      activityToggleRef.current?.();
    }
    document.addEventListener("keydown", activityKey, true);
    return () => document.removeEventListener("keydown", activityKey, true);
  }, [activityKeyBound]);
  // retry: xu's Retry (approval-entry-current.js:4214 onRetry A) refetches the
  // same session in place, so it keeps the composer draft, attachments, queue
  // and history position that a navigation resets.
  async function openSession(id, { retry = false, surface, projectId = null, started = null } = {}) {
    if (id !== currentRef.current && guardFileEdits(() => openSession(id, { retry, surface, projectId, started }), { sessionId: currentRef.current, leavesSession: true })) return;
    // Another core's session (multi-core sidebar): that core is selected first, then the session opens on it.
    const foreignCore = id ? foreignCoreOf(sessionsRef.current.find((row) => row.id === id), sessionsCoreRef.current) : null;
    if (foreignCore) { void openForeignSession(id, foreignCore); return; }
    const previousSurface = modeRef.current;
    const targetSurface = started && surface ? surface : id ? sessionSurface(id, sessionMetadataRef.current) : surface ?? previousSurface;
    transcriptRef.current?.capture();
    const seq = ++loadSeq.current;
    const leaving = currentRef.current;
    // Code <-> Chat/Cowork HomeSwitch morph animation (Claude Desktop 2026-12-15 ce8e4326e):
    // capture the outgoing home DOM synchronously right before React commits the new surface.
    const fromHome = !leaving && section === "new" && !incognitoDraft && !cloudViewActive ? homeSurfaceKind(previousSurface) : undefined;
    const toHome = !id && !incognitoDraft && !cloudViewActive ? homeSurfaceKind(targetSurface) : undefined;
    if (!NO_SIDEBAR && !PANE_WINDOW && side === 0 && !splitStore.getState().open && fromHome && toHome && fromHome !== toHome) {
      startHomeSwitch(fromHome, toHome);
    } else if (!NO_SIDEBAR && !PANE_WINDOW && side === 0 && (id || leaving || section !== "new" || incognitoDraft || cloudViewActive)) {
      clearHomeSwitchAnchor();
    }
    releaseSession(currentRef.current, id);
    setActionDialog(null);
    setLoadError(null);
    setTurnRequested(null);
    // Home keeps a Files pane that was open in the session being left (local
    // home behavior: the file browser over the chosen folder stays available).
    if (!id && currentRef.current) {
      const leaving = tileStore.getSession(currentRef.current);
      if (leaving?.tileLayout && tileIds(baseTileLayout(leaving)).has("files")) openPaneTile("files", HOME_TILE_KEY);
    }
    currentRef.current = id;
    setCurrent(id);
    if (id && !PANE_WINDOW && sessionMetadataRef.current[id]?.unread) updateSessionMetadata(id, { unread: false }).catch(actionFailed("mark-read"));
    // Leaving Home for a session drops a pending custom-group "New session" (F08 Mz).
    if (id) setDraftGroup(null);
    setError("");
    if (!retry) {
      setTaskFocus(null);
      if (leaving && leaving !== id) agentOpeners.current.delete(leaving);
      switchComposerDraft(leaving, id, previousSurface, targetSurface, projectDraftRef.current, id ? null : projectId);
      projectDraftRef.current = id ? null : projectId;
      setProjectDraftId(projectDraftRef.current);
      setQueue(emptyQueue(id));
      setAdditionalFolders(id ? sessionMetadataRef.current[id]?.additionalFolders || [] : []);
    }
    setMode(targetSurface);
    if (!id && surfaceFolders.current[targetSurface]) setCwd(surfaceFolders.current[targetSurface]);
    if (!id) {
      applySessionModel(null);
      setLoading(false);
      return;
    }
    // A session just created by thread/start (/clear): already active and empty — hydrate directly without a redundant
    // thread/resume or history round-trip.
    if (started?.thread?.id === id) {
      resumed.current.add(id);
      applySessionModel(id, started);
      setHistoryUnavailable((value) => value === id ? null : value);
      setHistoryTruncated((value) => value === id ? null : value);
      const snapState = latestState.current;
      dispatch({ type: "hydrate", id, thread: { ...started.thread, turns: started.thread.turns ?? [] }, baselineItems: snapState.items[id], baselineActive: snapState.active[id], baselineActiveVersion: snapState.activeVersions?.[id] });
      if (started.thread.cwd) setCwd(started.thread.cwd);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const baselineState = latestState.current;
      const baselineItems = baselineState.items[id], baselineActive = baselineState.active[id], baselineActiveVersion = baselineState.activeVersions?.[id];
      const known = knownThread(id);
      const isArchived = known?.archived;
      // 0.155.1: only historyMode "legacy" still hydrates the whole thread in
      // one response. A paginated thread is resumed with excludeTurns:true and
      // paged, which is what keeps the deprecationNotice from being emitted.
      // `route` is captured from the same Thread that shapes the request, so
      // hydration can never take the branch the request did not ask for.
      const route = historyRoute(known);
      const r = await rpc(isArchived ? "thread/read" : "thread/resume", isArchived
        ? historyReadParams(id, known)
        : historyResumeParams({
            threadId: id,
            ...threadPermissionParams({permission: bypassMode.forSession(id, known?.cwd || cwd, targetSurface), mode: targetSurface, ...permissionHints()}),
          }, known));
      if (!isArchived) resumed.current.add(id);
      // Left while it was resuming: release it now, not at the next visit.
      if (seq !== loadSeq.current) { releaseSession(id, currentRef.current); return; }
      applySessionModel(id, r);
      const history = await loadThreadHistory(rpc, { threadId: id, thread: r.thread, route, initialPage: r.initialTurnsPage ?? null });
      const shown = await withImportPrefix(id, { ...r.thread, turns: history.turns });
      if (seq === loadSeq.current) {
        setHistoryUnavailable((value) => historyMissing(history, known, r.thread) ? id : value === id ? null : value);
        setHistoryTruncated((value) => history.truncated ? id : value === id ? null : value);
        const turns = shown.turns || [];
        const settled = !latestState.current.active?.[id] && r.thread?.status?.type !== "active" && !turns.some((turn) => turn?.status === "inProgress");
        const hasSnapshotItems = turns.some((turn) => Array.isArray(turn?.items) && turn.items.length > 0);
        const hadDisconnectItems = (baselineItems || []).some((item) => item?.[connectionInterrupted] === true);
        dispatch({ type: "hydrate", id, thread: shown, baselineItems, baselineActive, baselineActiveVersion, ...(settled && hasSnapshotItems && hadDisconnectItems ? { replaceHistory: true } : {}) });
        if (r.thread.cwd) setCwd(r.thread.cwd);
        if (!isArchived) loadQueue(id);
      }
    } catch (e) {
      if (seq === loadSeq.current) {
        setLoadError({ id, message: e.message });
        // An empty pane shows the source failure state instead of the raw
        // message; with displayed rows on screen the composer banner still
        // reports it. The count is the render's shownRows (items + local command
        // and workflow rows, after grouping), not this closure's stale items, so
        // exactly one of the alert and the banner reports every failure.
        if (shownRowCount.current.id === id && shownRowCount.current.count > 0) setError(e.message);
      }
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }
  // DeepSeek: unsubscribe a session the user left once nothing is in flight,
  // so its Harness write lock is free for the DeepSeek app (session-unload-model).
  // A later send, resume or session action reopens it through the core.
  function releaseSession(previous, next) {
    // Split view: a session the other side shows (a swap, a move) stays subscribed.
    const otherSide = splitStore.sideShowing(previous);
    if (otherSide !== null && otherSide !== side && splitStore.getState().open) return;
    const work = sessionWork({ id: previous, active: state.active, approvals: state.approvals, ownerOf: (threadId) => ownerThreadId(state, threadId) });
    // turnRequested stays set after its turn ends, so it is not "in flight"; a
    // turn/start just answered is guarded by the core (running agent or inbox).
    const busy = work.active || operationPending(state.operations?.[previous]) || actionLock.current.has(previous)
      || (sending && current === previous);
    const queued = queue.threadId === previous && queue.entries.length > 0;
    if (!shouldUnload({ previous, next, engine: (bootRef.current ?? boot)?.core, active: busy, pendingApproval: work.pendingApproval, queued, resumed: resumed.current })) return;
    resumed.current.delete(previous);
    rpc("thread/unsubscribe", { threadId: previous }).catch(() => {});
  }
  useEffect(() => {
    if (resumed.current.size === 0) return;
    const engine = (bootRef.current ?? boot)?.core;
    const splitState = splitStore.getState();
    const splitShown = splitState.open ? (splitState.sides || []).map((entry) => entry?.current).filter(Boolean) : [];
    const visibleIds = [current, currentRef.current, ...splitShown].filter(Boolean);
    const busyIds = new Set(startingSessionsRef.current);
    for (const id of resumed.current) {
      if (
        operationPending(state.operations?.[id]) ||
        actionLock.current.has(id) ||
        (sending && (current === id || currentRef.current === id)) ||
        (pendingSends[id] || []).some((entry) => entry?.status !== "failed")
      ) {
        busyIds.add(id);
      }
    }
    const unloadIds = settledBackgroundUnloads({
      resumed: resumed.current,
      current: currentRef.current ?? current ?? null,
      visibleIds,
      engine,
      active: state.active,
      approvals: state.approvals,
      queuedThreadId: queue.threadId,
      queuedCount: queue.entries.length,
      busyIds,
      ownerOf: (threadId) => ownerThreadId(state, threadId),
    });
    for (const id of unloadIds) {
      resumed.current.delete(id);
      rpc("thread/unsubscribe", { threadId: id }).catch(() => {});
    }
  }, [
    current,
    splitView,
    boot?.core,
    state.active,
    state.approvals,
    state.operations,
    state.threadParents,
    queue.threadId,
    queue.entries.length,
    sending,
    pendingSends,
    settledUnloadTick,
  ]);
  const closeSideChat = useCallback(() => setSideChat(value => value.open ? { open: false, pending: null } : value), []);
  // B27 side chat window (cd377abb5 _i): while this session's side chat has its own window the panel stays hidden here,
  // and opening it again (⌘;, /btw, Ask about a selection) brings that window forward with the question or selection.
  const sideChatPoppedOut = !!current && popoutKeys.has(`${current}:side-chat`);
  const chatSideChatOpen = useChatSideChatOpen(mode === "chat" ? current : null); // G9: the View menu's Side Chat check in Chat
  const btwEligible = mode === 'code' && !!current && !session?.archived && !PANE_WINDOW && !sideChatPoppedOut && boot?.core?.capabilities?.btwChildSessions === true;
  useEffect(() => {
    if (!btwEligible || !sideChat.open || sideChat.legacy) return;
    const context = sideChatStore.get(current).stagedContext;
    if (context !== null) sideChatStore.clearStagedContext(current);
    setSideChat({ open: false, pending: null });
    void btwPane.controller.open({ parentId: current, question: sideChat.pending ?? '', context, permission: effectivePermission }).catch(error => setError(error.message));
  }, [btwEligible, sideChat, current, effectivePermission, btwPane.controller]);
  const popOutSideChat = (bounds) => {
    const id = currentRef.current;
    if (!id) return;
    const seed = sideChatStore.exportThread(id);
    if (!seed) return;
    call("popout-open", { sessionId: id, pane: "side-chat", ...(bounds ? { bounds } : {}), seed })
      .then(() => setSideChat({ open: false, pending: null })).catch((reason) => setError(reason.message));
  };
  useEffect(() => {
    if (!sideChatPoppedOut || !sideChat.open || !current) return;
    const staged = sideChatStore.get(current).stagedContext;
    if (sideChat.pending || staged !== null) call("popout-sync", { sessionId: current, pane: "side-chat", data: { pending: sideChat.pending ?? null, stagedContext: staged } }).catch(() => {});
    if (staged !== null) sideChatStore.clearStagedContext(current);
    call("popout-open", { sessionId: current, pane: "side-chat" }).catch(() => {});
    setSideChat({ open: false, pending: null });
  }, [sideChat, sideChatPoppedOut, current]);
  useEffect(() => { setSideChat(value => value.open ? { open: false, pending: null } : value); }, [current]);
  // A reconnect onto a core without side questions closes an open card.
  useEffect(() => { if (!commandContext.sideQuestions) setSideChat(value => value.open ? { open: false, pending: null } : value); }, [commandContext.sideQuestions]);
  useEffect(() => {
    const toggle = (event) => {
      if (event.repeat || event.isComposing || !event.metaKey || event.shiftKey || event.altKey || event.ctrlKey || event.key !== ";") return;
      if (!currentRef.current || settings || !splitActiveRef.current) return;
      // G9: in Chat, ⌘; is Chat's side chat (its own btw_side_chat listener, ca2ef848d c0: source-chat-side-chat-v4-adapters.jsx).
      if (modeRef.current === "chat") return;
      // A core without side questions (Codex) leaves ⌘; alone; an open card still closes.
      if (!sideQuestionsRef.current) { setSideChat(value => value.open ? { open: false, pending: null } : value); return; }
      event.preventDefault(); event.stopPropagation();
      setSideChat(value => ({ open: !value.open, pending: null }));
    };
    document.addEventListener("keydown", toggle, true);
    return () => document.removeEventListener("keydown", toggle, true);
  }, [settings]);
  // A Home entry keeps the surface (and project) it showed, so Back / Forward return to that Home rather than to
  // whichever surface is current (the Chat / Code switch and the Projects composer navigate between Homes).
  const historyAtRef = useRef(historyAt);
  historyAtRef.current = historyAt;
  const homeHistoryEntry = (surface, projectId) => ({ page: "home", surface, projectId: projectId ?? null });
  const isHomeHistoryEntry = (entry) => entry == null || entry?.page === "home";
  // The Home a navigation leaves (the window's first entry is a bare null) records what it showed, read before the
  // navigation changes it (the updater may run later).
  const withLeftHomeRecorded = (at) => {
    const left = currentRef.current ? null : homeHistoryEntry(modeRef.current, projectDraftRef.current);
    return (entries) => left && isHomeHistoryEntry(entries[at]) ? entries.map((entry, index) => index === at ? left : entry) : entries;
  };
  function navigate(id, options = {}) {
    if (typeof id === "string" && id.startsWith("cloud:")) {
      const cloudId = id.slice(6);
      if (cloudId) {
        if (!currentRef.current && modeRef.current === "code" && section === "new" && typeof activeCloudSessionIdRef !== "undefined" && activeCloudSessionIdRef.current === cloudId) {
          return;
        }
        if (currentRef.current && guardFileEdits(() => navigate(id, options), { sessionId: currentRef.current, leavesSession: true })) return;
        const shownOn = splitStore.getState().open ? splitStore.sideShowing(id) : null;
        if (shownOn !== null && shownOn !== side) { splitStore.focus(shownOn, { move: true }); return; }
        closePeek();
        setDraftGroup(null);
        setSection("new");
        setRoutineSelection(null);
        setMenu(null);
        const recordLeft = withLeftHomeRecorded(historyAt);
        setHistory((h) => [...recordLeft(h).slice(0, historyAt + 1), id]);
        setHistoryAt(historyAt + 1);
        if (currentRef.current || modeRef.current !== "code") openSession(null, { surface: "code" });
        if (typeof setActiveCloudSessionId === "function") setActiveCloudSessionId(cloudId);
        noteSessionSwitch(id);
        return;
      }
    }
    if (id !== currentRef.current && guardFileEdits(() => navigate(id, options), { sessionId: currentRef.current, leavesSession: true })) return;
    // Split view: a session the other side already shows is focused there, never opened twice in one window.
    const shownOn = id && splitStore.getState().open ? splitStore.sideShowing(id) : null;
    if (shownOn !== null && shownOn !== side) { splitStore.focus(shownOn, { move: true }); return; }
    // shared-19 Rh -> Mh: opening a row (or any navigation) closes the collapsed sidebar's peek.
    closePeek();
    // Any navigation drops a pending custom-group "New session" (groupAction sets it after navigating).
    setDraftGroup(null);
    if (!options.keepCloudSession && typeof setActiveCloudSessionId === "function") setActiveCloudSessionId(null);
    setSection("new");
    setRoutineSelection(null);
    setMenu(null);
    const entry = id ? id : homeHistoryEntry(options.surface ?? modeRef.current, options.projectId);
    const recordLeft = withLeftHomeRecorded(historyAt);
    setHistory((h) => [...recordLeft(h).slice(0, historyAt + 1), entry]);
    setHistoryAt(historyAt + 1);
    openSession(id, options);
    noteSessionSwitch(id);
  }
  // Split-view tip (c11959232 yd/wd/bd/Td): switching back and forth between two sessions (A, B, A, B within 30 s)
  // offers to show them side by side (split-view-model.mjs splitSuggestionNavigate: at most 3 shows, once per run,
  // dismissal backoff, retracted on leaving the pair). Tracked only while the card could show (Ed gate: the primary
  // side of a full window, no split, no Settings or dialog over the session); the counters persist per renderer.
  const splitTipModel = useRef(null);
  function updateSplitTip(next) {
    const before = splitTipModel.current;
    splitTipModel.current = next;
    if (!before || JSON.stringify(persistedSplitSuggestion(before)) !== JSON.stringify(persistedSplitSuggestion(next))) writeSplitSuggestion(next);
    setSplitTip(next.partner !== null ? { partner: next.partner } : null);
  }
  const splitTipGate = () => !NO_SIDEBAR && side === 0 && !splitStore.getState().open && !settings && !actionDialog;
  function noteSessionSwitch(id) {
    if (NO_SIDEBAR || side !== 0) return;
    const model = splitTipModel.current ?? readSplitSuggestion();
    if (!splitTipGate()) { switchHistory.current = []; updateSplitTip(retractSplitSuggestion(model)); return; }
    const result = splitSuggestionNavigate(model, switchHistory.current, id, Date.now(), { splitOpen: splitStore.getState().open });
    switchHistory.current = result.history;
    // Ed: the card's first render counts as a show.
    updateSplitTip(result.state.pairKeys !== null ? splitSuggestionShown(result.state) : result.state);
  }
  // Td/Sd: the card retracts when split view opens or its gate closes (it does not come back this run).
  useEffect(() => {
    const model = splitTipModel.current;
    if (model && model.pairKeys !== null && (splitView.open || settings || actionDialog)) updateSplitTip(retractSplitSuggestion(model));
  }, [splitView.open, !!settings, !!actionDialog]);
  useEffect(() => () => { if (!NO_SIDEBAR && !PANE_WINDOW && side === 0) cancelHomeSwitch(); }, []);
  function closeSplitTip(outcome) {
    const model = splitTipModel.current ?? readSplitSuggestion();
    updateSplitTip(outcome === "accepted" ? acceptSplitSuggestion(model) : dismissSplitSuggestion(model, Date.now()));
  }
  // cbd6c85c8 be(() => ed.clear()): remembered Sessions page searches end with the engine or signed-in account.
  useEffect(() => clearSessionsPageSearches, [coreEngine(boot?.core), sessionsPageAccountScope(boot?.account)]);
  function showSessionsPage(surface = "code") {
    closePeek();
    setMenu(null);
    const route = sessionsPageRoute(surface);
    setSessionsPageSurface(route.surface);
    setSection("sessions");
    setHistory(entries => [...entries.slice(0, historyAt + 1), route]);
    setHistoryAt(historyAt + 1);
  }
  function travel(delta) {
    const at = historyAt + delta;
    if (at < 0 || at >= history.length) return;
    setHistoryAt(at);
    closePeek();
    setMenu(null);
    if (isSessionsPageRoute(history[at])) {
      if (typeof setActiveCloudSessionId === "function") setActiveCloudSessionId(null);
      setSessionsPageSurface(history[at].surface);
      setSection("sessions");
      return;
    }
    setSection("new");
    if (typeof history[at] === "string" && history[at].startsWith("cloud:")) {
      const cloudId = history[at].slice(6);
      if (currentRef.current || modeRef.current !== "code") openSession(null, { surface: "code" });
      if (typeof setActiveCloudSessionId === "function") setActiveCloudSessionId(cloudId);
      noteSessionSwitch(history[at]);
      return;
    }
    if (typeof setActiveCloudSessionId === "function") setActiveCloudSessionId(null);
    // A Home entry reopens that Home on its own surface (and project), not on whichever surface is current.
    if (history[at]?.page === "home") { openSession(null, { surface: history[at].surface, projectId: history[at].projectId }); noteSessionSwitch(null); return; }
    openSession(history[at]);
    // Td/xd follow the pathname, so Back/Forward between two sessions counts toward the split tip too.
    noteSessionSwitch(history[at]);
  }
  // ⌘[ / ⌘] and Go > Back/Forward share the ⌘B guard: inert under Settings,
  // action dialogs, inline rename and What's New. The buttons call travel().
  travelShortcutRef.current = (delta) => {
    if (settings || actionDialog || rename || whatsNew) return;
    travel(delta);
  };
  // index.chunk-D6ATlqeD.js Syr: the Go menu's go-back/go-forward items are
  // enabled from canGoBack/canGoForward on every navigation.
  const navigation = navAvailability(historyAt, history.length);
  // shared-1 jm / shared-20 dv, fv (titlebar-host.jsx): the window's BrowserNavigation store is the primary side's history.
  useHostNavigation(historyAt, history.length, travel, side === 0);
  useEffect(() => {
    if (splitActive) call("navigation-state", navigation).catch(() => {});
  }, [navigation.canGoBack, navigation.canGoForward, splitActive]);
  // shortcuts_modal: ⌘/ and Help > Keyboard Shortcuts (kjr) open the dialog (I = v(!0): an open one
  // stays open). The single local dialog slot is not taken from another dialog, the rename form or a confirm.
  function openShortcuts() {
    if (settings || rename || confirmDelete || (actionDialog && actionDialog.kind !== "shortcuts")) return;
    setMenu(null);
    setActionDialog((dialog) => dialog?.kind === "shortcuts" ? dialog : { kind: "shortcuts" });
  }
  // ⌘K toggles the command palette (command_palette) and ⇧⌘K / Go > Search… open it in search mode (sw
  // n("search")), both through searchShortcutAction (shortcuts-dialog-model.mjs). The palette
  // (source-sidebar-palette.jsx) is a centred overlay whatever the sidebar state: showSearch holds its
  // entry mode ("default" / "search"), and the palette focuses its own field.
  function searchShortcut(toggle) {
    // B27 review: the palette lives in the sidebar, which a session or pane window does not render; ⌘K there would only
    // leave an invisible open state that blocks the window's other shortcuts.
    if (NO_SIDEBAR) return;
    const action = searchShortcutAction({ showSearch, toggle });
    if (action === "close") { setShowSearch(false); return; }
    setMenu(null);
    setShowSearch(action === "open-search" ? "search" : "default");
  }
  // ⇧⌘K and Go > Search… never toggle; inert under the same overlays as ⌘[ / ⌘].
  openSearchRef.current = () => {
    if (settings || actionDialog || rename || whatsNew) return;
    searchShortcut(false);
  };
  // Split view (source-split-view.jsx). navigateRef: the split store's way into this side's latest navigate.
  // windowKeyRef: ⌘B / ⌘K / ⇧⌘K pressed in the secondary side, handled by this (primary) side's sidebar.
  navigateRef.current = navigate;
  openSessionRef.current = openSession;
  windowKeyRef.current = (command) => {
    if (command === "toggle-sidebar") toggleSidebarRef.current?.();
    else if (command === "search-palette") openSearchRef.current?.();
    else if (command === "search" && (showSearch || !(actionDialog || rename || whatsNew || document.getElementById("root")?.inert === true))) searchShortcut(true);
  };
  // The sidebar, a notification or a deep link opens a session in the window's focused split side, or focuses the
  // side that already shows it; without a split it is navigate().
  function openInFocusedSide(id, { focusComposerEnd = false } = {}) {
    const split = splitStore.getState();
    closePeek();
    const shownCloudId = cloudViewActive ? `cloud:${activeCloudSession.id}` : null;
    if (focusComposerEnd && id && (id === currentRef.current || (shownCloudId && id === shownCloudId)) && section === "new" && (!split.open || split.active === 0)) {
      const input = shownCloudId && id === shownCloudId ? cloudTextarea.current : textarea.current;
      input?.focus();
      const end = input?.value?.length ?? 0;
      input?.setSelectionRange?.(end, end);
      return;
    }
    if (side === 0 && !splitStore.getState().open) { (navigateRef.current ?? navigate)(id); return; }
    splitStore.openInFocusedSide(id);
  }
  // A relaunch, or a window opened for a session (main.cjs init windowLayout): its primary session and its split.
  function restoreWindowLayout(layout) {
    // Another core's row is not reopened by itself: only a click switches cores (openForeignSession).
    const known = (id) => typeof id === "string" && sessionsRef.current.some((thread) => thread.id === id && !foreignCoreOf(thread, sessionsCoreRef.current));
    if (known(layout?.current)) (navigateRef.current ?? navigate)(layout.current);
    const split = layout?.split;
    // Every saved pane whose session still exists comes back (split-view-model.mjs savedSplit; the earlier two-sided shape too).
    if (split) splitStore.restore(split, { known });
  }
  // Another window (or the other split side) added, renamed, archived or deleted a session (main.cjs emitSessionList).
  function applySessionList(event) {
    const id = typeof event.threadId === "string" ? event.threadId : null;
    if (event.op === "added" && typeof event.thread?.id === "string")
      setSessions((rows) => rows.some((row) => row.id === event.thread.id) ? rows : [event.thread, ...rows]);
    else if (event.op === "renamed" && id && typeof event.name === "string")
      setSessions((rows) => rows.some((row) => row.id === id && row.name !== event.name) ? rows.map((row) => row.id === id ? { ...row, name: event.name } : row) : rows);
    else if ((event.op === "archived" || event.op === "unarchived") && id) {
      const archived = event.op === "archived";
      setSessions((rows) => rows.some((row) => row.id === id && !!row.archived !== archived) ? rows.map((row) => row.id === id ? { ...row, archived } : row) : rows);
    } else if (event.op === "deleted" && id) {
      setSessions((rows) => rows.some((row) => row.id === id) ? rows.filter((row) => row.id !== id) : rows);
      dispatch({ type: "forget-thread", id });
      setWorkflowRuns((rows) => rows.some((run) => run.threadId === id) ? rows.filter((run) => run.threadId !== id) : rows);
      taskRowsStore.forget(id);
      dismissedTasksStore.forget(id);
      backgroundTerminalsSync.forget(id);
      agentOpeners.current.delete(id);
      // bugcheck-1206 #24: main sends this to the deleting window too, before thread/delete answers.
      if (currentRef.current === id) leaveRemovedSession();
    }
  }
  // Settings saved in another window or the other split side (main.cjs emitConfig): appearance, language, names.
  function applySharedConfig(shared) {
    // bugcheck-1206 #7: the broadcast localProjects include archived ones, which no picker lists.
    setBoot((value) => value?.config ? withoutArchivedProjects({ ...value, config: { ...value.config, ...shared } }) : value);
    setLocalPreferences(appearancePreferences(shared));
    if (typeof shared.theme === "string") setTheme(shared.theme);
    if (typeof shared.displayName === "string") setDisplayName(shared.displayName);
  }
  // A modal layer the local overlay state does not track: a sidebar dialog or menu (#root inert / role=menu).
  function layerOpen() {
    return document.getElementById("root")?.inert === true || !!document.querySelector('[role="menu"]');
  }
  // closed-session-model.mjs over the loaded session list (shared-19 Gh: a deleted session is skipped).
  function sessionExists(id) {
    return sessions.some((entry) => entry.id === id);
  }
  // ⌘W / File > Close Session (iwr/owr, shared-19 $h): the focused or first open pane, else the session
  // view itself, recorded for Reopen Closed Session (Kh) before the view goes Home.
  function closeSessionView() {
    const kind = focusedPaneKind() ?? PANE_KINDS.find((candidate) => openPanes.has(candidate));
    if (kind) { closePaneTile(kind); return; }
    // Split view: ⌘W closes the focused side before it closes a session view (W14-code r2 fr2-02: asking about its draft).
    if (splitView.open) { void closeSplitSide(side, splitStore.close); return; }
    // B27: a session popout's ⌘W closes the window once no pane is left (c5638815a Ze closePane, then the window).
    if (SESSION_POPOUT) { window.close(); return; }
    if (!current && cloudViewActive) { navigate(null); return; }
    if (!current) return;
    setClosedSessions((stack) => pushClosedSession(stack, current));
    navigate(null);
  }
  // ⇧⌘T / File > Reopen Closed Session (cb24e6301 h): pop the newest existing entry (qh), then planReopen
  // focuses a session already shown or navigates to it.
  function reopenClosedSession() {
    // Current shared-16 preview reopen handlers take precedence while Preview is
    // mounted, and after its last user-closed tab, before the session history.
    if (previewOwner && previewAvailable && (openPanes.has('preview') || canReopenPreview)) {
      if (previewReopening.current) return;
      const id = previewOwner, tile = current ?? HOME_TILE_KEY;previewReopening.current = true;
      call('preview-tab-reopen', { sessionId: id }).then(next => {
        if (next?.reopened && (currentRef.current ?? HOME_TILE_KEY) === tile) openPaneTile('preview', tile);
      }, error => setError(error.message)).finally(() => { previewReopening.current = false; });
      return;
    }
    const { id, stack } = popClosedSession(closedSessions, sessionExists);
    setClosedSessions(stack);
    if (id && planReopen(id, { currentId: current }) === "navigate") navigate(id);
  }
  // Menu bar commands (app-menu.cjs), each behind the guard of its keyboard twin: New Session (⌘N),
  // Open Folder… (the composer's folder()), View Show/Hide Changes and Files (⌘⇧D / ⌘⇧F), Close
  // Pane (⌘\ on the focused or first open pane), Close Session (⌘W) and Reopen Closed Session (⇧⌘T),
  // Keyboard Shortcuts (⌘/), Previous/Next Session (onCycleSession: one fresh Km step) and Search… (⇧⌘K).
  // ⇧⌘N / File › New Session with Current Settings (2.2553.1 palette new_code_session_from_current): the New session
  // page in the open session's folder, with its model, effort and Mode (applySessionModel would put the saved ones back).
  function newSessionFromCurrent() {
    if (settings) return;
    const id = currentRef.current;
    const keep = id ? { model, effort, cwd: knownThread(id)?.cwd || workdir || cwd } : null;
    navigate(null);
    if (!keep) return;
    if (keep.model) setModel(keep.model);
    if (keep.effort) setEffort(keep.effort);
    if (keep.cwd) setCwd(keep.cwd);
  }
  menuCommandRef.current = (e) => {
    if (e.kind === "new-session") { if (!settings) navigate(null); }
    else if (e.kind === "new-session-current") newSessionFromCurrent();
    else if (e.kind === "open-folder") { if (!settings) folder(); }
    else if (e.kind === "open-file") { if (!settings) void openFileFromMenu(); }
    else if (e.kind === "find-in-files") requestFileSearch("content");
    else if (e.kind === "toggle-pane") {
      if (e.pane === "changes" || e.pane === "files") paneShortcutRef.current?.(e.pane);
      else if (e.pane === "terminal" && !(settings || actionDialog || rename || whatsNew)) toggleTerminalPane();
      else if (e.pane === "preview") paneShortcutRef.current?.("preview");
      // View › Show/Hide Side Chat: what ⌘; does (the /btw card), where the core serves side questions.
      // G9: in Chat, Chat's side chat (ca2ef848d T1) instead of the Code card.
      else if (e.pane === "sideChat" && modeRef.current === "chat") { if (current && !settings && commandContext.sideQuestions) chatSideChatStore.getState().toggle(current); }
      else if (e.pane === "sideChat" && current && !settings && commandContext.sideQuestions) setSideChat((value) => ({ open: !value.open, pending: null }));
      // W14-code fr2-20: c11959232 `case _e.PageItem: p?.getState().sessionRailMenu?.toggle()` — cc43287c9 yV's toggle:
      // `r({ detail: 0 })` (mF(e, "view_menu"): the rail's onToggle), then the focus goes back to the rail toggle when it
      // was inside the rail (vV: `[data-epitaxy-rail-column]` or the panel id).
      else if (e.pane === "pageItem" && sessionRailToggle && !settings) {
        const active = document.activeElement;
        const inRail = !!active && (active.closest?.("[data-epitaxy-rail-column]") != null || (document.getElementById(sessionRailToggle.panelId)?.contains(active) ?? false));
        sessionRailToggle.onToggle({ detail: 0 });
        if (inRail) sessionRail.railToggleRef.current?.focus({ preventScroll: true });
      }
    }
    else if (e.kind === "close-pane") {
      if (settings || menu || actionDialog) return;
      const kind = focusedPaneKind() ?? PANE_KINDS.find((candidate) => openPanes.has(candidate));
      if (kind) closePaneTile(kind);
    }
    else if (e.kind === "close-session") { if (!(settings || menu || actionDialog || rename || whatsNew || layerOpen()) && (session || cloudViewActive || splitView.open || SESSION_POPOUT) && section === "new") closeSessionView(); }
    else if (e.kind === "reopen-closed") { if (!(settings || actionDialog || rename || whatsNew || layerOpen())) reopenClosedSession(); }
    else if (e.kind === "open-shortcuts") openShortcuts();
    else if (e.kind === "cycle-session") { if (!(settings || actionDialog || rename || whatsNew) && (e.delta === -1 || e.delta === 1)) sessionCycler.current.step(e.delta); }
    // View › Command Palette… toggles like ⌘K; Go › Search… only opens.
    else if (e.kind === "open-search") { if (e.toggle === true) { if (!(settings || actionDialog || rename || whatsNew)) searchShortcut(true); } else openSearchRef.current?.(); }
    // V3-w13-surfaces-menus: Go's area checkbox (3.6556.2 xSi dispatchSelectArea) switches to that area like its segment.
    else if (e.kind === "select-area") { if (!settings && typeof e.id === "string") void switchMode(e.id); }
  };
  // View > Show/Hide Changes and Files, Close Pane and File's ⌘W item follow the renderer's pane report
  // (index.chunk-ChZ67Jhw.js cSr sessionPanes / bNr): a pane is available where its ⌘⇧D / ⌘⇧F key works
  // (paneShortcutRef) and Close Pane wherever ⌘\ has a pane to close. session.open is iwr's lSr (the
  // session view shows: ⌘W reads Close Session) and reopenClosed is cb24e6301's report ({available: true,
  // enabled: Jh}). Main rebuilds only on a change.
  const paneMenuAvailable = !!session && section === "new";
  // V3-w13-surfaces-menus: shared-22 $P reports the mode segments (mY) as Go/File areas — {id, label, selected, items},
  // items Sessions for code, Tasks for an unmerged cowork, else Chats (the merged home's cowork is Chats) — and JP/YP the
  // ⌘W target of an open chat (Chat) or task (Task; Chat on the merged home), null without one (app-menu.cjs menuState).
  const menuSurfaces = desktopSurfaces({ coworkEnabled: boot?.coworkEnabled === true }), menuMerged = !menuSurfaces.includes('chat');
  const menuHome = homeModeFor({ coworkEnabled: boot?.coworkEnabled === true });
  const menuAreas = menuSurfaces.map(id => ({ id, label: t(id === 'code' ? 'Code' : homeNameFor(id)), selected: (mode === 'code' ? 'code' : menuHome) === id,
    items: id === 'code' ? 'sessions' : id === 'cowork' && !menuMerged ? 'tasks' : 'chats' }));
  const menuCloseTarget = paneMenuAvailable && mode !== 'code' ? (mode === 'cowork' && !menuMerged ? 'task' : 'chat') : null;
  const menuState = { findInFiles: {enabled:paneMenuAvailable && !cloudViewActive && !!workdir && !settings && !actionDialog && !rename && !whatsNew}, panes: { changes: { enabled: paneMenuAvailable && !cloudViewActive, open: openPanes.has("changes") }, files: { enabled: filesAvailable && !cloudViewActive, open: openPanes.has("files") },
    terminal: { enabled: effectiveTerminalAvailable && !settings, open: openPanes.has("terminal") },
    preview: { enabled: previewAvailable && !cloudViewActive && !settings, open: openPanes.has("preview") },
    ...(commandContext.sideQuestions !== false ? { sideChat: { enabled: !!current && !settings && commandContext.sideQuestions === true, open: mode === "chat" ? chatSideChatOpen : sideChat.open || (btwEligible && openPanes.has('session')) } } : {}),
    // W14-code fr2-20: 3.6556.2 c11959232 am `...(D && { pageItem: { enabled: O, open: k, ...D } })` — D = cc43287c9 _V
    // (presets on, D10: Show/Hide Session Rail, Session Rail), O = fm (a rail registered its sessionRailMenu: yV, while
    // jre's railToggle exists), k = dm (that rail onScreen).
    pageItem: { enabled: !!sessionRailToggle && !settings, open: !!sessionRailToggle?.onScreen, showLabel: t("Show Session Rail"), hideLabel: t("Hide Session Rail"), name: t("Session Rail") } },
    closePane: { enabled: PANE_KINDS.some((kind) => openPanes.has(kind)) },
    session: { open: paneMenuAvailable || cloudViewActive || splitView.open }, reopenClosed: { available: true, enabled: !!canReopenPreview || hasClosedSession(closedSessions, sessionExists) },
    goMenuAreas: menuAreas, closeMenuTarget: menuCloseTarget };
  const menuStateKey = JSON.stringify(menuState);
  useEffect(() => { if (splitActive) call("menu-state", menuState).catch(() => {}); }, [menuStateKey, splitActive]);
  async function folder() {
    try {
      const surface = modeRef.current;
      const dir = await call("folder", { surface });
      if (dir && surface === modeRef.current) {
        if (surface === 'code') await savedEnvironments.run({ op: 'select', id: null });
        surfaceFolders.current[surface] = dir;
        if (surface !== "code") setBoot(previous => ({ ...previous, config: { ...previous.config, surfaceFolders: { ...previous.config.surfaceFolders, [surface]: dir } } }));
        setCwd(dir);
        navigate(null);
      }
    } catch (e) {
      setError(e.message);
    }
  }
  // `permission`: a turn sent right after a mode change in the same handler (the plan handoff), before the
  // re-render that makes it the effective permission.
  function turnOptions(turnCwd, permission = effectivePermission, { keyword = false } = {}) {
    // A listed model with no effort levels (a relay or custom-provider model) runs at its own default, as the composer's
    // 'Model default' chip says: no saved effort goes with it.
    const listed = models.find((entry) => entry.model === model || entry.id === model);
    const effortless = !!listed && !(Array.isArray(listed.supportedReasoningEfforts) && listed.supportedReasoningEfforts.length);
    const options = {
      model: model || null,
      serviceTier,
      // Ultracode runs at xhigh (model-menu-model.mjs coreEffort).
      effort: effortless ? null : coreEffort(effort) || null,
      cwd: turnCwd,
      ...turnPermissionParams({permission, mode, cwd: turnCwd, additionalFolders, ...permissionHints()}),
    };
    // The turn's workflow facts for main (workflow-tool-service.cjs): the Mode workflow agents inherit, the "ultracode"
    // keyword and ultracode mode. Main takes them out before the request reaches the core.
    options.codeDesktop = { ...(options.codeDesktop ?? {}), workflowTurn: { permission, mode, ultracode: ultracodeOn, ...(keyword ? { keyword: true } : {}) } };
    return withAgentChoice(options);
  }
  // Import history (import-history-display.mjs): an inject/handoff import shows the conversation it came from before
  // its own turns, from the copy main keeps (chat-import `prefix`). Only a session whose metadata records such an
  // import asks (every other session, native and fork imports included, skips the call). One answer per session and window.
  async function withImportPrefix(id, thread) {
    // The ref: a fork of an imported session opens (navigate) in the same handler that recorded its metadata.
    const metadata = sessionMetadataRef.current[id]?.importedFrom ? sessionMetadataRef.current[id] : importedRecords.current.get(id);
    if (!id || !mayHaveImportedPrefix(metadata)) return thread;
    let prefix = importPrefixes.current.get(id);
    if (prefix === undefined) {
      prefix = await call("chat-import", { op: "prefix", threadId: id }).catch(() => null);
      importPrefixes.current.set(id, prefix);
    }
    return prefix?.turns?.length ? withImportedPrefix(thread, prefix) : thread;
  }
  async function ensureResumed(id) {
    if (resumed.current.has(id)) return;
    const baselineState = latestState.current;
    const baselineItems = baselineState.items[id], baselineActive = baselineState.active[id], baselineActiveVersion = baselineState.activeVersions?.[id];
    const known = knownThread(id);
    const route = historyRoute(known);
    const targetSurface = sessionSurface(id, sessionMetadataRef.current);
    const restored = await rpc("thread/resume", historyResumeParams({
      threadId: id,
      ...threadPermissionParams({permission: bypassMode.forSession(id, known?.cwd || cwd, targetSurface), mode: targetSurface, ...permissionHints()}),
    }, known));
    resumed.current.add(id);
    const history = await loadThreadHistory(rpc, { threadId: id, thread: restored.thread, route, initialPage: restored.initialTurnsPage ?? null });
    dispatch({ type: "hydrate", id, thread: await withImportPrefix(id, { ...restored.thread, turns: history.turns }), baselineItems, baselineActive, baselineActiveVersion });
  }
  // Band/rail Commit action (git-status-card.js:4955-4990): a real turn with the
  // official text, under the session's current permission mode and approvals.
  // The button itself is disabled while responding (cc), so this only guards
  // the same preconditions as send(). F12 (git-status-card.js:4962-4977): every
  // failure, the offline and archived preconditions included, is the xr danger
  // toast "Message couldn’t be sent. Try again." and nothing else.
  function sendCommitTurn() { return sendFixedTurn(COMMIT_TURN_TEXT); }
  // A fixed turn the app sends for the user (Commit, Create PR, a core's own /workflow), under the session's options.
  // R4h-findings: queueWhileRunning queues on thread/queue/add (sendWhileRunning's "later" lane) while a turn runs.
  function sendFixedTurn(text, extraInput = [], options) {
    return FindingsCardHost.sendTurn(text, extraInput, {
      ...options, id: current, loading, sending, running, actionPending, commitLock,
      connected: !!boot?.connected, archived: !!session?.archived, ensureResumed,
      isActive: (threadId) => !!latestState.current.active?.[threadId], rpc, loadQueue, setTurnRequested,
      turnOptions: () => turnOptions(workdir || cwd),
      onFailed: () => toasts?.add(COMMIT_SEND_FAILED, { variant: "danger" }), onWarn: (e) => console.warn(e),
    });
  }
  // Card "Try again": retryFailedTurn below (R4f-error E36, the original's nudge rather than the failed input again).
  // Safety buffering's 'Retry with {model}': stop the held turn, then send its own message again with the faster model.
  async function retryWithModel(nextModel) {
    const id = current, turnId = state.active[id], input = turnId ? retryInput(items, turnId) : null;
    if (!id || !turnId || !input || !nextModel) return;
    await stop();
    for (let waited = 0; waited < 10000 && stopLive.current.active?.[id]; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
    if (stopLive.current.active?.[id]) return;
    try {
      setTurnRequested(id);
      await rpc("turn/start", { threadId: id, input, ...turnOptions(workdir || cwd), model: nextModel });
    } catch (e) {
      setTurnRequested((value) => value === id ? null : value);
      setError(e.message);
    }
  }
  // 'Auto-continue when limits reset' (turn error card): at the reset time, once, resume the session. Any other
  // send, a session switch, a running turn or a reconnect drops it.
  // R4f-error E36 (WI-7): what fires is cc43287c9 N_ (retry-failed-turn-model.mjs runAutoResumeAfterLimit): with an empty
  // composer the official afterUsageLimit message goes out as an ordinary send, announced by the sr-only status
  // 'Limits reset — resuming session' (SourceAutoResumeStatus); the failed turn's input is no longer sent again. The
  // timer calls the latest render's handler (autoResumeFire), not the closure of the render that armed it.
  const [autoResume, setAutoResume] = useState(null);
  const [resumeAnnouncement, setResumeAnnouncement] = useState(null);
  const autoResumeFire = useRef(null);
  autoResumeFire.current = (pending) => runAutoResumeAfterLimit({ pending, readCurrent: () => currentRef.current, readState: () => latestState.current,
    readComposer: () => liveComposer.current, bashMode: (composer) => shellModeActive(composer?.text, boot?.core, shellOptions),
    clearError: (id) => { setError(""); dispatch({ type: "clear-error", id }); },
    announce: (text) => setResumeAnnouncement((value) => nextResumeAnnouncement(value, text, pending.threadId)),
    sendPrompt: (text) => sendMessage(text, [], []), focusComposer: () => scheduleComposerFocus(textarea.current),
    activeIsBody: () => { const doc = textarea.current?.ownerDocument ?? document; return !doc.activeElement || doc.activeElement === doc.body; } });
  useEffect(() => { setAutoResume((value) => value && value.threadId !== current ? null : value); }, [current]);
  useEffect(() => { if (running || !boot?.connected) setAutoResume(null); }, [running, boot?.connected]);
  useEffect(() => {
    if (!autoResume?.at) return undefined;
    const timer = setTimeout(() => { const pending = autoResume; setAutoResume(null); if (currentRef.current === pending.threadId) autoResumeFire.current?.(pending); }, Math.max(0, autoResume.at - Date.now()) + 5000);
    return () => clearTimeout(timer);
  }, [autoResume]);
  // /recap: Codex's catch-up prompt (tui app/recap.rs RECAP_PROMPT_PREFIX) asked as a side question, so the answer
  // never joins the session; shown as Claude's dismissible 'Recap' card at the transcript tail, whose answer is c96d752d0
  // OLe's plain text (shared-11 qE: one line, at most 500 characters) and which appears once the answer is there.
  const [recaps, setRecaps] = useState({});
  async function runRecap(threadId) {
    if (!threadId) return;
    setRecaps((all) => ({ ...all, [threadId]: { status: "loading", text: "" } }));
    const question = "Write a brief catch-up for a user returning to this task. In at most 40 words and one or two plain-text sentences, explain the objective, what was completed or learned, and the next step or blocker. Mention changed files, tests, approvals, or requested decisions only when relevant. Never claim changes were made or tests passed unless the conversation confirms it. If the task is complete, say so instead of inventing more work. Use the user's language; omit greetings, markdown, lists, and tool chatter.";
    try {
      const result = await rpc("codeDesktop/sideQuestion", { threadId, question, history: [], requestId: globalThis.crypto?.randomUUID?.() ?? `recap-${Date.now()}` });
      const text = typeof result?.text === "string" ? result.text.trim().slice(0, 4000) : "";
      if (!text) throw new Error(t("Could not generate a recap. Please try again."));
      setRecaps((all) => ({ ...all, [threadId]: { status: "done", text, at: Date.now() } }));
    } catch (e) {
      setRecaps((all) => { const next = { ...all }; delete next[threadId]; return next; });
      // The official /recap has no front-end failure copy (the CLI handles it): the host's one fixed line, reason only logged.
      console.warn("recap failed", e);
      const message = t("Could not generate a recap. Please try again.");
      if (toasts) toasts.add(message, { variant: "warning" }); else setError(message);
    }
  }
  const recap = current ? recaps[current] : null;
  // Claude's 'awayRecap' transcript tail row (source-recap-card.jsx rR), not a notice above the composer.
  const dismissRecap = () => setRecaps((all) => { const next = { ...all }; delete next[current]; return next; });
  // The edits card's Undo (Gpe): Fpe's request as an ordinary next turn.
  async function sendUndoTurn(files) {
    const id = current, text = undoTurnText(files);
    if (!id || !files?.length || loading || sending || running || actionPending || !boot?.connected || session?.archived) return;
    setError("");
    try {
      await ensureResumed(id);
      setTurnRequested(id);
      await rpc("turn/start", { threadId: id, input: [{ type: "text", text, text_elements: [] }], ...turnOptions(workdir || cwd) });
    } catch (e) {
      setTurnRequested((value) => value === id ? null : value);
      setError(e.message);
    }
  }
  // Codex's 'Acknowledge findings and continue' after a misalignment pause: its own steer message is the next turn.
  async function continueMisalignment(message) {
    const id = current;
    if (!id || typeof message !== "string" || !message || loading || sending || running || actionPending || !boot?.connected || session?.archived) return;
    setError("");
    try {
      await ensureResumed(id);
      setTurnRequested(id);
      await rpc("turn/start", { threadId: id, input: [{ type: "text", text: message, text_elements: [] }], ...turnOptions(workdir || cwd) });
    } catch (e) {
      setTurnRequested((value) => value === id ? null : value);
      setError(e.message);
    }
  }
  // Codex's /auto-review: approve one retry of an action its reviewer denied in 'Approve for me'
  // (thread/approveGuardianDeniedAction with the rebuilt GuardianAssessmentEvent, auto-review-model.mjs). Only where the
  // core has auto-review, for a live session.
  const approveDeniedOnce = current && boot?.connected && !session?.archived && coreSupports(boot?.core, "autoReview")
    ? async (review) => {
      const event = guardianDenialEvent(review);
      if (!event) throw new Error(t("This denial can’t be approved from here."));
      await ensureResumed(current);
      await rpc("thread/approveGuardianDeniedAction", { threadId: current, event });
    } : null;
  // R4f-error E36 (transcript-09): the error card's Try again is cc43287c9 b_ over lz (retry-failed-turn-model.mjs
  // retryFailedTurnFlow): a turn that failed midway gets the localized "Try again" nudge as its own turn (beside a draft,
  // which keeps the focus), never the failed input again; a card without a killed turn only focuses the composer. A core
  // that resumes a failed or stopped turn itself (capabilities.continueTurn: Qwen's session continue) is asked first, and
  // nothing is sent when it accepts. thread: the thread-wide card (state.errors), else the turn card of turnId. b_'s
  // clearError (state.js "clear-error") takes the thread-wide card away at once, whatever lz picks.
  function retryFailedTurn(turnId, { thread = false } = {}) {
    return retryFailedTurnFlow({ threadId: current, turnId, thread,
      blocked: loading || sending || running || actionPending || !boot?.connected || !!session?.archived,
      ensureResumed, continueTurn: boot?.core?.capabilities?.continueTurn === true, rpc, turnOptions: () => turnOptions(workdir || cwd),
      readState: () => latestState.current, readComposer: () => liveComposer.current, setError,
      clearThreadError: (id) => dispatch({ type: "clear-error", id }), setTurnRequested,
      focusComposer: () => scheduleComposerFocus(textarea.current), submitComposer: () => send(),
      sendPrompt: (text) => sendMessage(text, [], []), refillComposer: (text) => setDraft(text) });
  }
  // Composer input for the current draft: text with mention byte ranges,
  // the additional-folder note, then real attachment parts. A leading skill
  // chip (or its '/name' text) becomes the {type:"skill"} item after them —
  // where the Add › Skills pill used to put it — and leaves the text.
  function composerInput(text, turnCwd, { issueContext = "" } = {}) {
    const parsed = parseSessionCommand(text, commandContext);
    const chip = parsed?.skill ? skillChipInput(text, parsed.skill) : null;
    if (chip && coreForEngine(boot?.core?.engine).id === "opencode") chip.item.commandArgumentsSeparated = true;
    // A session mention reads as ZCode's '[#title](#id)'; a literal @ target ('@mcp:github') stays text (agentMentionText).
    // Context snippets (Quote pills) lead the message as Markdown quotes (snippetText; Claude's be).
    // W14-code composer-15: a Saved draft (held text pill) goes before the composer text, a blank line apart (c4d199b75 xe).
    const selectedParts = selectedElementInputs(attachments, { fileMentions: coreTakesFileMentions(boot?.core) });
    const selectedText = part => part.type === 'text' && part.text.startsWith('<launch-selected-element>');
    const body = withIssueContext(selectedParts.filter(selectedText).map(part => part.text).join('') + snippetText(attachments, { attachMarkers: mode === "code" /* W14-code r2 R2T-TA5; r4 R4T-08f: c4d199b75 be writes them in every Code send */ }) + withHeldText(attachments, agentMentionText(chip ? chip.text : parsed?.custom ? expandCommand(parsed.custom.body, parsed.args) : text, mentions)), issueContext);
    const root = (turnCwd || "").replace(/\/$/, "");
    const fileMentions = mentions.filter((entry) => !entry.literal && !entry.session);
    // A reference mention ('@docs') resolves to its own folder; a file mention is relative to the turn's folder.
    const mentioned = mentionInputs(body, fileMentions, { resolvePath: (relative) => fileMentions.find((entry) => entry.path === relative && entry.target)?.target ?? (root ? `${root}/${relative}` : relative) });
    // '@[title]' session mentions: the desktop host's <session-mentions> reminder (sessionMentionsBlock), a hidden part
    // the transcript leaves out (composer-attachments-model shownUserItem).
    const sessionBlock = sessionMentionsBlock(body, mentions.filter((entry) => entry.session && entry.session.native !== true).map((entry) => ({ sessionId: entry.session.id, title: entry.session.title })),
      { current, isLive: (id) => sessions.some((entry) => entry.id === id && !sessionArchived(entry)) });
    return [
      ...(chip && !body.trim() ? [] : [{ type: "text", text: body, text_elements: mentioned.text_elements }]),
      ...(sessionBlock ? [{ type: "text", text: sessionBlock, text_elements: [] }] : []),
      ...selectedParts.filter(part => !selectedText(part)),
      ...(additionalFolders.length ? [{ type: "text", text: FOLDER_NOTE_PREFIX + additionalFolders.join("\n"), text_elements: [] }] : []),
      ...mentioned.items,
      ...attachmentInputs(attachments, { fileMentions: coreTakesFileMentions(boot?.core) }),
      ...(chip ? [chip.item] : []),
    ];
  }
  // `started`: the thread a first message from Home created. Once thread/start made it current, leaving it
  // stashed the still-live draft under that id rather than under Home's key.
  // '!command' on a core without its own shell mode: a terminal tab runs it in the session folder (shown in the pane),
  // and when it ends its output goes to the model as the user's message (queued if a turn runs by then).
  async function runTerminalShell(command) {
    const id = current, text = draft, sequence = loadSeq.current;
    // r4-composer-07: cc43287c9 bash mode before a session `R(… "Start a local session first to run shell commands."
    // (AYbIPZOXfd), {messageForLogging: "epitaxy: bash mode before session"})`, R = addError.
    if (!id) { codeDanger(t("Start a local session first to run shell commands.")); return; }
    if (sending || !boot?.connected || session?.archived) return;
    setError("");
    let info;
    try { info = await terminalStore().run(id, command); }
    catch (e) { setError(terminalError(e, t("Failed to start command in terminal"))); return; }
    openPaneTile("terminal", id);
    clearComposerDraft(sequence, text, [], id);
    try {
      const result = await terminalStore().wait(id, info.id, 30 * 60 * 1000);
      if (result?.closed) return;
      if (result?.running) { codeWarning(t("The command is still running in the terminal, so its output wasn’t sent.")); return; }
      await sendShellOutput(id, command, result);
    } catch (e) {
      // r4-composer-07: cc43287c9 `R(I.formatMessage(DF.outputNotSent), {messageForLogging: …})` (cdc530824 d5fsfXQAW1):
      // in Code the official copy as a danger toast, the reason only logged; elsewhere the card keeps the reason.
      if (mode === "code" && toasts) { console.warn("epitaxy: bash turn output not sent", e); codeDanger(t("Couldn’t send the command’s output to {core}. Check the terminal tab.", { core: coreName(boot?.core) })); }
      else setError(e?.message ? cleanErrorReason(e.message) : t("Couldn’t send the command’s output to {core}. Check the terminal tab.", { core: coreName(boot?.core) }));
    }
  }
  // A terminal run's output goes to the model as the user's message (queued while a turn runs). It is a message of its
  // own: the composer's unsent snippets, attachments, mentions and Saved draft stay in the composer, not in it; only the
  // session's additional-folder note goes along, as with every message.
  function shellOutputInput(text) {
    return [{ type: "text", text, text_elements: [] }, ...(additionalFolders.length ? [{ type: "text", text: FOLDER_NOTE_PREFIX + additionalFolders.join("\n"), text_elements: [] }] : [])];
  }
  async function sendShellOutput(id, command, result) {
    const turnCwd = workdir || cwd, input = shellOutputInput(withInterruptedPreviousNote(shellOutputMessage(command, result), result));
    await ensureResumed(id);
    if (latestState.current.active?.[id]) { await rpc("thread/queue/add", { threadId: id, input, clientUserMessageId: crypto.randomUUID() }); loadQueue(id); return; }
    setTurnRequested(id);
    try { await rpc("turn/start", { threadId: id, input, ...turnOptions(turnCwd, effectivePermission) }); }
    catch (e) { setTurnRequested((value) => value === id ? null : value); throw e; }
  }
  // B20: a code block's Run as a bash turn (cc43287c9 sb → oh, source "code_block"): a tab of its own runs the command
  // (its output streams into the block; c03935b01 Vt: no pane opens for a captured run), and when it ends the output
  // goes to the model. A cancelled run sends nothing; one already going refuses (alreadyRunning).
  async function runCodeBlockTurn(runId, command) {
    const id = currentRef.current, store = terminalStore();
    if (!id) return;
    const going = store.inlineRun();
    if (bashTurnRunGoing(going, store.runRecord)) { toasts?.add(t("A shell command is already running"), { variant: "danger" }); return; }
    let info;
    try { info = await store.runDedicated({ id: runId, sessionId: id, command }); }
    catch (e) { toasts?.add(terminalError(e, t("Failed to start command in terminal")), { variant: "danger" }); return; }
    try {
      const result = await store.wait(id, info.id, 30 * 60 * 1000);
      const run = store.inlineRun();
      if (run?.id === runId) store.recordRun(runId);
      if (result?.closed || (run?.id === runId && run.endedBy === "cancel")) return;
      if (result?.running) { toasts?.add(t("The command is still running in the terminal, so its output wasn’t sent."), { variant: "warning" }); return; }
      await sendShellOutput(id, command, result);
    } catch { toasts?.add(t("Couldn’t send the command’s output to {core}. Check the terminal tab.", { core: coreName(boot?.core) }), { variant: "danger" }); }
  }
  codeBlockTurn.current = runCodeBlockTurn;
  function clearComposerDraft(sequence, text, entries, sessionId, started = sessionId) {
    if (sequence !== loadSeq.current) {
      clearStashedDraft(sessionId, text);
      if (started !== sessionId) clearStashedDraft(started, text);
      return;
    }
    setDraft((value) => (value === text ? "" : value));
    setAttachments((value) => { value.filter((entry) => entries.includes(entry)).forEach(revokePreview); return value.filter((entry) => !entries.includes(entry)); });
    setMentions([]);
    // The live key is rewritten by the persist effect; a Home send dropped its stored Home copy when thread/start made
    // the new session current (send()), so only the stashed (navigated-away) case above needs the text-guarded forget.
  }
  // Steer or queue while a turn runs (official lanes: Enter = "next" →
  // turn/steer with the active turn id, Cmd+Enter = "later" → thread/queue/add;
  // a non-steerable review/compact turn falls back to the queue).
  // Interrupted steers go back to the composer of their session (appended to whatever is typed there).
  function restoreSteers(threadId, entries) {
    const text = entries.map((entry) => entry.text).filter((value) => typeof value === "string" && value.trim()).join("\n\n");
    const files = entries.flatMap((entry) => attachmentsFromInput(entry.input, `steer:${entry.id}`))
      .map((entry) => entry.kind === "image" ? { ...entry, previewUrl: /^data:image\//i.test(entry.path) ? entry.path : filePreviewUrl(entry.path) } : entry);
    if (!text && !files.length) return;
    if (threadId === currentRef.current) {
      if (text) setDraft((value) => value.trim() ? `${value}\n\n${text}` : text);
      if (files.length) setAttachments((value) => [...value, ...files]);
    }
    else {
      // Another session's stashed draft (composerDrafts, keyed like the live switch) takes the text.
      const key = draftKey(threadId), stashed = composerDrafts.current.get(key);
      const value = { text: [stashed?.text, text].filter((value) => value?.trim()).join("\n\n"), attachments: [...(stashed?.attachments ?? []), ...files], mentions: stashed?.mentions ?? [] };
      composerDrafts.current = saveDraft(composerDrafts.current, key, value);
      persistComposer(key, value);
    }
    // shared-28 3EvyIFNwvC (the queued messages put back in the message box when they could not go out).
    if (toasts) toasts.add(tn(entries.length, "Your queued message wasn’t sent. It’s back in the message box for you to send.", "Your {count} queued messages weren’t sent. They’re back in the message box for you to send.", { count: entries.length }), { variant: "warning" });
  }
  async function sendWhileRunning(priority) {
    const id = current, turnId = state.active[id];
    if (!id || !turnId || sending || !boot?.connected || session?.archived) return;
    const text = draft, entries = attachments, sequence = loadSeq.current;
    const lane = submitLane({ running: true, priority });
    // The "ultracode" keyword (not ignored with ⌥W) goes with a steered or queued message too: main adds its reminder.
    const keyword = keywordMatches.length > 0 && !keywordIgnored;
    if (keyword) setKeywordIgnored(false);
    const queueHint = keyword ? { codeDesktop: { workflowTurn: { keyword: true } } } : {};
    setSending(true);
    setError("");
    try {
      await dismissPendingQuestions(id); // R07 Dd: answer a waiting question first, then steer or queue.
      const input = composerInput(text, workdir || cwd);
      const clientUserMessageId = crypto.randomUUID();
      if (lane === "next" && steerSupported) {
        const outcome = await call("steer", { threadId: id, expectedTurnId: turnId, input, clientUserMessageId, ...(keyword ? { keyword: true } : {}) });
        if (!outcome.ok) {
          if (!isNotSteerable(outcome)) throw new Error(outcome.message || t("The message could not be sent to the running turn."));
          await rpc("thread/queue/add", { threadId: id, input, clientUserMessageId, ...queueHint });
        } else {
          const inputText = steerInputText(input);
          setPendingSteers((all) => ({ ...all, [id]: [...(all[id] ?? []), { id: clientUserMessageId, input, text, turnId, preview: previewText(input), inputText, baseline: steerTextCount(latestState.current.items?.[id], inputText) }] }));
        }
        triggerAside({ threadId: id, messageUuid: clientUserMessageId, text, input, lane });
      } else {
        await rpc("thread/queue/add", { threadId: id, input, clientUserMessageId, ...queueHint });
        if (lane === "next") triggerAside({ threadId: id, messageUuid: clientUserMessageId, text, input, lane });
      }
      clearComposerDraft(sequence, text, entries, id);
      loadQueue(id);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }
  // Codex's asynchronous questions (request_user_input_async): an answer goes out as an ordinary message, steered into
  // the running turn (queued when it can't be steered) or as the next turn, as the Codex TUI sends it; answered and
  // skipped ones stay closed for this run of the app, and a later user message settles them in the transcript itself.
  const [asyncQuestionsDone, setAsyncQuestionsDone] = useState(() => new Set());
  const asyncQuestionsSettled = useMemo(() => {
    const settled = settledQuestionIds(items);
    for (const key of asyncQuestionsDone) if (key.startsWith(`${current}:`)) settled.add(key.slice(String(current).length + 1));
    return settled;
  }, [items, asyncQuestionsDone, current]);
  async function answerAsyncQuestion(itemId, text) {
    const id = current, turnId = state.active[id];
    if (!id || !boot?.connected || session?.archived) throw new Error(t("Your answer couldn’t be sent. Try again."));
    await ensureResumed(id);
    const input = [{ type: "text", text, text_elements: [] }];
    const clientUserMessageId = crypto.randomUUID();
    if (turnId && steerSupported) {
      const outcome = await call("steer", { threadId: id, expectedTurnId: turnId, input, clientUserMessageId });
      if (!outcome.ok) {
        if (!isNotSteerable(outcome)) throw new Error(outcome.message || t("The message could not be sent to the running turn."));
        await rpc("thread/queue/add", { threadId: id, input, clientUserMessageId });
        loadQueue(id);
      } else { const inputText = steerInputText(input); setPendingSteers((all) => ({ ...all, [id]: [...(all[id] ?? []), { id: clientUserMessageId, input, text, turnId, preview: previewText(input), inputText, baseline: steerTextCount(latestState.current.items?.[id], inputText) }] })); }
    } else if (turnId) {
      await rpc("thread/queue/add", { threadId: id, input, clientUserMessageId });
      loadQueue(id);
    } else {
      setTurnRequested(id);
      try { await rpc("turn/start", { threadId: id, input, ...turnOptions(workdir || cwd) }); }
      catch (e) { setTurnRequested((value) => value === id ? null : value); throw e; }
    }
    setAsyncQuestionsDone((all) => new Set(all).add(`${id}:${itemId}`));
  }
  const asyncQuestions = useMemo(() => ({
    settled: asyncQuestionsSettled,
    canAnswer: !!boot?.connected && !session?.archived && !loading && !!current,
    answer: (itemId, text) => answerAsyncQuestionRef.current(itemId, text),
    skip: (itemId) => setAsyncQuestionsDone((all) => new Set(all).add(`${current}:${itemId}`)),
    // W14-code r3 R2T-TS6: in Code the question card is c2f6611a3 En; the async question card follows it.
    presentation: mode === "code" ? "card" : undefined,
  }), [asyncQuestionsSettled, boot?.connected, session?.archived, loading, current, mode]);
  const answerAsyncQuestionRef = useRef(answerAsyncQuestion);
  answerAsyncQuestionRef.current = answerAsyncQuestion;
  // w11-submit-queue-wiring (3.6556.2 c227f4d5e wF): `Yt` — the message send in flight ({text}, set while sendMessage
  // runs, `let C={text:Wl(xM(Z))};…(Yt.current=C)…finally(()=>{(Yt.current===C&&(Yt.current=null),…)`). A submit of
  // other text meanwhile is held (send() below) and the settle effect releases it once `sending` clears.
  const sendInFlight = useRef(null);
  // The `co` editor queue for /fork <prompt> (cc43287c9 `n={text:ce,onLost:t};Xo.current?.submit({forkAutoSend:e},n)||t()`):
  // the fork's draft is seeded with the prompt and its submit waits until that session's composer can take it (the fork
  // is the open session, loaded, no session action pending); the effect below is wF's [Z, o, hs] effect. Same key and the
  // same text: it goes out through send() like a typed message; another session opened or the draft edited first: it
  // stays unsent in the fork's draft. onLost is the c68c4283d fork prompt_outcome "not_sent" report the host does not log.
  const forkSubmitQueue = useRef(null), forkSubmitNow = useRef(null), [forkQueueRevision, bumpForkQueue] = useReducer((value) => value + 1, 0);
  if (!forkSubmitQueue.current) forkSubmitQueue.current = createEditorSubmitQueue({ submitNow: (opts) => forkSubmitNow.current?.(opts) ?? false });
  // hs refuses a disabled composer (canSubmit off, an archived session): onLost, the prompt stays in the draft.
  forkSubmitNow.current = (opts) => { if (!boot?.connected || session?.archived) return false; void send(opts); return true; };
  useEffect(() => {
    forkSubmitQueue.current.editorChanged({ editorReady: !loading && !actionPending && !!textarea.current, storeKey: current, editorText: draft });
  }, [current, draft, loading, actionPending, forkQueueRevision]); // eslint-disable-line react-hooks/exhaustive-deps
  // W14-code composer-03: She (cc43287c9 :50464) — the spawn notice belongs to its opening (Qm mountKey); a "turn" notice
  // goes once the turn is over, a "session" one once a session is open.
  useEffect(() => {
    setSpawnNotice((notice) => !notice || notice.scope !== (current ?? null) || (notice.cause === "turn" && !running) || (notice.cause === "session" && current) ? null : notice);
  }, [current, running]);
  // W14-code r2 fr2-02 (shared-16 gv): this side's unsent new-session draft for closeSplitSide — trimmed text or any
  // attachment, only on the draft page (no session yet); Start sends it here, Discard clears it. 复核修复: bv's "discard"
  // closes the pane and its nonce-keyed draft (Na, keyed by the pane's ref) goes with it, so the stored copy and the pending write go as well (the side unmounts at once and its
  // flush would otherwise write the discarded text back under this side's home key).
  const splitDraftRead = useRef(null);
  splitDraftRead.current = () => (current || (!draft.trim() && !attachments.length) ? null
    : { text: draft.trim(), start: () => void send(), discard: () => {
      pendingDraftWrite.current = null;
      forgetDraft(browserStorage(), homeDraftKey);
      setDraft(""); setAttachments([]); setMentions([]);
    } });
  useEffect(() => registerSplitDraft(side, () => splitDraftRead.current?.() ?? null), [side]);
  async function send({ priority, title } = {}) {
    if (boot?.account?.deepseek && !boot.account.account) return; // R02: no DeepSeek key → no thread/turn (composer warning); the draft stays.
    // R4e-envbranch home-15 review (cc43287c9 gh holdSubmit, c227f4d5e OP pt.current): a Home submit while the draft's
    // start-branch check runs is held; the effect after selectBranch releases or drops it.
    if (holdStartWhileBranchCheck({ current, pending: startBranchCheckPending(), priority, key: heldStartKeyNow(), heldStart, bumpHeldStart })) return;
    // w11-submit-queue-wiring (wF hs `if(Qe||Yt.current)…Xt.current={opts,text,targetKey:$e}),Qt(!0)`): while a message
    // send is in flight, other text is held behind it (busy Send) and goes out when it is over; the text in flight again,
    // or an empty composer, is refused.
    if (holdSubmitWhileInFlight({ inFlight: sendInFlight.current, priority, key: heldStartKeyNow(), text: draft, empty: !draft && !attachments.length, heldStart, bumpHeldStart }) !== "send") return;
    // Antigravity Cloud Home slash commands (/projects, /resume, /model, /effort, /permissions) bypass local unknown-command rejection.
    const isCloudHomeLaunch = !current && mode === "code" && !!selectedCloudEnvironment && antigravityCloudEnabled;
    const cloudSlashCmd = isCloudHomeLaunch && CLOUD_SLASH_COMMANDS.has(draft.trim().split(/\s+/)[0].toLowerCase());
    // A known skill ('/pdf …', a chip from '/' or Add › Skills) parses without error and goes out as a message.
    const parsed = cloudSlashCmd ? null : parseSessionCommand(draft, commandContext);
    if (parsed?.coreCommand) {
      if (parsed.error) { setError(parsed.error); return; }
      setSpawnNotice(null);
      await runCoreCommand(parsed.coreCommand, parsed.args, draft);
      return;
    }
    // The core's own /feedback (feedback/upload): Codex's category / note / logs dialog (CodexFeedbackDialog), or another
    // core's that takes it (capabilities.feedbackUpload: Kimi Code, also as /bug).
    if (parsed && !parsed.coreCommand && (parsed.requested === "feedback" || (parsed.requested === "bug" && commandContext.feedbackUpload)) && (commandContext.claudeImport || commandContext.feedbackUpload) && boot?.connected) {
      setSpawnNotice(null);
      setActionDialog({ kind: "codex-feedback", threadId: current || null, note: parsed.args || "", core: commandContext.claudeImport ? null : commandContext.coreName });
      setDraft((value) => value === draft ? "" : value);
      return;
    }
    if (parsed && !parsed.skill && !parsed.custom) {
      if (parsed.error) {
        // W14-code composer-03: an unknown command is the spawn notice (wpe Yn row + Ufe "Use /x"); a command the app
        // doesn't run is an addError toast; the single-line / argument refusals stay the composer error (cc43287c9 jd literal).
        if (parsed.errorSurface === "notice") setSpawnNotice({ text: parsed.error, action: parsed.suggestion ? { command: parsed.suggestion } : null, scope: current ?? null });
        else if (parsed.errorSurface === "toast" && toasts) toasts.add(parsed.error, { variant: "danger" });
        else setError(parsed.error);
        return;
      }
      setSpawnNotice(null);
      await executeCommand(parsed.id, parsed.args, draft);
      return;
    }
    if (actionPending) return;
    // Antigravity Cloud (`agy --remote-agent`): handle BEFORE local ACP signInRequired so a missing `agy`
    // binary surfaces a clean composer error banner (preserving draft) instead of hijacking into Settings › Account.
    if (!current && mode === "code" && selectedCloudEnvironment && antigravityCloudEnabled) {
      const promptText = draft.trim();
      if (!promptText && attachments.length === 0) return;
      if (cloudStatus?.available === false) {
        setError(t("Antigravity CLI (agy) is not installed. Install agy to start cloud sessions."));
        return;
      }
      if (cloudStatus?.available === true && cloudStatus?.signedIn === false) {
        if (hasSignInOptions(boot?.core)) startCoreSignIn();
        else setError(t("Sign in with a personal Google account (AI Pro / Ultra) to run Antigravity Remote Agents."));
        return;
      }
      const quietSendAnim = priority === "stay" ? null : startQuietSendAnimation(window, { scope: scope() });
      const started = await startAntigravityCloudSession({ prompt: promptText, stay: priority === "stay" });
      if (started) {
        setDraft("");
        setAttachments([]);
        setMentions([]);
      } else {
        quietSendAnim?.cancel();
      }
      return;
    }
    // A core that needs a sign-in it doesn't have (account/read requiresOpenaiAuth with no account: Codex, the ACP
    // cores' signInPrompt) would only fail the request upstream with a 401 after its retries. Like the DeepSeek key
    // gate above, nothing is sent and the draft stays; the core's sign-in starts instead (slash commands, /login
    // included, still run above).
    if (signInRequired) { startCoreSignIn(); return; }
    // ⌘⌥⏎ 'Send in a forked session': /fork with the draft as the fork's first message (an idle session, text only).
    if (priority === "fork") {
      if (!current || running || loading || sending || !draft.trim() || attachments.length) return;
      await executeCommand("fork", draft.trim(), draft);
      return;
    }
    // W14-code r2-composer-04: cc43287c9's draft submit `let Ue = t.getState().startPageBlock; if (Ue) { R(Ue.reason, {messageForLogging:
    // "epitaxy: draft submit blocked"}); Ue.onPress?.(); return; }` — Wue's block for a gone folder (+NHh0bYyxd), whose press
    // opens the environment's editor; the draft stays.
    if (!current && environmentFolderGone && selectedEnvironment) {
      const text = t("{name} can’t start: {path} no longer exists. Edit the environment to choose another folder.", { name: selectedEnvironment.name, path: environmentPathLabel(selectedEnvironment.target.cwd, homeLabelContext) });
      if (toasts) toasts.add(text, { variant: "danger" }); else setError(text);
      editSavedEnvironment(selectedEnvironment.id);
      return;
    }
    await sendMessage(draft, attachments, mentions, { priority, title });
  }
  // send()'s message launch. `beside` ({onStart}) is B4's start beside the draft (startBesideDraft below): the given
  // text goes out as a plain message (no shell mode or keyword) on the 'Send and stay here' path, and the composer
  // (draft, attachments, mentions, issue, tools, agent choice, group) stays as it is.
  // R4i-cowork review fix: `resend` is a Cowork restart / edit (mk Qe(…, {isResend:!0}) sends Pr(prefill) only): the text
  // alone, no shell mode, keyword or steer, and the composer neither read nor emptied. Resolves to {started, pending}
  // (undefined on an early return) for coworkSessionHost.
  // `demonstration` ({input, title, newSession}) is a recorded demonstration (watch-record, official shared-6 jz / Mz): its
  // turn input as it is, into this session or, with newSession, a session of its own titled `title`; the composer is
  // neither read nor emptied, and a session running a turn gets it queued.
  // `title` (startSessionFromSearch's Scheduled page template, ccd3f68fe nu `y({…title…})`) names a session this send
  // starts, as a Rename would: set even on a core that titles its sessions, and no generated title replaces it.
  async function sendMessage(draft, attachments, mentions, { priority, beside, resend = false, demonstration = null, title: startTitle = null } = {}) {
    // The draft's GitHub issue goes with its first message, and can be sent alone (cc43287c9 hasAttachments).
    const sentIssue = !current && !beside && !demonstration && draftIssue ? draftIssue : null;
    if (demonstration) {
      if (!Array.isArray(demonstration.input) || demonstration.input.length === 0) return;
      if (!demonstration.newSession && running) {
        if (!current || !boot?.connected || session?.archived) return;
        await ensureResumed(current);
        await rpc("thread/queue/add", { threadId: current, input: demonstration.input, clientUserMessageId: crypto.randomUUID() });
        loadQueue(current);
        return { started: false, pending: false, queued: true };
      }
    } else if (!(draft.trim() || attachments.length || sentIssue) || attachments.some((entry) => entry.status !== "ready")) return;
    // Codex stopped this chat as a precaution (misalignment): like its own client, ordinary input stays off until a
    // new session or the card's explicit acknowledgment. The draft is kept.
    if (misalignedTurn && !running && !demonstration?.newSession) { setError(t("This chat was stopped as a precaution. Start a new session to continue.")); return; }
    // '!command': the user's own shell command, not a prompt. A core with shell mode (Codex) runs it (thread/shellCommand);
    // on any other core it runs in a terminal tab and its output goes to the model (runTerminalShell).
    const shellCommand = mode === "code" && !beside && !demonstration ? (resend ? null : shellModeCommand(draft, boot?.core, shellOptions)) : null;
    if (mode === "code" && !beside && !resend && !demonstration && shellModeActive(draft, boot?.core, shellOptions)) {
      if (!shellCommand) return;
      if (running) { setError(t("Wait for {core} to finish before running a shell command.", { core: coreName(boot?.core) })); return; }
      if (attachments.length) { setError(t("A shell command can’t include attachments. Remove them, or remove the ! to send a message.")); return; }
      // w12c-wiring (w12b-composer §7.2; c227f4d5e submit `or?.addError(i?Ot.formatMessage({…id:"VnmOeizKjx"})…)`, runsAsShell
      // being the `!` prefix): a refused shell send is a danger toast (shared-52 lB addError).
      if (mentions.length) { const refused = t("A shell command takes plain text only, so nothing was sent. Remove @-mentions, slash commands, and formatting."); if (toasts) toasts.add(refused, { variant: "danger" }); else setError(refused); return; }
      if (shellModeKind(boot?.core, shellOptions) === "terminal") { await runTerminalShell(shellCommand); return; }
    }
    if (running && !demonstration) { if (!resend) await sendWhileRunning(priority); return; }
    if (sending || !boot?.connected || (!demonstration?.newSession && (loading || session?.archived))) return;
    // A human-typed "ultracode" (not ignored with alt+w) opts this turn into a dynamic workflow (Claude's keyword trigger).
    const keywordRequested = !beside && !resend && !demonstration && keywordMatches.length > 0 && !keywordIgnored && !shellCommand;
    if (keywordRequested) setKeywordIgnored(false);
    // 'Send and stay here' (cc43287c9 :35140-35200 stayOnDraft): ⌘⏎ on Home starts the session detached — no setCurrent,
    // no history entry — inserts its row and leaves an empty, focused Home composer. A second launch waits for the
    // first spawn (qc background spawn count, Jr).
    const stay = priority === "stay" && !current;
    if (stay && backgroundSpawnsRef.current > 0) return;
    if (current && !demonstration?.newSession) {
      const transcript = transcriptRef.current;
      const identity = transcript?.getIdentity();
      transcript?.jumpToLatest({
        expectedSessionKey: `code:${current}`,
        expectedGeneration: identity?.generation,
      });
    }
    const sendSequence = loadSeq.current, origin = current;
    // w11-submit-queue-wiring: `Yt.current=C` (C={text}) for this send; send() holds other text behind it.
    const inFlight = { text: draft };
    if (!stay) { setSending(true); sendInFlight.current = inFlight; }
    setError("");
    const text = draft;
    const entries = attachments, mentionList = mentions;
    const turnInput = () => demonstration ? demonstration.input : resend
      ? [{ type: "text", text, text_elements: [] }, ...attachmentInputs(entries, { fileMentions: coreTakesFileMentions(boot?.core), surface: mode })]
      : composerInput(text, turnCwd, { issueContext });
    // dH: the issue's <github_issue> block (its body when it was read), after the message text.
    const issueContext = githubIssueContext(sentIssue);
    let id = demonstration?.newSession ? null : current;
    // F08 Mz: a session started after a custom group's "New session" is filed into that group.
    const startedGroup = current || beside || demonstration ? null : newSessionGroup.current;
    let turnCwd = workdir || cwd;
    // Et: a background launch empties the Home composer at dispatch; a failed one puts the draft back (no(T, D)) while
    // Home still shows an empty composer.
    let launched = false;
    // A thread this send created whose first turn never started (turn/start refused: an image the core can't read,
    // an oversized attachment, a disconnect) is discarded instead of left as an empty sidebar row.
    let createdHere = false, turnStarted = false, historyPushed = false;
    let quietSendAnim = null;
    const restoreStay = () => {
      if (beside) return;
      const live = liveComposer.current;
      if (currentRef.current || live.text || live.attachments.length) { entries.forEach(revokePreview); return; }
      setDraft(text); setAttachments(entries); setMentions(mentionList);
    };
    if (stay) {
      backgroundSpawnsRef.current += 1;
      setBackgroundSpawns((count) => count + 1);
      if (!beside) { setDraft(""); setAttachments([]); setMentions([]); }
    }
    // The optimistic bubble (approval-current.js:39548): the message leaves the composer at once and shows dimmed with
    // 'Sending…' until the core echoes it. Its previews stay alive for the bubble (revoked when it hands over).
    let pendingEntry = null;
    const showPending = (threadId, { knownItems = null, inputOverride = null } = {}) => {
      if (stay || shellCommand || !threadId) return;
      pendingEntry = { ...withKnownItems(pendingSend({ threadId, text: withIssueContext(text, issueContext), attachments: entries, ...(demonstration ? { content: demonstration.input } : {}) }), knownItems ?? (latestState.current.items?.[threadId] || [])),
        input: inputOverride ?? turnInput(), mentions: mentionList, turnCwd };
      const shown = pendingEntry;
      // A refused send stays above the new one until its own Retry or Discard.
      setPendingSends((all) => ({ ...all, [threadId]: [...(all[threadId] || []).filter((entry) => entry.status === "failed"), shown] }));
      if (resend || demonstration) return;
      setDraft((value) => (value === text ? "" : value));
      setAttachments((value) => value.filter((entry) => !entries.includes(entry)));
      setMentions([]);
    };
    if (id) showPending(id);
    try {
      // Selecting a preset and immediately pressing Enter can beat the repository
      // effect. Resolve it before deciding whether to prepare its worktree.
      const startWorkspace = !id && selectedEnvironment && !workspaceInfo
        ? environmentWorkspace(await call('workspace-info', { cwd: turnCwd }), selectedEnvironment) : workspaceInfo;
      if (!id && selectedEnvironment && (worktree || selectedEnvironment.settings?.branch) && !startWorkspace?.isRepo)
        throw new Error(startWorkspace?.gitUnavailable ? GIT_FAILURE_MESSAGES[startWorkspace.gitUnavailable] ?? GIT_FAILURE_MESSAGES.missing : t('This folder is not a Git repository.'));
      // rY/nY: with git missing, blocked or broken a worktree can't be made; the dialog says why (catch below).
      if (!id && mode === "code" && worktree && !startWorkspace?.isRepo && startWorkspace?.gitUnavailable)
        throw new Error(GIT_FAILURE_MESSAGES[startWorkspace.gitUnavailable] ?? GIT_FAILURE_MESSAGES.missing);
      // R4e-envbranch home-15 review: that race applied the environment's saved branch without the draft's Te check. As
      // official holds the start behind branchCheckPending, the answer becomes the draft's workspace (its effect runs the
      // check through selectBranch) and this start is held behind it like a submit during one; the draft is kept.
      if (holdStartOnWorkspaceRace({ id, beside, workspaceInfo, startWorkspace, worktree, currentCwd: workdirRef.current, turnCwd, priority, stay, setWorkspaceInfo, heldStart, bumpHeldStart, restoreStay })) return;
      if (!id && mode === "code" && worktree && startWorkspace?.isRepo) {
        // _3 spawn steps: 'Creating worktree…', then main's 'Refreshing origin…' / 'Adding worktree…' for this send only.
        const token = stay ? null : `wt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        if (token) setSpawnPhase({ token, phase: "worktree" });
        // skipWithoutCommits: the official createWorktree's start checks — a repository with no commits yet makes no
        // worktree (null, nothing created) and the session starts in the folder itself.
        let prepared = null;
        try {
          prepared = await call("prepare-worktree", {
            cwd,
            branch: startWorkspace.branch,
            skipWithoutCommits: true,
            ...(token ? { token } : {}),
          });
        } finally { if (token) setSpawnPhase((value) => value?.token === token ? null : value); }
        if (prepared) turnCwd = prepared;
        // A background launch (stay) leaves the Home environment as it was (stayOnDraft keeps qe/Q and useWorktree), so
        // every ⌘⏎ gets its own worktree; only a launch that opens its session hands Home over to the worktree.
        if (prepared && !stay && sendSequence === loadSeq.current) {
          setCwd(turnCwd);
          setWorktree(false);
        }
      }
      // Branch step 2 (cc43287c9 :35132 branchChanged; the spawn's 'git switch <branch>', asar index.chunk-l0PS_wmg.js):
      // with worktree off a recorded branch other than the checked-out one is switched to before the session starts;
      // a failure shows UR's toast and keeps the draft.
      const checkout = !id && mode === "code" && !worktree ? branchCheckoutTarget(startWorkspace) : null;
      if (checkout) {
        try { await call("branch-checkout", { cwd: turnCwd, branch: checkout }); }
        catch {
          if (toasts) toasts.add(t(WORKING_TREE_ERROR), { variant: "danger" }); else setError(t(WORKING_TREE_ERROR));
          if (stay) restoreStay();
          return;
        }
        setWorkspaceInfo((info) => (info && info.branch === checkout ? { ...info, checkedOut: checkout } : info));
      }
      let earlyTurnPromise = null;
      let earlyNamePromise = null;
      let earlyMetadataPromise = null;
      if (!id) {
        if (!stay && !beside && !demonstration && !resend && mode === "code" && section === "new") {
          quietSendAnim = startQuietSendAnimation(window, { scope: scope() });
        }
        const hints = permissionHints();
        const permParams = threadPermissionParams({permission: effectivePermission, mode, ...hints});
        const listedStartModel = models.find((entry) => entry.model === model || entry.id === model);
        const startEffortless = !!listedStartModel && !(Array.isArray(listedStartModel.supportedReasoningEfforts) && listedStartModel.supportedReasoningEfforts.length);
        const startEffort = hints.hints === true ? (startEffortless ? null : coreEffort(effort) || null) : undefined;
        const startParams = {
          cwd: turnCwd,
          model: model || null,
          ...(startEffort !== undefined ? { effort: startEffort } : {}),
          serviceTier,
          ...permParams,
          // Codex only: the DeepSeek core honors developerInstructions (structured.js, for workflow agents), and its
          // persona and custom instructions come from the profile and codeDesktop.customization instead.
          codeDesktop: {
            ...permParams.codeDesktop,
            // Pass added folders on thread/start for hinted cores so Seatbelt sandbox matches turn/start immediately
            // without killing and cold-restarting the brand-new agent process on Turn 1.
            ...(hints.hints === true && additionalFolders.length ? { writableRoots: [turnCwd, ...additionalFolders] } : {}),
            ...withIncognito({ surface: mode, ...(projectDraftId ? { projectId: projectDraftId } : {}), ...(selectedEnvironment ? { environmentId: selectedEnvironment.id } : {}) }, { surface: mode, incognito: incognitoDraft }), // w13-chatfn-history
          },
          ...(mode !== 'code' ? { developerInstructions: surfaceInstructions(mode) } : coreSupports(boot?.core, "customization") ? {} : { developerInstructions:
            "You are the assistant in OpenClaude Desktop, a local desktop client. Follow the user language. When asked for a plan, use the plan tool. For Dynamic Workflow requests, look up and call mcp__code_desktop__Workflow when available. Do not claim to be Claude." }),
        };
        // The draft's turned-off tools (Add › Tools); main saves them as the new session's.
        if (toolSelection) startParams.codeDesktop = { ...startParams.codeDesktop, tools: sessionTools };
        const r = await rpc("thread/start", withAgentChoice(startParams, ""));
        id = r.thread.id;
        createdHere = true;
        startingSessionsRef.current.add(id);
        resumed.current.add(id);
        // :35161-35168 vi(a, t.split('\n')[0].slice(0, 80)): a background launch is titled from its first line.
        // A message that is only attachments is named after its files (a core refuses an empty name).
        const name = demonstration ? demonstration.title : startTitle || firstMessageName(text, entries, stay ? { max: 80, firstLine: true } : { max: 64 });
        // Dispatch the first turn immediately once thread/start answers instead of blocking behind the visual Quiet
        // Send Phase 1 fade-out (~120-200ms) or sidebar metadata persistence.
        let earlyInput = null;
        if (!shellCommand) {
          earlyInput = turnInput();
          earlyTurnPromise = rpc("turn/start", { threadId: id, input: earlyInput, ...turnOptions(turnCwd, effectivePermission, { keyword: keywordRequested }) });
          earlyTurnPromise.catch(() => {});
        }
        if (name.trim() && (startTitle || !coreSupports(boot?.core, "generatesTitles"))) {
          earlyNamePromise = rpc("thread/name/set", { threadId: id, name });
          earlyNamePromise.catch(() => {});
        }
        if (additionalFolders.length || (startedGroup && !origin)) {
          earlyMetadataPromise = updateSessionMetadata(id, { additionalFolders, ...(startedGroup && !origin ? { customGroupId: startedGroup } : {}) });
          earlyMetadataPromise.catch(() => {});
        }
        // Keep Quiet Send Phase 1 purely visual (skip waiting if the early turn already failed).
        if (quietSendAnim?.phase1Ready) {
          await (earlyTurnPromise
            ? Promise.race([quietSendAnim.phase1Ready, earlyTurnPromise.then(() => new Promise(() => {}), () => null)])
            : quietSendAnim.phase1Ready);
        }
        // W14-code r5-composer-03 / fr5-06 (cc43287c9 Aue, `e && n && u !== null && r && r.setState({startedSetup: {…,
        // fromEnvironment: {id, name, changes, update}}})`): a start that opens its session from a picked saved environment
        // with branch / worktree changes (saved-environment-model environmentStartChanges, $oe + jue) gets Mx's "Started from
        // {name} with {changes} · Update environment"; changes read "branch {name}" (JVZklDoDPs) and c3f9f1667 se's
        // "worktree" / "no worktree"; update() is captureDraftFor's patchEnvironmentSettings(id, place).
        if (mode === "code" && selectedEnvironment && !stay) {
          const started = environmentStartChanges(selectedEnvironment, startWorkspace, worktree);
          if (started.fields.length) {
            const environmentId = selectedEnvironment.id, patch = started.patch;
            recordStartedFromEnvironment(id, {
              target: { kind: "local", cwd: selectedEnvironment.target.cwd },
              settings: { ...(startWorkspace?.branch ? { branch: startWorkspace.branch } : {}), worktree: worktree === true },
              fromEnvironment: { id: environmentId, name: selectedEnvironment.name,
                changes: started.fields.map((field) => field === "branch" ? t("branch {name}", { name: patch.branch ?? "" }) : patch.worktree ? t("worktree") : t("no worktree")),
                update: () => { void savedEnvironments.run({ op: "get", id: environmentId })
                  .then((row) => savedEnvironments.run({ op: "save", id: environmentId, value: { name: row.name, target: row.target, settings: { ...row.settings, ...patch } } }))
                  .catch((reason) => setError(reason.message)); } },
            });
          }
        }
        // Ultracode switched on at Home goes with the session it starts (6.28899.6: the new session starts with it).
        if (ultracodeOn) {
          setSessionMetadata((value) => ({ ...value, [id]: { ...value[id], ultracode: true } }));
          Promise.resolve(updateSessionMetadata(id, { ultracode: true })).catch(() => {});
        }
        // The draft's agent choice now belongs to the new session.
        // A start beside the draft takes the draft's agent choice and tools along but leaves them on the draft.
        if (agentChoices[""]) setAgentChoices((choices) => { const { [""]: drafted, ...rest } = choices; return { ...(beside ? choices : rest), [r.thread.id]: drafted }; });
        if (!beside) setDraftTools(undefined);
        // main saved the draft's set as the new session's (config.threadTools); mirror it for Add › Tools.
        const startedTools = toolSelection ? normalizeSelection(sessionTools) : null;
        if (startedTools) setBoot(value => value?.config ? { ...value, config: { ...value.config, threadTools: { ...value.config.threadTools, [r.thread.id]: startedTools } } } : value);
        bypassMode.adoptSession(id);
        setSessionMetadata(value => ({ ...value, [id]: { ...value[id], surface: mode, ...(projectDraftId ? { projectId: projectDraftId } : {}), ...(startParams.codeDesktop?.incognito ? { incognito: true } : {}) } })); // w13-chatfn-history: incognito
        setSessions((s) => [{ ...r.thread, name }, ...s.filter((t) => t.id !== r.thread.id)]);
        if (!stay && sendSequence === loadSeq.current) {
          // The New session page's terminals (its folder) go with the session they started: their pane stays open,
          // running commands and scrollback included.
          const homeTerminals = workdir && terminalStore().get(ownerKeyOf(null, workdir))?.tabs?.length > 0;
          const homeTerminalOpen = !!tileStore.getSession(HOME_TILE_KEY)?.tileLayout && tileIds(baseTileLayout(tileStore.getSession(HOME_TILE_KEY))).has("terminal");
          if (homeTerminals) void terminalStore().adopt(id, workdir).then((moved) => { if (moved.length && homeTerminalOpen) { openPaneTile("terminal", id); closePaneTile("terminal", HOME_TILE_KEY); } });
          setCurrent(id);
          currentRef.current = id;
          // The live draft now belongs to the new session's key: drop the stored Home copy outright (it may hold an
          // older debounced prefix that a text-guarded forget would miss) and the pending Home write.
          pendingDraftWrite.current = null;
          forgetDraft(browserStorage(), homeDraftKey);
          // Like navigate(): the entry goes right after the Home that sent it (a forward branch is dropped).
          const at = historyAtRef.current;
          setHistory((h) => [...(isHomeHistoryEntry(h[at]) ? h.map((entry, index) => index === at ? homeHistoryEntry(mode, projectDraftId) : entry) : h).slice(0, at + 1), id]);
          setHistoryAt(at + 1);
          historyPushed = true;
          // Brand-new thread had 0 prior items, so passing knownItems: [] guarantees no duplicate bubble even if the
          // early turn/start already echoed the core's userMessage during Phase 1.
          showPending(id, { knownItems: [], inputOverride: earlyInput });
          // R2-composer cc43287c9 :47145: the session this window just created opens with scheduleFocus({yieldsToUser})
          // and ignoreStrayEnter(): for 500ms an Enter (a repeat of the one that sent) is not taken as the next send.
          createdSessionFocus({ composer: () => textarea.current, stillCurrent: () => currentRef.current === id });
        } else {
          quietSendAnim?.cancel();
          quietSendAnim = null;
        }
        // Codex names a new session from its first message (titleRequest): the first-message name stays until it does.
        if (name.trim() && text.trim() && !startTitle && coreSupports(boot?.core, "titleRequest")) void requestThreadTitle(id, name, text, turnCwd);
      }
      if (startedGroup && newSessionGroup.current === startedGroup) setDraftGroup(null);
      if (earlyMetadataPromise) await earlyMetadataPromise;
      else if (!createdHere) await updateSessionMetadata(id, { additionalFolders, ...(startedGroup && !origin ? { customGroupId: startedGroup } : {}) });
      if (earlyNamePromise) await earlyNamePromise;
      if (id) startingSessionsRef.current.add(id);
      await ensureResumed(id);
      if (!stay) setTurnRequested(id);
      // Shell mode: Codex runs the command as its own turn (a commandExecution with source userShell).
      if (shellCommand) await rpc("thread/shellCommand", { threadId: id, command: shellCommand });
      else if (earlyTurnPromise) await earlyTurnPromise;
      else await rpc("turn/start", { threadId: id, input: pendingEntry?.input ?? turnInput(), ...turnOptions(turnCwd, effectivePermission, { keyword: keywordRequested }) });
      turnStarted = true;
      // R4i-mcp MC1: an accepted send carries the widgets' model context (c6b8adeaf toolStates → noteAcceptedSend).
      if (!shellCommand) void noteMcpAppSendContext(id);
      if (sentIssue) setDraftIssue((value) => (value === sentIssue ? null : value));
      const accepted = pendingEntry;
      if (accepted) updatePendingSend(id, accepted.id, acceptedSend);
      if (stay) {
        launched = true;
        entries.forEach(revokePreview);
        if (!beside) forgetDraft(browserStorage(), homeDraftKey, { text });
      } else if (!resend && !demonstration) clearComposerDraft(sendSequence, text, entries, origin, id);
    } catch (e) {
      quietSendAnim?.cancel();
      quietSendAnim = null;
      // w11-submit-queue-wiring (cc43287c9 :49054 `(!Ot||kt)&&M()&&u.current?.dropQueuedSubmit()`, :56265 for a start): a
      // failed send drops what was held behind it; that draft stays unsent.
      dropHeldSubmit({ heldStart, bumpHeldStart });
      if (stay) { if (!launched) restoreStay(); }
      else setTurnRequested(value => value === id ? null : value);
      const refused = pendingEntry;
      if (createdHere && !turnStarted && id) {
        // A session this send created goes away with its message back in the composer: no bubble is kept.
        if (refused) updatePendingSend(id, refused.id, () => null);
        // A recorded demonstration never took the composer: what it shows now stays there.
        const kept = demonstration ? liveComposer.current : { text, attachments: entries, mentions: mentionList };
        discardFailedStart(id, { text: kept.text, entries: kept.attachments, mentions: kept.mentions, historyPushed, stay });
        setError(e.message);
      } else if (refused && !turnStarted) {
        // :39779-39823: the refused send stays in the transcript as 'Not delivered' with Retry / Discard (no banner).
        updatePendingSend(id, refused.id, (entry) => failedSend(entry, e));
      } else if (gitFailureFromMessage(e.message)) setGitDialog(gitFailureFromMessage(e.message));
      else setError(e.message);
    } finally {
      if (id && startingSessionsRef.current.has(id)) {
        if (!turnStarted || latestState.current.active?.[id]) {
          startingSessionsRef.current.delete(id);
        } else {
          const startedId = id;
          setTimeout(() => {
            if (startingSessionsRef.current.delete(startedId)) setSettledUnloadTick((n) => n + 1);
          }, 2000);
        }
      }
      if (stay) {
        backgroundSpawnsRef.current -= 1;
        spawnFocus.current = true;
        setBackgroundSpawns((count) => count - 1);
      } else { if (sendInFlight.current === inFlight) sendInFlight.current = null; setSending(false); }
    }
    // B4 onStart: the started task's session opens once its first turn is under way (the source opens it at dispatch).
    if (beside && launched) beside.onStart?.(id);
    return { started: turnStarted, pending: !!pendingEntry && !turnStarted };
  }
  // Watch-record's delivery (official shared-6 jz for an open session, Mz for a new one): the held recording is taken
  // once, sent as the user's message — into the session it was recorded in (queued while that session runs a turn), or
  // a new session titled "Recorded demonstration (N.Ns)" — and the pill, held on "Processing" until now, goes. A
  // discarded or too-short recording sends nothing (the original says nothing either for a skill recording).
  async function deliverDemonstration(payload) {
    if (!watchRecord.claimCompletion() || payload.discarded || payload.purpose === "context") return;
    const failed = () => watchRecordNotice(t(WATCH_RECORD_COPY.deliveryFailed));
    try {
      const taken = await call("watch-record:take");
      if (!taken) return;
      const target = typeof payload.sessionId === "string" ? payload.sessionId : null;
      if (!Array.isArray(taken.input) || taken.input.length === 0 || (target !== null && target !== currentRef.current)) { failed(); return; }
      if (target === null && settings) setSettings(false);
      const sent = await sendMessage("", [], [], { demonstration: { input: taken.input, title: demonstrationTitle(demonstrationDuration(taken.message)), newSession: target === null } });
      if (!sent) failed();
    } catch { failed(); }
    finally { if (Number.isInteger(payload.holdEpoch) && payload.holdEpoch >= 0) call("watch-record:dismiss-pill", { holdEpoch: payload.holdEpoch }).catch(() => {}); }
  }
  watchRecordComplete.current = (payload) => { void deliverDemonstration(payload); };
  // Quick Entry's delivery (official QuickEntryApiRegistrar newConversationWithFirstMessage / processQuickEntry with a
  // chatId): the prompt typed in the floating bar goes out as the user's message — into a new session started from this
  // window's Home settings, or into the recent session the bar's target menu named (queued while that session runs a
  // turn). It rides sendMessage's `demonstration` path, the one that sends a message the composer never held, so a draft
  // being typed here stays. A send that could not start says so and leaves the prompt in an empty composer.
  function quickEntryFailed(text) {
    const message = t("Your Quick Entry message wasn’t sent. Try again.");
    if (toasts) toasts.add(message, { variant: "danger" }); else setError(message);
    setDraft((value) => value || text);
  }
  async function deliverQuickEntry({ text, sessionId = null }) {
    const failed = () => quickEntryFailed(text);
    try {
      const input = [{ type: "text", text, text_elements: [] }];
      const sent = await sendMessage(text, [], [], { demonstration: { input, title: firstMessageName(text, [], { max: 64 }), newSession: sessionId === null } });
      if (!sent) failed();
    } catch { failed(); }
  }
  quickEntrySubmit.current = (payload) => {
    const text = typeof payload.text === "string" ? payload.text : "";
    if (text.trim().length < 3) return;
    const sessionId = typeof payload.sessionId === "string" && payload.sessionId ? payload.sessionId : null;
    if (settings) setSettings(false);
    if (sessionId === null || sessionId === currentRef.current) { quickEntryPending.current = { text, sessionId, at: Date.now(), ready: true }; setQuickEntryTick((tick) => tick + 1); return; }
    quickEntryPending.current = { text, sessionId, at: Date.now(), ready: false };
    (navigateRef.current ?? navigate)(sessionId);
    setQuickEntryTick((tick) => tick + 1);
  };
  useEffect(() => {
    const pending = quickEntryPending.current;
    if (!pending) return undefined;
    const expire = () => { if (quickEntryPending.current !== pending) return; quickEntryPending.current = null; quickEntryFailed(pending.text); };
    if (pending.sessionId !== null && (current !== pending.sessionId || loading) || sending || !boot?.connected) {
      // The session did not open, or the core is not connected: give up after a while instead of sending much later.
      const timer = setTimeout(expire, Math.max(0, 15000 - (Date.now() - pending.at)));
      return () => clearTimeout(timer);
    }
    quickEntryPending.current = null;
    void deliverQuickEntry(pending);
    return undefined;
  }, [quickEntryTick, current, loading, sending, boot?.connected]);
  // send()'s rollback for a session it created whose first turn/start failed: the row leaves the sidebar, the window
  // goes back to Home with the message still in the composer (so it can be fixed and resent), and the empty thread is
  // deleted from the core (archived where a core can't delete). Never touches a session that has a turn.
  function discardFailedStart(id, { text, entries, mentions: mentionList, historyPushed, stay }) {
    setSessions((list) => list.filter((thread) => thread.id !== id));
    setSessionMetadata((value) => { if (!(id in value)) return value; const next = { ...value }; delete next[id]; return next; });
    setPinnedOrder((order) => order.includes(id) ? order.filter((known) => known !== id) : order);
    resumed.current.delete(id);
    startingSessionsRef.current.delete(id);
    if (!stay) {
      if (historyPushed) {
        setHistory((h) => { const at = h.lastIndexOf(id); return at < 0 ? h : [...h.slice(0, at), ...h.slice(at + 1)]; });
        setHistoryAt((at) => Math.max(0, at - 1));
      }
      // The composer copy stashed under the discarded session's key is dropped (its previews stay: Home reuses them).
      const dropStash = () => { composerDrafts.current = clearDraft(composerDrafts.current, draftKey(id)).map; forgetDraft(browserStorage(), draftKey(id)); };
      if (currentRef.current === id) {
        void openSession(null);
        dropStash();
        const live = { text, attachments: entries, mentions: mentionList };
        liveComposer.current = live;
        setDraft(text); setAttachments(entries); setMentions(mentionList);
        textarea.current?.holdSendButton?.(null); // E22: cc43287c9 `u.current?.holdSendButton(), A(q, Ce, Se)` — the Home draft's Send waits 1.5s.
      } else {
        // The user already left: the message waits in Home's composer slot instead of the deleted session's.
        // An optimistic send already emptied that composer, so an empty stash falls back to the message itself.
        const stashed = composerDrafts.current.get(draftKey(id));
        const restored = stashed?.text?.trim() || stashed?.attachments?.length ? stashed : text.trim() || entries.length ? { text, attachments: entries, mentions: mentionList } : stashed;
        dropStash();
        if (restored && !composerDrafts.current.has(homeDraftKey) && currentRef.current) composerDrafts.current = saveDraft(composerDrafts.current, homeDraftKey, restored);
      }
    }
    void rpc("thread/delete", { threadId: id }).catch(() => rpc("thread/archive", { threadId: id })).catch(() => {});
  }
  // One optimistic send of a thread changes (change returns the new entry, or null to drop it).
  function updatePendingSend(threadId, entryId, change) {
    setPendingSends((all) => {
      const list = all[threadId];
      if (!list?.some((entry) => entry.id === entryId)) return all;
      const next = list.map((entry) => entry.id === entryId ? change(entry) : entry).filter(Boolean);
      if (next.length) return { ...all, [threadId]: next };
      const { [threadId]: _dropped, ...rest } = all;
      return rest;
    });
  }
  // 'Not delivered' Retry (:39779-39823): the same input goes out again as a new turn/start.
  async function retryPendingSend(threadId, entryId) {
    const entry = pendingSends[threadId]?.find((shown) => shown.id === entryId);
    if (!entry || entry.status !== "failed" || running || loading || sending || actionPending || !boot?.connected || session?.archived) return;
    updatePendingSend(threadId, entryId, (shown) => retriedSend(shown, latestState.current.items?.[threadId] || []));
    setSending(true);
    setError("");
    try {
      await ensureResumed(threadId);
      setTurnRequested(threadId);
      await rpc("turn/start", { threadId, input: entry.input, ...turnOptions(entry.turnCwd, effectivePermission) });
      updatePendingSend(threadId, entryId, acceptedSend);
    } catch (e) {
      setTurnRequested((value) => value === threadId ? null : value);
      updatePendingSend(threadId, entryId, (shown) => failedSend(shown, e));
    } finally { setSending(false); }
  }
  // Discard: the bubble goes and its message returns to the composer (after whatever is typed there now).
  function discardPendingSend(threadId, entryId) {
    const entry = pendingSends[threadId]?.find((shown) => shown.id === entryId);
    if (!entry || entry.status !== "failed") return;
    updatePendingSend(threadId, entryId, () => null);
    // w11-submit-queue-wiring (cc43287c9 sc `Fr()&&(Xo.current?.dropQueuedSubmit(),QM(Xo.current,e,t,n))`): text put back
    // drops a held submit even when the draft reads the same afterwards.
    dropHeldSubmit({ heldStart, bumpHeldStart });
    const live = liveComposer.current;
    if (!live.text.trim() && !live.attachments.length) { setDraft(entry.text); setAttachments(entry.attachments); setMentions(entry.mentions || []); }
    else {
      if (entry.text) setDraft((value) => value.trim() ? `${value}\n\n${entry.text}` : entry.text);
      if (entry.attachments.length) setAttachments((value) => [...value, ...entry.attachments.filter((part) => !value.includes(part))]);
    }
    textarea.current?.focus();
  }
  // stay (R3b-tasks /subtask): the fork is made but this window stays on the session it came from.
  async function performOperation(operation, extra = {}, { stay = false, autoSubmit = false } = {}) {
    const id = currentRef.current, sequence = loadSeq.current;
    if (!id || actionLock.current.has(id)) throw new Error(t("A session action is already starting."));
    const expected = {connectionId:state.approvalConnectionId, connectionEpoch:state.approvalConnectionEpoch};
    actionLock.current.add(id);
    thrownOperations.current.delete(id);
    setError("");
    // W14-code r3 css3-operation-status-band: Code's fork progress is caec4a2d4's 400ms-delayed info toast.
    const stopForkToast = operation === "fork" ? forkingToast(autoSubmit) : () => {};
    let thrown;
    try {
      const result = await call("session-action", {operation, threadId:id, permission: effectivePermission, afterPlan: afterPlan.current, mode, expected, ...extra}).catch((error) => { thrown = error; throw error; });
      if (operation === "fork") {
        const fork = result.thread;
        recordForkPoint(id, fork.id, null);
        setSessionMetadata(value => ({...value, [fork.id]:result.sessionMetadata}));
        setSessions(value => [fork, ...value.filter(thread => thread.id !== fork.id)]);
        if (!stay && sequence === loadSeq.current && expected.connectionId === stopLive.current.connectionId && stopLive.current.connected) {
          navigate(fork.id);
          setAdditionalFolders(result.sessionMetadata?.additionalFolders || []);
          if (result.warning) codeWarning(result.warning);
        }
      }
      return result;
    } finally { actionLock.current.delete(id); stopForkToast(); settleOperationCall(id, thrown); }
  }
  // /clear (Claude Code's in-place clear): the open session's row continues as a fresh session in the same folder with
  // the same model, speed, permission and tools; the old conversation is archived (still in Archived and /resume), so
  // the sidebar gains no extra row. Without an open session it only empties the composer.
  async function clearSession(clearCommand) {
    const origin = currentRef.current, old = sessions.find((thread) => thread.id === origin);
    if (!origin || !old || old.archived) { clearCommand(); if (origin) navigate(null); return true; }
    // W14-code r2-composer-02: c5cd1b4dc's /clear `Tn(e).catch(e => { if (vs(e, dt, q)) return; let t = "Couldn’t clear
    // the conversation. Try again." (RdR/Cw+3St); dt(t), ne(t, {error: e, messageForLogging: "epitaxy: /clear failed",
    // withholdErrorText: !0}) })`: every failure (a busy or disconnected session too) is that one danger toast, the reason
    // only in the log; vs/gs: while a rewind is still restoring, "Still restoring the code from an earlier rewind. Try
    // again when it finishes." (RSZAl9F2zb). false keeps the draft.
    const failed = (reason) => {
      console.warn("epitaxy: /clear failed", reason);
      const text = rewindRunning.current ? t("Still restoring the code from an earlier rewind. Try again when it finishes.") : t("Couldn’t clear the conversation. Try again.");
      if (toasts) toasts.add(text, { variant: "danger" }); else setError(text);
      return false;
    };
    if (rewindRunning.current) return failed("rewind_restore_running");
    // The same /clear sent again while the first is still starting the new session: that one goes on, no error.
    if (clearingRef.current === origin) return false;
    if (state.active[origin] || running || sending || operationPending(state.operations?.[origin]) || actionLock.current.has(origin)) return failed("busy");
    if (!boot?.connected) return failed("disconnected");
    actionLock.current.add(origin);
    clearingRef.current = origin;
    let started = false;
    try {
      const clearHints = permissionHints();
      const clearPermParams = threadPermissionParams({ permission: effectivePermission, mode, ...clearHints });
      const listedClearModel = models.find((entry) => entry.model === model || entry.id === model);
      const clearEffortless = !!listedClearModel && !(Array.isArray(listedClearModel.supportedReasoningEfforts) && listedClearModel.supportedReasoningEfforts.length);
      const clearEffort = clearHints.hints === true ? (clearEffortless ? null : coreEffort(effort) || null) : undefined;
      const startParams = {
        cwd: old.cwd || workdir,
        model: model || null,
        ...(clearEffort !== undefined ? { effort: clearEffort } : {}),
        serviceTier,
        ...clearPermParams,
        ...(clearHints.hints === true && additionalFolders.length ? { codeDesktop: { ...clearPermParams.codeDesktop, writableRoots: [old.cwd || workdir, ...additionalFolders] } } : {}),
        ...(coreSupports(boot?.core, "customization") ? {} : { developerInstructions:
          "You are the assistant in OpenClaude Desktop, a local desktop client. Follow the user language. When asked for a plan, use the plan tool. For Dynamic Workflow requests, look up and call mcp__code_desktop__Workflow when available. Do not claim to be Claude." }),
      };
      const tools = toolSelection ? normalizeSelection(boot?.config?.threadTools?.[origin]) : null;
      if (tools) startParams.codeDesktop = { ...startParams.codeDesktop, tools };
      const r = await rpc("thread/start", withAgentChoice(startParams, origin));
      started = true;
      const id = r.thread.id;
      if (agentChoices[origin]) setAgentChoices((choices) => ({ ...choices, [id]: choices[origin] }));
      if (tools) setBoot(value => value?.config ? { ...value, config: { ...value.config, threadTools: { ...value.config.threadTools, [id]: tools } } } : value);
      bypassMode.adoptSession(id);
      // The fresh session takes the old row's place in the list; optimistically mark the old one archived so the
      // sidebar never flashes two rows while the background archive finishes.
      setSessions((list) => {
        const rest = list.filter((thread) => thread.id !== id).map((thread) => thread.id === origin ? { ...thread, archived: true } : thread), at = rest.findIndex((thread) => thread.id === origin);
        return at < 0 ? [r.thread, ...rest] : [...rest.slice(0, at), r.thread, ...rest.slice(at)];
      });
      setClearedFrom((prev) => ({ ...prev, [id]: { previousId: origin, previousThread: old, surface: mode } }));
      clearCommand();
      if (currentRef.current === origin) navigate(id, { started: r, surface: mode });
      // The same folder (and worktree) goes on in the new session: archive the old one in the background without
      // blocking /clear or removing its worktree.
      actionLock.current.delete(origin);
      void sessionAction("archive", old, { keepView: true, worktreeChecked: true, worktree: null })
        .catch((e) => { setSessions((list) => list.map((thread) => thread.id === origin ? { ...thread, archived: false } : thread)); throw e; })
        // W14-code r4-composer-05 (E94): a partial success is cc43287c9's addWarning `H(…, {timeout: nT})` in Code, not the
        // literal card (c3e34355f Hn's "Couldn’t complete that" is for refusals and failures); Chat/Cowork keep the card.
        .catch((e) => codeWarning(t("The new session started, but the old one couldn’t be archived: {error}", { error: e.message }), { timeout: MAX_IMAGES_TIMEOUT }));
    } catch (error) { if (!started) return failed(error); throw error; } finally { actionLock.current.delete(origin); if (clearingRef.current === origin) clearingRef.current = null; }
    return true;
  }
  async function undoClearSession(sessionId) {
    const entry = clearedFrom[sessionId];
    if (!entry || undoingClearId === sessionId) return;
    setUndoingClearId(sessionId);
    const placeholder = sessions.find((thread) => thread.id === sessionId);
    try {
      await sessionAction("unarchive", entry.previousThread, { keepView: true });
      setClearedFrom((prev) => {
        if (!(sessionId in prev)) return prev;
        const { [sessionId]: _dropped, ...rest } = prev;
        return rest;
      });
      if (currentRef.current === sessionId) navigate(entry.previousId, { surface: entry.surface });
      if (placeholder) {
        void sessionAction("archive", placeholder, { keepView: true, worktreeChecked: true, worktree: null }).catch(() => {});
      }
    } catch (error) {
      console.warn("epitaxy: undo clear failed", error);
      const text = t("Couldn’t undo the clear.");
      if (toasts) toasts.add(text, { variant: "danger" }); else setError(text);
    } finally {
      setUndoingClearId((id) => (id === sessionId ? null : id));
    }
  }
  // A core command (/goal …) runs on the core against the open session's agent, never as a model message; the core
  // answers {kind: "success" | "error", text} (codeDesktop/commands/execute).
  async function runCoreCommand(entry, args, sourceDraft, { confirmed = false } = {}) {
    const notice = (message, options) => { if (toasts) toasts.add(message, options); else setError(message); };
    // DeepSeek's /feedback uploads the session when feedback sharing is on: confirm first (FeedbackShareDialog).
    const feedback = coreSupports(boot?.core, "harnessProfile") && (entry.definitionId === "@deepseek-ai/dsh-command-feedback" || entry.name === "feedback");
    if (feedback && !confirmed && boot?.config?.deepseekFeedbackSharing === true && current && commandContext.connected) {
      setActionDialog({ kind: "feedback-share", text: args, run: () => runCoreCommand(entry, args, sourceDraft, { confirmed: true }) });
      return;
    }
    // The same session preconditions as a built-in session command (commandUnavailable).
    // W14-code composer-04: refusals are danger toasts (cc43287c9 addError), as executeCommand's.
    const refuse = (message) => { if (toasts) toasts.add(message, { variant: "danger" }); else setError(message); };
    if (!current) { refuse(t("Open a session first")); return; }
    if (session?.archived) { refuse(t("Restore this archived session first")); return; }
    if (!commandContext.connected) { refuse(t("Reconnect to DeepSeek first")); return; }
    if (loading) { refuse(t("Wait for the session to load")); return; }
    // codeDesktop/commands/execute carries no input items: staged files would silently not go with it.
    if (attachments.length) { setError(t("/{command} can’t take attachments. Remove them, or send them in a message.", { command: entry.name })); return; }
    const origin = current;
    setError("");
    if (nativeInit && entry.name === "init") {
      try {
        // w12c-wiring (w12b-composer §7.3; cc43287c9 P cgTRRpTLBX).
        if (args) { setError(t("/{command} doesn’t take arguments here. Remove the text after the command, then send it again.", { command: "init" })); return; }
        await ensureResumed(origin);
        setTurnRequested(origin);
        await rpc("turn/start", { threadId: origin, input: [{ type: "text", text: INIT_PROMPT, text_elements: [] }], ...turnOptions(workdir || cwd) });
        if (currentRef.current === origin) setDraft((value) => value === sourceDraft ? "" : value);
        else clearStashedDraft(origin, sourceDraft);
      } catch (e) { setTurnRequested((value) => value === origin ? null : value); setError(e.message); }
      return;
    }
    if (nativeGoals && entry.name === "goal") {
      try {
        let request = goalCommandRequest(args, origin, state.goals?.[origin] ?? null);
        if (request.error) { setError(request.error); return; }
        // Codex and the DeepSeek core edit a goal in place; another core's goals take /goal edit as a new objective,
        // which then asks before replacing the current one.
        if (request.edit && !["codex", "deepseek"].includes(coreForEngine(boot?.core?.engine).id))
          request = { method: "thread/goal/set", params: { threadId: origin, objective: request.params.objective, status: "active" } };
        // A new objective while a goal is unfinished asks first (Replace / Keep current goal), from the core's own view.
        const replacing = request.method === "thread/goal/set" && request.params.objective && !request.edit;
        if (replacing && !confirmed) {
          const existing = (await rpc("thread/goal/get", { threadId: origin }).catch(() => null))?.goal ?? state.goals?.[origin] ?? null;
          if (goalNeedsReplaceConfirmation(existing)) {
            setActionDialog({ kind: "goal-replace", current: existing.objective, objective: request.params.objective,
              run: () => runCoreCommand(entry, args, sourceDraft, { confirmed: true }) });
            return;
          }
        }
        // /goal pause and /goal clear change the goal without resuming the thread (resuming a thread whose goal is active
        // starts a goal round before the pause arrives; the core changes an unloaded thread's goal in its store).
        const quiet = request.method === "thread/goal/clear" || (request.method === "thread/goal/set" && request.params.status === "paused" && !request.params.objective);
        if (!quiet) await ensureResumed(origin);
        // Replacing clears the current goal first, as Codex's TUI does (ThreadGoalSetMode::ReplaceExisting).
        if (replacing && confirmed) await rpc("thread/goal/clear", { threadId: origin });
        const result = await rpc(request.method, request.params);
        if (quiet) applyGoalResult(origin, request.method, result);
        if (currentRef.current === origin) setDraft((value) => value === sourceDraft ? "" : value);
        else clearStashedDraft(origin, sourceDraft);
        notice(goalCommandResult(request, result));
      } catch (e) { setError(localizeBridgeText(e.message)); }
      return;
    }
    try {
      // A command can start a model turn on the agent (/goal), so it carries the session's turn/start permission,
      // model and effort (the core refuses one without them); a collaboration mode belongs to turn/start only.
      const { collaborationMode: _mode, cwd: _cwd, serviceTier: _tier, ...turn } = turnOptions(workdir || cwd);
      const result = await rpc("codeDesktop/commands/execute", { ...turn, threadId: origin, command: entry.name, args });
      if (currentRef.current === origin) setDraft((value) => value === sourceDraft ? "" : value);
      else clearStashedDraft(origin, sourceDraft);
      if (result?.kind === "error") notice(result.text || t("/{command} didn’t finish.", { command: entry.name }), { variant: "warning" });
      else if (feedback && boot?.config?.deepseekFeedbackSharing !== true) notice(t("Feedback saved on this computer. To send it to DeepSeek, turn on Share feedback with DeepSeek in Settings › Account › Data sharing."));
      else if (result?.text) notice(result.text);
    } catch (e) { setError(e.message); }
  }
  async function executeCommand(id, args = "", sourceDraft) {
    const command = sessionCommands.find(command => command.id === id);
    if (!command) return;
    // W14-code composer-04: the refusal is cc43287c9's addError toast (per-command copy, session-command-model
    // commandRefusal), or for /status Bhe's Wd.show spawn notice in the composer's warning row.
    const refusal = commandRefusal(command, commandContext);
    if (refusal) {
      if (refusal.surface === "notice") setSpawnNotice({ text: refusal.text, cause: refusal.cause, scope: current ?? null });
      else if (toasts) toasts.add(refusal.text, { variant: "danger", ...(refusal.timeout ? { timeout: refusal.timeout } : {}) }); else setError(refusal.text);
      return;
    }
    setSpawnNotice(null);
    const sequence = loadSeq.current, origin = current;
    // A command that navigated (/clear, /fork) clears the stashed copy of its session's draft instead.
    const clearCommand = () => {
      if (sourceDraft === undefined) return;
      if (sequence === loadSeq.current) setDraft(value => value === sourceDraft ? "" : value);
      else clearStashedDraft(origin, sourceDraft);
    };
    // cc43287c9-BMbiZYzF.js:30292 ni() addSuccess / addWarning / addError: slash notices are CDS toasts.
    const notice = (message, options) => { if (toasts) toasts.add(message, options); else setError(message); };
    setMenu(null); setActionDialog(null); setError("");
    try {
      if (id === "compact") {
        // /compact [instructions] (ZCode's own '/compact [instructions]'): only a core that takes them.
        if (args && !coreSupports(boot?.core, "compactInstructions")) { setError(t("/compact doesn’t take instructions with {core}. Send it without text after the command.", { core: coreName(boot?.core) })); return; }
        await performOperation(id, args ? { instructions: args } : {}); clearCommand();
      }
      else if (id === "cd") {
        // /cd <path>: the session continues in that folder as a fork with its history (session-operations forkFolder).
        // W14-code composer-07 (c227f4d5e Lz): without a path the folder dialog asks ("Change working directory"
        // SoyaAWkbuR); the folder it's already in is addSuccess "The session is already in this directory." (4m2WM4MrbB),
        // a move "Session moved to {directory}" (0ux48b2N96), a failure addError "Couldn’t change the session directory."
        const target = args || await call("folder", { additional: true, purpose: "cd" }).catch(() => null);
        if (!target) return;
        if (target === workdir) { clearCommand(); notice(t("The session is already in this directory."), { variant: "neutral" }); return; }
        const origin=current;
        try {
        if (coreSupports(boot?.core, "moveCwd") && boot?.core?.capabilities?.forkCwd === false) {
          // OpenCode's /move: the same session continues in that folder (another folder of its project), the user's
          // uncommitted changes carried along when they choose so.
          const { changes = 0 } = await rpc("codeDesktop/thread/move", { threadId: current, check: true }).catch(() => ({ changes: 0 }));
          const move = async (moveChanges) => {
            const moved = await rpc("codeDesktop/thread/move", { threadId: origin, cwd: target, moveChanges });
            if (moved?.thread?.id) { refreshSession(moved.thread.id); openSession(moved.thread.id); }
            if (moved?.moved) notice(t("Session moved to {directory}", { directory: moved.thread?.cwd ?? target }), { variant: "neutral" });
          };
          clearCommand();
          // Uncommitted changes: the Claude-styled three-way sheet (Bring changes / Leave them here / Cancel); Cancel,
          // Escape and the backdrop abort the move.
          if (changes > 0) { setActionDialog({ kind: "move-changes", changes, folder: target, run: move }); return; }
          await move(false);
          return;
        }
        const moved = await performOperation("fork", { cwd: target });
        if(currentRef.current!==origin) setDraft(value=>value===sourceDraft?'':value);
        if(sourceDraft!==undefined) clearStashedDraft(origin,sourceDraft);
        notice(t("Session moved to {directory}", { directory: moved?.thread?.cwd ?? target }), { variant: "neutral" });
        } catch { notice(t("Couldn’t change the session directory."), { variant: "danger" }); }
      }
      else if (id === "subtask") {
        // R3b-tasks /subtask <task> (r3b-tasks-subtask.mjs; 2.42304.0 cc43287c9 cs + caec4a2d4 yn sendInBackground): the fork
        // gets the task in the background and this window stays here. A message box takes the text only while it is empty.
        // The fork's Ultracode switch is its own (6.28899.6: a fork does not inherit it), so its background turn goes without.
        const origin=current,originCwd=workdir,parentOptions=turnOptions(workdir);
        const options={...parentOptions,codeDesktop:{...parentOptions.codeDesktop,workflowTurn:{...parentOptions.codeDesktop?.workflowTurn,ultracode:false}}};
        const putDraft=(threadId,text)=>{if(currentRef.current===threadId){setDraft(value=>value.trim()?value:text);return;}
          const key=draftKey(threadId),stashed=composerDrafts.current.get(key);if(stashed?.text?.trim())return;
          const value={text,attachments:stashed?.attachments??[],mentions:stashed?.mentions??[]};composerDrafts.current=saveDraft(composerDrafts.current,key,value);persistComposer(key,value);};
        await runSubtask({task:args,attachments,mentions,forkStarting:actionLock.current.has(origin),notify:notice,clear:clearCommand,
          restore:()=>{if(sourceDraft!==undefined)putDraft(origin,sourceDraft);},
          fork:({name})=>performOperation("fork",{name},{stay:true}),
          send:async(thread,text)=>{await ensureResumed(thread.id);await rpc("turn/start",{threadId:thread.id,input:[{type:"text",text,text_elements:[]}],...options,cwd:thread.cwd||originCwd});},
          requestTitle:coreSupports(boot?.core,"titleRequest")?(thread,name,text)=>{void requestThreadTitle(thread.id,name,text,thread.cwd||originCwd);}:null,
          prefill:(thread,text)=>putDraft(thread.id,text)});
      }
      else if (id === "fork") {
        const origin=current;
        const result=await performOperation("fork",{},{autoSubmit:!!args});
        // Navigation during fork increments loadSeq; only clear the command in the new fork.
        if(currentRef.current===result.thread.id || currentRef.current===origin) setDraft(value=>value===sourceDraft?'':value);
        if(sourceDraft!==undefined) clearStashedDraft(origin,sourceDraft);
        // w11-submit-queue-wiring (cc43287c9 `if(!ce||!$n(r))return;…n={text:ce,onLost:t};Xo.current?.submit({forkAutoSend:e},n)||t()`):
        // the prompt is the fork draft's text (an empty draft takes it) and goes out through the composer's `co` queue
        // (forkSubmitQueue above), not a turn/start of its own.
        if(args){const forkId=result.thread.id;
          if(currentRef.current===forkId)setDraft(value=>value.trim()?value:args);
          else{const key=draftKey(forkId),stashed=composerDrafts.current.get(key);
            if(!stashed?.text?.trim()){const value={text:args,attachments:stashed?.attachments??[],mentions:stashed?.mentions??[]};composerDrafts.current=saveDraft(composerDrafts.current,key,value);persistComposer(key,value);}}
          forkSubmitQueue.current.submit({},{text:args,onLost:()=>{}},{editorReady:false,storeKey:forkId});
          bumpForkQueue();
          // R2-composer cc43287c9 :47139: after the fork's auto-send the composer takes focus unless the user is typing elsewhere.
          if(currentRef.current===forkId)forkAutoSendFocus(textarea.current);}
      } else {
        switch (id) {
          case "review": setActionDialog({kind:"review", instructions:args}); break;
          case "status": {
            const record={id:crypto.randomUUID(),after:items.at(-1)?.id,session,model:chosen?.displayName||model,effort,efforts:chosen?.supportedReasoningEfforts||null,serviceTier:activeTier?activeTier.name:t("Standard"),permission:effectivePermission,cwd:workdir,usage:state.usage[current],connected:!!boot?.connected,running,operation,account:boot?.account,
              core:{name:coreName(boot?.core),engine:boot?.core?.engine??null,capabilities:boot?.core?.capabilities??null,version:typeof boot?.core?.engineVersion==="string"?boot.core.engineVersion:null,perTokenBilling:coreSupports(boot?.core,"perTokenBilling")},appVersion:clientVersion};
            setLocalCommandRows(value=>({...value,[current]:[...(value[current]||[]),record]}));break;
          }
          case "help": setActionDialog({kind:"help"}); break;
          // R3-composer /copy [N] (composer-copy-reply.mjs): a refusal is a danger toast and keeps the draft; once the copy
          // ran the draft clears, and a failed clipboard write puts '/copy N' back into this session's empty composer.
          case "copy": {
            if (!executeCopyCommand({ args, items, running, node: textarea.current, notice, current, currentRef, setDraft })) return;
            break;
          }
          case "import": setActionDialog({kind:"claude-import"}); break;
          case "recap": void runRecap(current); break;
          // /btw [question]: the side chat, without touching the running turn.
          case "btw": setSideChat({ open: true, pending: args || null }); clearCommand(); break;
          case "clear": if (await clearSession(clearCommand) === false) return; break;
          // 'Resume a session': every session the core keeps, its own CLI's or app's included (source-resume-dialog.jsx).
          case "resume": setActionDialog({ kind: "resume", query: args || "" }); break;
          case "config": setSettings("code"); break;
          case "login": setSettings("account#account"); break;
          case "update": setSettings("cores"); break;
          case "usage": setSettings("usage"); break;
          case "sandbox": setSettings("code#sandbox"); break;
          case "theme": {
            // cc43287c9 r4: auto is system, the localized names count too; no or an unknown argument opens the picker.
            const parsed=parseThemeCommand(args);
            // c4 "extra_lines" → rejectExtraLines: the shared single-line notice; the draft stays.
            // w12c-wiring (w12b-composer §7.3; cc43287c9 M hH0Sho9AXl).
            if(parsed.extraLines)throw new Error(t('/{command} only works on a single line. Remove the extra lines, then send it again.',{command:'theme'}));
            if(parsed.open){setSettings("preferences#theme");break;}
            // c4 :34672-34689 addSuccess('Appearance set to …'): shared-75 Eb addSuccess is addInfo (toastType "info"),
            // which the CDS Toast (shared-19 aV) paints as its neutral variant.
            // W14-code composer-11: xme's three fixed sentences (hULKuNJKmj / 07gdILH1ZU / X519dVnTbz), one per appearance.
            await updatePreferences({theme:parsed.set});notice(parsed.set==='dark'?t('Appearance set to Dark'):parsed.set==='light'?t('Appearance set to Light'):t('Appearance set to System'),{variant:'neutral'});break;
          }
          case "skills": setSettings("customize-skills"); break;
          case "mcp": setSettings("customize-connectors"); break;
          case "plugin": setSettings("customize-plugins"); break;
          case "fast": {
            // /fast <speed>: a tier by name (/fast ultrafast) or standard, when the model lists more than one.
            const word=String(args||"").trim().toLowerCase(), named=word&&word!=="on"&&word!=="off"?(word===STANDARD_SPEED?STANDARD_SPEED:speedTiers.find(tier=>tier.key===word)?.key):null;
            if(word&&!["on","off"].includes(word)&&!named)throw new Error(speedTiers.length>1?t("Use /fast, /fast on, /fast off, or /fast {speeds}.",{speeds:[STANDARD_SPEED,...speedTiers.map(tier=>tier.key)].join(" | ")}):t("Use /fast, /fast on, or /fast off."));
            if(named){if(named===(activeTier?.key??STANDARD_SPEED))notice(t('Speed is already {speed}.',{speed:activeTier?.name??t('Standard')}),{variant:'warning',key:'epitaxy-fast-command-notice'});else await changeSpeed(named).catch(e=>{if(mode==="code"&&toasts)fastModeFailed(e);else throw e;});break;}
            const next=word?word==="on":!fastEnabled;
            // :11310-11322 addWarning(…, {uniqueKey:'epitaxy-fast-command-notice'}).
            if(next===fastEnabled)notice(next?t('Fast mode is already on.'):t('Fast mode is already off.'),{variant:'warning',key:'epitaxy-fast-command-notice'});else await changeFastMode(next).catch(e=>{if(mode==="code"&&toasts)fastModeFailed(e);else throw e;});break; // r6-composer-01: Code's failure is the Pf1IIDTPMM toast, not the reason
          }
          case "model": {
            if(!args){setMenu({kind:"model",anchor:scope().querySelector('.sc-model-trigger')});break;}
            const next=models.find(m=>m.model===args||m.id===args);if(!next)throw new Error(t('“{name}” isn’t an available model.',{name:args}));
            await chooseModel({model:next.model,effort:next.defaultReasoningEffort});break;
          }
          case "effort":
            // W14-code r7c-04: /effort alone is cc43287c9 `e.openComposerMenu("effort")` → c227f4d5e Q6 H
            // `t=e==="effort"&&(p||a<=1)?"model":e … S(e==="effort"&&p)`: with no effort chip of its own (p) or ≤1
            // level the model menu opens (on its Effort submenu when p), the ⌘⇧E path; otherwise the chip's popover.
            if(!args){const effortInModelMenu=!scope().querySelector('.sc-chin .sc-effort-trigger');
              if(effortInModelMenu||efforts.length<=1){const trigger=scope().querySelector('.sc-composer .sc-model-trigger, [data-env-bar-host] .sc-model-trigger')||scope().querySelector('.sc-model-trigger');
                if(trigger&&!trigger.disabled)openMenu("model",trigger,effortInModelMenu?{effortOpen:true}:undefined);break;}
              setMenu({kind:"effort",anchor:scope().querySelector('.sc-chin .sc-effort-trigger'),token:++menuToken.current});break;}
            // 6.28899.6 c5cd1b4dc ii: `/effort ultracode [on|off]` sets the switch (alone it turns it on); a level keeps it.
            {const [word,flag,...extra]=args.split(/\s+/);
            if(word==="ultracode"&&(!flag||flag==="on"||flag==="off")&&!extra.length){
              if(!ultracodeOffered)throw new Error(t('Ultracode isn’t available for this model.'));
              setUltracode(flag!=="off");break;}}
            if(!efforts.some(e=>e.reasoningEffort===args))throw new Error(t('“{name}” isn’t an available effort level.',{name:args}));
            if(currentRef.current){setEffort(args);await chooseModel({effort:args});}else await updatePreferences({effort:args});break;
          case "permissions": setMenu({kind:"permission",anchor:scope().querySelector('.sc-permission')}); break;
          case "plan": {
            // :33830-33880 → vG (planCommandAction): Plan is always in the local Mode menu; hasPlan (rS) is a written
            // plan, and the pane opens (yG) unless it already shows.
            const plan=planCommandAction({arg:args,currentMode:effectivePermission,hasPlan:!!(state.plans[current]?.length||state.planDocs?.[current]),canOpenPane:!!current,paneAlreadyOpen:openPanes.has('plan')});
            if(plan.switchToPlan)bypassMode.select('plan');
            if(plan.openPane)setPanel('plan');
            // :33860-33877 addWarning(…, {uniqueKey:'epitaxy-plan-command-notice'}).
            if(plan.notice)notice(plan.notice==='already_in_plan_no_plan'?t('Already in plan mode. No plan written yet.'):t('Already in plan mode.'),{variant:'warning',key:'epitaxy-plan-command-notice'});
            if(plan.composerText!==null)setDraft(plan.composerText);break;
          }
          case "diff": togglePaneTile("changes"); break;
          // o4 / s4 (cc43287c9 :34338-34343): /tasks opens the list (never closes it); /workflows also expands Finished.
          case "tasks": changeTileView({taskViews:[]});openPaneTile('tasks');break;
          case "workflows": changeTileView({taskViews:[],finishedExpanded:true});openPaneTile('tasks');break;
          // A core with only its own workflow engine (Qwen Code) runs /workflow itself; its run shows in the Tasks pane.
          // A core with its own /workflow command (ZCode) gets that command as typed (its path "command:workflow" row),
          // so the core loads its workflow-design guidance itself.
          case "workflow": if (workflowEngine(runningCore, boot?.config?.workflowEngines) === "agent") { const own = coreWorkflowCommand(commandContext.skills); await (own ? sendFixedTurn(args, [{ type: "skill", name: own.name, path: own.path }]) : sendFixedTurn(agentWorkflowPrompt(args))); clearCommand(); break; }
            setWorkflowLaunch({...parseWorkflowLaunch(args),threadId:current,cwd:workdir,model,effort:coreEffort(effort),permission:effectivePermission,mode,access:workflowAccess({permission:effectivePermission,mode}),after:items.at(-1)?.id});break;
          case "rename":
            if(args){if(!await renameSession(current,args))return;}else setRename(renameDialogFor({id:current,name:session?.name,preview:session?.preview}));break;
          case "add-dir": {
            // W14-code composer-12 (cc43287c9 Bhe /add-dir): a session still starting is refused (OOUarMOyrE), a Home draft
            // without a folder too (Ita7186HvD); a network path is rejected (tvlJWYJNuW); a folder the session already reaches
            // (its own or an added one, or inside them) is addSuccess "Claude can already use {path} in this session."
            // (etAPwDvilh). Refusals are addError toasts.
            if(current?loading:sending){notice(t('This session is still starting. Try again in a moment.'),{variant:'danger'});return;}
            if(!current&&!workdir){notice(t('Choose a folder for this session first.'),{variant:'danger'});return;}
            if(args&&/^(?:[\\/]{2}|[\\/]\?\?[\\/])/.test(args)){notice(t('That’s a network path, so it can’t be added to this session.'),{variant:'danger'});return;}
            const dir=await call('folder',{additional:true,...(args?{path:args,cwd:workdir}:{})});
            if(!dir||sequence!==loadSeq.current)break;
            const reached=[workdir,...additionalFolders].filter(Boolean).some(root=>dir===root||dir.startsWith(root.endsWith('/')?root:`${root}/`));
            if(reached){notice(t('DeepSeek can already use {path} in this session.',{path:dir}),{variant:'neutral'});break;}
            {const next=[...new Set([...additionalFolders,dir])];setAdditionalFolders(next);if(current)await updateSessionMetadata(current,{additionalFolders:next});}break;
          }
          case "export": {
            const full=await readFullHistory(current);
            if(full.truncated||full.unavailable)throw new Error(t('Conversation history is incomplete. Export was not saved.'));
            await call('slash-export',{threadId:current,markdown:transcriptMarkdown(shownThread(full.thread),shownTurns(full.turns))});break;
          }
          case "rewind": {
            const full=await readFullHistory(current);
            if(full.thread.historyMode!=='paginated')throw new Error(t('Rewind is not available for legacy sessions.'));
            // J1: the Rewind picker over the whole retained history; its rows (turnRows) feed the pick's file check.
            if(sequence===loadSeq.current)setActionDialog({kind:'rewind',threadId:current,turns:rewindChoices(shownTurns(full.turns)),rows:turnRows(full.turns)});break;
          }
        }
        clearCommand();
      }
    // :33437-33444 / :33800-33810: a failed command (bad argument, refused action) is a warning toast, not the composer banner.
    // r4-shared-01: /compact and /fork failing are the official addError copy instead, the reason only logged.
    } catch (error) {
      if (id === "compact") return void compactCallFailed(error, sequence === loadSeq.current);
      if (id === "fork") { console.warn("epitaxy: fork failed", cleanErrorReason(error)); if (sequence === loadSeq.current) notice(t(ACTION_ERROR_COPY.fork), { variant: "danger" }); return; }
      if (sequence === loadSeq.current) notice(error.message, {variant:'warning'});
    }
  }
  // r4-shared-01: c6b8adeaf no() `r(formatMessage("Couldn’t start compacting.", j49tT4QevF), {messageForLogging:
  // `${e}_send_failed`})` — every way of starting a compaction (/compact, the context menu, the compact card) that fails.
  function compactCallFailed(error, shown = true) {
    console.warn("epitaxy: compact_send_failed", cleanErrorReason(error));
    if (!shown) return false;
    const text = t("Couldn’t start compacting.");
    if (toasts) toasts.add(text, { variant: "danger" }); else setError(text);
    return false;
  }
  async function readFullHistory(id) {
    const known=state.threads[id]||sessions.find(thread=>thread.id===id),route=historyRoute(known);
    const response=await rpc('thread/read',historyReadParams(id,known));
    const history=await loadThreadHistory(rpc,{threadId:id,thread:response.thread,route});
    return {...history,thread:response.thread};
  }
  // G4 requestRewind (cc43287c9 :35980-36040) → 18.57950.2 ce21b32e2: main's rewind plan first (rewind-actions.cjs: the
  // files a Code-only-capable core would put back, whether the rewind can be held for Undo rewind, side-chat refusals),
  // else the transcript's agent edits on a core that restores files with the conversation. Files to restore, or a rewind
  // that can't be undone → the 'Rewind to this message?' confirm; otherwise the conversation rewinds at once (and the
  // 'Rewound here' marker offers Undo rewind), with a 'Rewinding…' toast if it takes longer than 400ms.
  const rewindExpected = () => ({ connectionId: state.approvalConnectionId, connectionEpoch: state.approvalConnectionEpoch });
  async function rewindPlanFor(threadId, turnId, rows) {
    const plan = await call("rewind-plan", { threadId, beforeTurnId: turnId, expected: rewindExpected() }).catch(() => null);
    const caps = boot?.core?.capabilities, filesCore = caps?.rewindFiles === true || caps?.rewindCodeOnly === true;
    const counted = (plan ? plan.rewindFiles || (plan.codeOff && filesCore) : caps?.rewindFiles === true) ? rewindPreview(rows, turnId) : null;
    const files = Array.isArray(plan?.files) && plan.files.length ? plan.files : null;
    const preview = files ? { filesChanged: files, ...(counted ? { insertions: counted.insertions, deletions: counted.deletions } : {}) } : counted;
    // A core that restores files only together with the conversation (rewindFiles without rewindCodeOnly) does it in one
    // thread/revert, which can't be held: that confirm says 'This can’t be undone.'
    const atomic = !!counted && !files && plan?.rewindFiles === true && plan?.codeOnly !== true;
    return { plan, preview, files, codeOnly: plan?.codeOnly === true && !!files, noUndo: !plan?.undo || atomic, codeOff: plan?.codeOff ?? null };
  }
  function requestRewind(threadId, turnId, text, rows) {
    if (!threadId || !turnId || rewindRunning.current) return;
    rewindRunning.current = true;
    const started = performance.now();
    let pending = null;
    const timer = setTimeout(() => { pending = toasts?.add(t("Rewinding…"), { timeout: Infinity, dedupe: false }) ?? null; }, REWIND_PREVIEW_DELAY_MS);
    void (async () => {
      const { preview, files, codeOnly, noUndo, codeOff } = await rewindPlanFor(threadId, turnId, rows);
      const next = rewindRequestStep({ preview, elapsedMs: performance.now() - started });
      if (next.step === "confirm" || noUndo) {
        clearTimeout(timer); if (pending != null) toasts?.close(pending); pending = null;
        setActionDialog({ kind: "rewind-confirm", threadId, turnId, text, preview: next.step === "confirm" ? next.preview : "none", files, codeOnly, noUndo, codeOff });
        return;
      }
      await rewindConversation(threadId, turnId, text, { restore: "conversation", undoable: true });
    })().finally(() => { clearTimeout(timer); if (pending != null) toasts?.close(pending); rewindRunning.current = false; });
  }
  // An edit of a past message (ce21b32e2 zI resend): 'Rewind and send this edit?', then the rewind (never held: the
  // edit is sent right after it, so it can't be undone) and the edited text sent as the next message.
  function requestEditResend(threadId, turnId, text, rows) {
    if (!threadId || !turnId || rewindRunning.current || !String(text ?? "").trim()) return;
    rewindRunning.current = true;
    void rewindPlanFor(threadId, turnId, rows).then(({ preview, files, codeOff }) => {
      setActionDialog({ kind: "rewind-confirm", threadId, turnId, text, preview: preview ?? "none", files, codeOnly: false, noUndo: true, codeOff, resend: true });
    }).finally(() => { rewindRunning.current = false; });
  }
  // G4 confirmRewind: Code and conversation restores the files and cuts (or holds) the conversation; Conversation only
  // cuts it alone; Code only restores the files alone. A refused or failed code restore keeps the confirm open with the
  // official note (newFiles / sideChat / failed); otherwise it closes once the rewind settles.
  async function confirmRewind(dialog, choice) {
    if (!dialog || rewindRunning.current) return;
    rewindRunning.current = true;
    let outcome = null;
    try {
      outcome = await rewindConversation(dialog.threadId, dialog.turnId, dialog.text, { restore: dialog.preview === "none" && !dialog.files ? "conversation" : choice,
        undoable: !dialog.noUndo && !dialog.resend, expectedFiles: dialog.files, resend: !!dialog.resend });
    } finally {
      rewindRunning.current = false;
      if (outcome?.step === "stay") setActionDialog((value) => value === dialog ? { ...dialog, initialChoice: choice, restoreNote: outcome.restoreNote, tried: outcome.tried ?? "both",
        sideChatNotice: outcome.sideChatNotice ?? null, files: outcome.files ?? dialog.files } : value);
      else setActionDialog((value) => value === dialog ? null : value);
    }
  }
  // ce21b32e2: a rewindable Code prompt's Edit (source-user-actions.jsx) opens the in-place editor (source-user-message-edit.jsx);
  // its Save goes to requestEditResend.
  const CODE_REWIND_EDIT = "code_rewind_edit";
  function withCodeRewindEdit(actions, item) {
    if (mode !== "code" || !current || coworkActions?.onEditMessage || typeof actions?.rewind?.onClick !== "function") return actions;
    return { ...actions, rewind: { ...actions.rewind, edit: () => coworkMessageEdits.start(current, item.id, { entryPoint: CODE_REWIND_EDIT }) } };
  }
  async function reloadRewoundHistory(id, baseline) {
    const full = await readFullHistory(id);
    if (full.truncated || full.unavailable) throw new Error(t('Rewind succeeded, but retained history could not be fully loaded. Reopen the session.'));
    dispatch({ type: 'hydrate', id, thread: await withImportPrefix(id, { ...full.thread, turns: full.turns }), replaceHistory: true, ...baseline });
    setLocalCommandRows((rows) => ({ ...rows, [id]: [] }));
  }
  async function rewindConversation(id, beforeTurnId, text, { restore = "conversation", undoable = false, expectedFiles = null, resend = false } = {}) {
    const sequence=loadSeq.current,baseline={baselineItems:state.items[id],baselineActiveVersion:state.activeVersions?.[id]};
    try {
      const result=await call('slash-rewind',{threadId:id,beforeTurnId,restore,undoable,text,...(Array.isArray(expectedFiles)?{expectedFiles}:{}),expected:rewindExpected()});
      const outcome=rewindConfirmOutcome(result,restore);
      if(outcome.step==='stay')return outcome;
      if(outcome.reload)await reloadRewoundHistory(id,baseline);
      if(outcome.toast&&sequence===loadSeq.current)toasts?.add(outcome.toast,{variant:outcome.variant});
      // Za(e || t): the rewound message goes back into the composer, which takes focus (Ji.current?.scheduleFocus()) once
      // the confirm has closed and released the modal inert.
      // R2-composer cc43287c9 :41729 La: scheduleFocus() + ignoreStrayEnter(), so the Enter that confirmed the rewind can't send it.
      // An edit's resend sends the edited text instead (ce21b32e2 zI "Rewind and send").
      if(outcome.reload&&sequence===loadSeq.current){
        if(resend&&id===current)await sendMessage(text,[],[],{resend:true});
        else{setDraft(text||'');restoredTextFocus({composer:()=>textarea.current,stillCurrent:()=>sequence===loadSeq.current});}
      }
      return outcome;
    } catch (error) {
      // runConversationRewind: 'Can’t rewind to this message.' (HXRzK0tCC9) unless the core said why.
      const message=error?.message||t('Can’t rewind to this message.');
      if(toasts)toasts.add(message,{variant:'danger'});else setError(message);
      return null;
    }
  }
  // c1c1ec7b9 XJ Undo rewind (ce21b32e2 pA undoRewind): main drops the held rewind and the session's turns are shown
  // again; the files stay as they are. $h's copy when it can't (a message went out, the turns are gone, or it failed).
  async function undoRewind(id) {
    if (!id || rewindRunning.current) return;
    rewindRunning.current = true;
    const baseline={baselineItems:state.items[id],baselineActiveVersion:state.activeVersions?.[id]};
    let outcome=null;
    try {
      const result=await call('rewind-undo',{op:'undo',threadId:id,expected:rewindExpected()});
      outcome=result?.outcome??null;
      if(outcome!=='undone')throw new Error(outcome??'');
      await reloadRewoundHistory(id,baseline);
    } catch {
      const message=rewindUndoError(outcome);
      if(toasts)toasts.add(message,{variant:'danger'});else setError(message);
    } finally { rewindRunning.current = false; }
  }
  const usageSnapshotRef = useRef({ key: null, data: null, updatedAt: null });
  const usageIdentityKey = JSON.stringify([boot?.connected, boot?.core?.engine, boot?.account?.account?.type, boot?.account?.account?.email, boot?.account?.account?.planType]);
  useEffect(() => {
    if (!boot?.connected || usageSnapshotRef.current.key !== usageIdentityKey) {
      usageSnapshotRef.current = { key: null, data: null, updatedAt: null };
    }
  }, [boot?.connected, usageIdentityKey]);
  const initialUsageSnapshot = useMemo(() => {
    if (!boot?.connected) return null;
    const cached = usageSnapshotRef.current;
    if (cached.key === usageIdentityKey && cached.data) {
      return { data: planLimits ? { ...cached.data, limits: planLimits } : cached.data, updatedAt: cached.updatedAt };
    }
    if (planLimits) return { data: { account: boot?.account ?? null, limits: planLimits, error: "" }, updatedAt: null };
    return null;
  }, [boot?.connected, boot?.account, usageIdentityKey, planLimits]);
  async function readSessionStatus() {
    if (!boot?.connected) return {error:t("Reconnect to load account usage limits.")};
    const [account, limits] = await Promise.allSettled([rpc("account/read", {refreshToken:false}), rpc("account/rateLimits/read")]);
    return {account:account.status === "fulfilled" ? account.value : null, limits:limits.status === "fulfilled" ? limits.value : null,
      error:[account,limits].filter(result => result.status === "rejected").map(result => result.reason.message).join("\n")};
  }
  async function readAccountUsageDetails({ force = false } = {}) {
    if (!boot?.connected) throw new Error(t("Reconnect to load account usage limits."));
    const isBridge = coreForEngine(boot?.core?.engine).kind !== "native";
    const limitsParams = force && isBridge ? { codeDesktop: { force: true } } : undefined;
    // Fetch account, rate limits, and token usage in parallel (starting local stats fallback as soon as token usage finishes).
    const usagePromise = rpc("account/usage/read", {}).then(
      async (tokenUsage) => {
        let localStats;
        if (!(Array.isArray(tokenUsage?.dailyUsageBuckets) && tokenUsage.dailyUsageBuckets.length) && !tokenUsage?.deepseek && !tokenUsage?.breakdown) {
          try { localStats = await call("stats"); } catch {}
        }
        return { tokenUsage, ...(localStats !== undefined ? { localStats } : {}) };
      },
      async (error) => {
        let localStats;
        try { localStats = await call("stats"); } catch {}
        return { tokenUsageError: error instanceof Error ? error.message : String(error), ...(localStats !== undefined ? { localStats } : {}) };
      },
    );
    const [accountResult, limitsResult, usageResult] = await Promise.all([
      rpc("account/read", { refreshToken: false }).then((value) => ({ ok: true, value }), (reason) => ({ ok: false, reason })),
      rpc("account/rateLimits/read", limitsParams).then((value) => ({ ok: true, value }), (reason) => ({ ok: false, reason })),
      usagePromise,
    ]);
    const error = [accountResult, limitsResult].filter((r) => !r.ok).map((r) => r.reason instanceof Error ? r.reason.message : String(r.reason)).join("\n");
    const data = {
      account: accountResult.ok ? accountResult.value : null,
      limits: limitsResult.ok ? limitsResult.value : null,
      error,
      ...usageResult,
    };
    // Quota is required for this page. A failed RPC must reach SourceUsage's
    // failed-refresh path, rather than replacing its last snapshot with null.
    // A successful empty limits object remains a valid, unavailable snapshot.
    if (data.limits == null) throw new Error(data.error || t("Usage limits are unavailable for this account or connection."));
    setPlanLimits(data.limits);
    // main answers a per-token account's refused limits with codeDesktop.perTokenBilling (account-operations
    // perTokenRefusal, through perTokenUsage). boot.core only learns it on the next connect, so the running core takes it now and the
    // Usage page (usageEmptyText(boot.core)) explains per-token billing instead of "unavailable".
    if (data.limits?.codeDesktop?.perTokenBilling === true)
      setBoot((b) => b?.core && typeof b.core === "object" && b.core.capabilities?.perTokenBilling !== true
        ? { ...b, core: { ...b.core, capabilities: { ...(b.core.capabilities ?? {}), perTokenBilling: true } } } : b);
    usageSnapshotRef.current = { key: usageIdentityKey, data, updatedAt: Date.now() };
    return data;
  }
  // Usage page actions (Codex 0.155.1): redeem an earned usage-limit reset after the page's confirmation, and a
  // workspace member's request to the owner. main.cjs rebuilds both params.
  const usageActions = useMemo(() => ({
    consumeResetCredit: (params) => rpc("account/rateLimitResetCredit/consume", params),
    sendCreditsNudge: (creditType) => rpc("account/sendAddCreditsNudgeEmail", { creditType }),
  }), []);
  // Opening the usage popover refreshes the plan limits (hd md refresh on open), without the reset-credit details.
  const refreshPlanLimits = () => {
    if (!boot?.connected) return;
    rpc("account/rateLimits/read", { excludeResetCreditDetails: true }).then((limits) => { if (limits && typeof limits === "object") setPlanLimits(limits); }, () => {});
  };
  // Plan limits are read once per connection on a core with plan limits, so the composer's usage notice
  // (composerUsageNotice) knows the windows before the first account/rateLimits/updated.
  // P2-17: a core that says it bills per token is asked once per connection all the same. The OpenCode bridge only learns
  // of plan quotas when it is asked, and reports the capability once (initialize), so each side waited for the other. An
  // answer with real limit buckets turns perTokenBilling off for the running core; any other answer changes nothing.
  const quotaProbed = useRef(false);
  useEffect(() => {
    if (!boot?.connected) { quotaProbed.current = false; return; }
    if (!coreSupports(boot?.core, "perTokenBilling")) { refreshPlanLimits(); return; }
    if (quotaProbed.current) return;
    quotaProbed.current = true;
    rpc("account/rateLimits/read", { excludeResetCreditDetails: true }).then((limits) => {
      if (!limits?.rateLimitsByLimitId || typeof limits.rateLimitsByLimitId !== "object" || Object.keys(limits.rateLimitsByLimitId).length === 0) return;
      setPlanLimits(limits);
      setBoot((b) => b?.connected && b.core && typeof b.core === "object" ? { ...b, core: { ...b.core, capabilities: { ...(b.core.capabilities ?? {}), perTokenBilling: false } } } : b);
    }, () => {});
  }, [boot?.connected, boot?.core]);
  // Codex's startup hook review (startup_hooks_review.rs 'Hooks need review'): once per connection and folder, a notice
  // when hooks there are new or changed since they were trusted, so they don't silently stop running. 'Review hooks'
  // opens Customize › Hooks.
  const [hooksReview, setHooksReview] = useState(null);
  const hooksChecked = useRef(new Set());
  const hooksFolder = workdir || cwd || "";
  useEffect(() => {
    if (!boot?.connected || coreForEngine(boot?.core?.engine).kind !== "native" || !coreSupports(boot?.core, "hooksList")) { setHooksReview(null); return; }
    const key = `${boot?.core?.engine ?? ""}:${hooksFolder}`;
    if (hooksChecked.current.has(key)) return;
    hooksChecked.current.add(key);
    let live = true;
    call("customize", { operation: "hooks", cwd: hooksFolder || undefined })
      .then((result) => { if (live) { const count = hooksView(result, hooksFolder || null).needsReview; setHooksReview(count > 0 ? { folder: hooksFolder, count } : null); } }, () => {});
    return () => { live = false; };
  }, [boot?.connected, boot?.core, hooksFolder]);
  useEffect(() => { if (!boot?.connected) hooksChecked.current.clear(); }, [boot?.connected]);
  const hooksNotice = hooksReview && hooksReview.folder === hooksFolder
    ? { kind: "hooksReview", level: "info", summary: hooksReviewSummary(hooksReview.count), details: t("Until you trust them, {core} skips them.", { core: coreName(boot?.core) }),
      actions: [{ label: t("Review hooks"), run: () => setSettings("customize-hooks") }], onDismiss: () => setHooksReview(null) } : null;
  // A window that resets is read again a few seconds later, so the band does not stay on "Resetting…" (a reached
  // limit) or a reset time already past (approaching) until the next turn or the usage popover.
  useEffect(() => {
    if (!boot?.connected || !planLimits || coreSupports(boot?.core, "perTokenBilling")) return undefined;
    const resetAt = nextUsageResetAt(planLimits);
    if (resetAt === null) return undefined;
    const timer = setTimeout(refreshPlanLimits, Math.min(Math.max(0, resetAt - Date.now()) + 5000, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [planLimits, boot?.connected, boot?.core]);
  // Whose limits the composer band shows: a dismissed approaching notice holds for that core and account only.
  const usageDismissalOrg = boot?.core?.engine ? [boot.core.engine, boot?.account?.account?.email || boot?.account?.account?.id || ""].join(":") : undefined;
  const usageNotice = useMemo(() => {
    const notice = planLimits && !coreSupports(boot?.core, "perTokenBilling") ? composerUsageNotice(planLimits, { core: coreName(boot?.core), locale: getLocale() }) : null;
    return notice ? { ...notice, dismissalOrg: usageDismissalOrg } : null;
  }, [planLimits, boot?.core, usageDismissalOrg]);
  // w12c-wiring (w12b-usage-notices §3; c227f4d5e NI case "request-extra-usage"): a workspace member's limit has the
  // band's request CTA, "Request usage credits" (3gNFS1DF0J) while it is open (busy while sending), "Request sent to admin"
  // (n8OjslQAdc, `disabled:!0`) once Codex took it (account/sendAddCreditsNudgeEmail sent / cooldown_active); a failed
  // request is fe's addError (5iDKTQDvkY). Other reached limits keep the host's View usage (NI has no Codex counterpart).
  const [usageNudge, setUsageNudge] = useState(null);
  const usageNudgeState = usageNotice?.nudge && usageNudge?.key === usageNotice.dismissKey ? usageNudge.state : null;
  const usageNoticeActions = !usageNotice ? [] : !usageNotice.nudge ? [{ label: t("View usage"), run: () => setSettings("usage") }]
    : usageNudgeState === "sent" ? [{ label: t("Request sent to admin"), disabled: true, run: () => {} }]
    : [{ label: t("Request usage credits"), busy: usageNudgeState === "busy", run: () => {
      const key = usageNotice.dismissKey, failed = () => {
        setUsageNudge((value) => value?.key === key ? null : value);
        const message = t("There was an error submitting your request. Try again later.");
        if (toasts) toasts.add(message, { variant: "danger" }); else setError(message);
      };
      setUsageNudge({ key, state: "busy" });
      rpc("account/sendAddCreditsNudgeEmail", { creditType: usageNotice.nudge }).then((value) => {
        if (["sent", "cooldown_active"].includes(value?.status)) setUsageNudge((current) => current?.key === key ? { key, state: "sent" } : current);
        else failed();
      }, failed);
    } }];
  // Codex's backend banner from the same usage read (rateLimitUpsell; tui backend_banners.rs): the backend's own title,
  // description and remedies, plus its fallback for a blocked model, which Codex switches to and back from once
  // ordinary usage is allowed again (chatwidget/backend_banners.rs, luna_reserve_return.rs). Here the switch is one
  // click, and the return is automatic only for a switch made from this banner.
  const upsell = useMemo(() => planLimits && !coreSupports(boot?.core, "perTokenBilling")
    ? backendBanner(planLimits.rateLimitUpsell, { accountId: planLimits.accountId, planType: planLimits.rateLimits?.planType }) : null, [planLimits, boot?.core]);
  const upsellFallback = bannerFallbackModel(upsell, model, models);
  const upsellSwitch = useRef(null);
  useEffect(() => {
    const made = upsellSwitch.current;
    if (!made || planLimits?.ordinaryUsageAllowed !== true) return;
    upsellSwitch.current = null;
    if (model === made.to) updatePreferences({ model: made.from, ...(made.effort ? { effort: made.effort } : {}) });
  }, [planLimits?.ordinaryUsageAllowed, model]);
  const upsellNotice = upsell ? {
    kind: "upsell", level: "info", summary: upsell.title, details: upsell.description || null,
    dismissKey: `upsell:${upsell.type}:${upsell.title}`, dismissible: upsell.dismissible,
    actions: [
      ...(upsellFallback ? [{ label: t("Switch to {model}", { model: upsellFallback.displayName || upsellFallback.model }), run: () => {
        upsellSwitch.current = { from: model, effort, to: upsellFallback.model };
        updatePreferences({ model: upsellFallback.model, effort: upsellFallback.defaultReasoningEffort });
      } }] : []),
      ...upsell.actions.map((action) => ({ label: action.label, run: () => {
        if (action.kind === "url") call("external", { url: action.url }).catch(actionFailed("open-link"));
        else if (action.kind === "reset") setSettings("usage");
        else if (action.kind === "nudge") rpc("account/sendAddCreditsNudgeEmail", { creditType: action.creditType }).then((value) => {
          const ok = ["sent", "cooldown_active"].includes(value?.status);
          const message = action.creditType === "credits"
            ? (ok ? t("Workspace owner notified.") : t("Couldn’t notify your workspace owner. Try again."))
            : (ok ? t("Limit increase requested.") : t("Couldn’t request a limit increase. Try again."));
          if (toasts) toasts.add(message, { variant: ok ? "neutral" : "danger" }); else if (!ok) setError(message);
        }, (error) => setError(error.message));
      } })),
    ],
  } : null;
  // ChatGPT workspace headlines on Codex (account/workspaceMessages/read, every 5 minutes like tui workspace_messages.rs):
  // the newest headline as a notice, dismissed per messageId. A disabled feature or a refused read shows nothing.
  const [workspaceHeadline, setWorkspaceHeadline] = useState(null);
  const chatgptAccount = boot?.account?.account?.type === "chatgpt" && coreForEngine(boot?.core?.engine).id === "codex";
  useEffect(() => {
    if (!boot?.connected || !chatgptAccount) { setWorkspaceHeadline(null); return undefined; }
    let live = true;
    const read = () => rpc("account/workspaceMessages/read", {}).then((value) => {
      if (!live) return;
      const headlines = value?.featureEnabled === false ? [] : (Array.isArray(value?.messages) ? value.messages : [])
        .filter((message) => message?.messageType === "headline" && typeof message.messageBody === "string" && message.messageBody.trim() && typeof message.messageId === "string");
      headlines.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
      setWorkspaceHeadline(headlines[0] ?? null);
    }, () => { if (live) setWorkspaceHeadline(null); });
    void read();
    const timer = setInterval(read, 5 * 60 * 1000);
    return () => { live = false; clearInterval(timer); };
  }, [boot?.connected, chatgptAccount]);
  const [headlineDismissals, setHeadlineDismissals] = useState(() => { try { return JSON.parse(globalThis.localStorage?.getItem("code-desktop.workspaceHeadlineDismissed") || "[]") || []; } catch { return []; } });
  // W14-code r6 sleep lane: the session view's scope store the bands write their tail notices to (c227f4d5e pY) and the
  // transcript tail reads (uY); the bands mount with the notice stack (renderSessionNotices).
  const bandsScope = useSessionBandsScopeStore();
  // cf74bc599 vA's `inTranscript: Xr(i, _)` (the unified renderer's tail rows show).
  const bandsInTranscript = mode === "code" && !!current && codeTranscriptRendererOn(current);
  const saveBandSettings = (patch) => call("settings", patch).catch(actionFailed("save-preference"));
  const sendBandContinue = (text) => sendFixedTurn(text, [], { queueWhileRunning: true });
  // The bands' notice memo (sleep-band.mjs wO / dO) keys on focusComposer and its layout effect writes the notice into
  // bandsScope, which App reads (tailNotice): an inline arrow re-created the notice on every render and looped (React #185).
  const focusBandComposer = useCallback(() => textarea.current?.focus(), []);
  const tailNotice = useTailSessionNotice(bandsScope);
  // r6 sleep review fix (只改 Code 模式): only Code has cc43287c9 Ide's notice region and rI's slots; Chat / Cowork keep
  // their stack's own order and its CdsBanner bands (the sink the bands' inline fallback fills, source-sleep-notice.jsx).
  // W14-code r7 notices (r7c-02 / sh7-04 / gates-r7-01, E81): Ide mounts that region only under __gb__100087145, which is
  // not in the desktop's Uon (off on the 3P desktop): Code then has no region and its bands draw inline (c227f4d5e oL).
  // local_code_notice_region (host-growthbook.mjs, closed) is the rollback switch to the round-6 region.
  const codeNoticeSlots = mode === "code" && (hostGrowthBookFlag("__gb__100087145") || hostGrowthBookFlag("local_code_notice_region"));
  // W14-code r7 sh7-03 (E84): the auto-review denial's Approve once asks in the CDS confirmation dialog (shared-frame ab,
  // source-dialog.jsx SourceConfirmationDialog), not window.confirm: {review, pending} while it is open.
  const [approveOncePrompt, setApproveOncePrompt] = useState(null);
  const confirmApproveOnce = () => {
    const prompt = approveOncePrompt;
    if (!prompt || prompt.pending || !approveDeniedOnce) return;
    setApproveOncePrompt({ ...prompt, pending: true });
    Promise.resolve(approveDeniedOnce(prompt.review)).catch(actionFailed("approve-once")).finally(() => setApproveOncePrompt(null));
  };
  const inlineBandSink = useInlineBandSink();
  const inlineBandNotices = useInlineBandNotices(inlineBandSink);
  const headlineNotice = workspaceHeadline && !headlineDismissals.includes(workspaceHeadline.messageId) ? {
    kind: "workspaceHeadline", level: "info", summary: workspaceHeadline.messageBody.trim(), details: null, dismissKey: `headline:${workspaceHeadline.messageId}`,
    onDismiss: () => setHeadlineDismissals((all) => { const next = [...all, workspaceHeadline.messageId].slice(-50); try { globalThis.localStorage?.setItem("code-desktop.workspaceHeadlineDismissed", JSON.stringify(next)); } catch {} return next; }),
  } : null;
  // Codex holding a request for extra safety checks (state.safetyBuffering; tui chatwidget/safety_buffering.rs): say
  // why the spinner waits, and offer its faster model, which stops this turn and sends the same message with it.
  const buffering = current ? state.safetyBuffering?.[current] : null;
  const fasterModel = buffering?.fasterModel ? models.find((entry) => entry.model === buffering.fasterModel) : null;
  const bufferingNotice = buffering && running ? {
    kind: "safetyBuffering", level: "info", summary: t("Giving this request a little extra thought"),
    details: buffering.fasterModel ? t("If you’d rather not wait, retry with a faster model. It may be less capable of handling complex requests.")
      : t("No action is required. {core} will keep waiting, and this notice closes when the response is ready.", { core: coreName(boot?.core) }),
    dismissKey: `safety:${current}:${buffering.turnId ?? ""}`,
    actions: [
      ...(buffering.fasterModel ? [{ label: t("Retry with {model}", { model: fasterModel?.displayName || buffering.fasterModel }), run: () => void retryWithModel(buffering.fasterModel) }] : []),
      { label: t("Learn more"), run: () => call("external", { url: "https://help.openai.com/en/articles/20001326" }).catch(actionFailed("open-link")) },
    ],
  } : null;
  // Codex's model upgrade (Model.upgradeInfo {model, upgradeCopy, modelLink, retirementAt}; tui startup_prompts.rs
  // migration prompt): the saved model has a successor and maybe a retirement date. Dismissed per model, remembered.
  const [upgradeDismissals, setUpgradeDismissals] = useState(() => { try { return JSON.parse(globalThis.localStorage?.getItem("code-desktop.modelUpgradeDismissed") || "{}") || {}; } catch { return {}; } });
  const savedModel = models.find((entry) => entry.model === model);
  const upgradeInfo = savedModel?.upgradeInfo && typeof savedModel.upgradeInfo.model === "string" && savedModel.upgradeInfo.model !== model ? savedModel.upgradeInfo : null;
  const upgradeTarget = upgradeInfo ? models.find((entry) => entry.model === upgradeInfo.model) : null;
  const upgradeKey = upgradeInfo ? `${model}>${upgradeInfo.model}` : null;
  const upgradeNotice = upgradeInfo && current && !upgradeDismissals[upgradeKey] ? {
    kind: "modelUpgrade", level: Number.isFinite(upgradeInfo.retirementAt) ? "warning" : "info",
    summary: upgradeInfo.upgradeCopy || t("A newer model is available: {model}", { model: upgradeTarget?.displayName || upgradeInfo.model }),
    details: Number.isFinite(upgradeInfo.retirementAt)
      ? t("{model} retires on {date}.", { model: savedModel.displayName || model, date: new Date(upgradeInfo.retirementAt * 1000).toLocaleDateString(getLocale(), { year: "numeric", month: "long", day: "numeric" }) }) : null,
    dismissKey: `upgrade:${upgradeKey}`,
    onDismiss: () => setUpgradeDismissals((all) => { const next = { ...all, [upgradeKey]: true }; try { globalThis.localStorage?.setItem("code-desktop.modelUpgradeDismissed", JSON.stringify(next)); } catch {} return next; }),
    actions: [
      ...(upgradeTarget ? [{ label: t("Try {model}", { model: upgradeTarget.displayName || upgradeTarget.model }), run: () => updatePreferences({ model: upgradeTarget.model, effort: upgradeTarget.defaultReasoningEffort }) }] : []),
      ...(typeof upgradeInfo.modelLink === "string" && /^https:\/\//.test(upgradeInfo.modelLink) ? [{ label: t("Learn more"), run: () => call("external", { url: upgradeInfo.modelLink }).catch(actionFailed("open-link")) }] : []),
    ],
  } : null;
  // A turn that failed on a usage limit re-reads the limits, so the backend's banner (and its fallback) appears.
  const usageFailure = current ? Object.values(state.turnErrors?.[current] ?? {}).some((error) => /usageLimitExceeded/i.test(JSON.stringify(error?.codexErrorInfo ?? error?.error?.codexErrorInfo ?? ""))) : false;
  useEffect(() => { if (usageFailure && !coreSupports(boot?.core, "perTokenBilling")) refreshPlanLimits(); }, [usageFailure, current]);
  // Opening a session on a core with goals reads its goal once (a goal set from the CLI or before a restart).
  useEffect(() => {
    if (!nativeGoals || !current || loading) return undefined;
    let live = true;
    const threadId = current;
    rpc("thread/goal/get", { threadId }).then((result) => {
      if (live && result?.goal && typeof result.goal.objective === "string") dispatch({ event: { method: "thread/goal/updated", params: { threadId, turnId: null, goal: result.goal } } });
    }, () => {});
    return () => { live = false; };
  }, [nativeGoals, current, loading]);
  // W14-code r4 shell fr4-12a (E95): the goal is the session rail's Goal card (cf74bc599 Gj / vM); the host strip and its
  // Pause / Resume / Clear are gone (the /goal pause | resume | clear commands remain the core's). Edit goal is TN's AA: the
  // card's `/goal ${editText}` goes into an empty composer, a draft there blocks it with a warning toast (mxTxGYdPXq), and
  // a keyboard press also ignores the stray Enter (cc43287c9 Rte).
  const editGoal = nativeGoals ? (editText, keyboard) => {
    if (draft.trim()) { codeWarning(t("Can’t edit the goal while the message box has a draft. You can send or clear it first.")); return; }
    setDraft(`/goal ${editText}`);
    goalEditFocus({ composer: () => textarea.current, event: { detail: keyboard ? 0 : 1 } });
  } : undefined;
  // A goal answer for a thread that isn't loaded may come without its thread/goal/updated|cleared notification.
  function applyGoalResult(threadId, method, result) {
    if (method === "thread/goal/clear") dispatch({ event: { method: "thread/goal/cleared", params: { threadId } } });
    else if (method === "thread/goal/set" && result?.goal && typeof result.goal.objective === "string")
      dispatch({ event: { method: "thread/goal/updated", params: { threadId, turnId: null, goal: result.goal } } });
  }
  // Codex disabled a project's .codex settings until the folder is trusted (configWarning): trust it like the TUI's
  // onboarding does (main.cjs codex-trust-project), then reconnect so the core loads them.
  const [trustingProject, setTrustingProject] = useState(false);
  // A bridge core's folder trust (capabilities.workspaceTrust: Gemini, Kimi) from a session's 'until you trust the folder'
  // notice: the agent's own trust rule is written and its idle sessions restart to load the folder's files.
  const [trustedFolders, setTrustedFolders] = useState(() => new Set());
  // W14-code r6 sh6-04: both trusts answer whether the trust was saved (c516e93ca v keeps its dialog open until
  // `await I(N.cwd, N.remote)` resolves and leaves it open after the catch's addError), so the dialog closes on true only.
  async function trustBridgeFolder(folder) {
    try {
      await call("customize", { operation: "mcp-trust", cwd: folder });
      setTrustedFolders((all) => new Set(all).add(folder));
      // W14-code r4-shared-04 (E95): 3.6556.2 trusts a folder only in c165c93f1's pre-session dialog ("Trust this
      // workspace?" CFLhTeXdtP) and says nothing after it; en-US has no "Folder trusted", so the trust is silent.
      return true;
    } catch (error) {
      // W14-code r5-shared-07: c516e93ca v's catch `L("Trust settings couldn’t be saved. You can try again." (skoSLd5vgp),
      // {…messageForLogging: "Epitaxy trust gate: saveTrust failed"})`: addError in Code, the reason only in the log.
      if (mode === "code" && toasts) { console.warn("Epitaxy trust gate: saveTrust failed", error); codeDanger(t("Trust settings couldn’t be saved. You can try again.")); }
      else if (toasts) toasts.add(error.message, { variant: "warning" }); else setError(error.message);
      return false;
    }
  }
  const canTrustProject = !!boot?.connected && coreForEngine(boot?.core?.engine).id === "codex" && !coreSupports(boot?.core, "permissionHints");
  async function trustProject() {
    if (trustingProject) return false;
    setTrustingProject(true);
    try {
      await call("codex-trust-project", { cwd: workdir });
      // r4-shared-04: no toast (c165c93f1 accepts silently); the reconnect that loads the settings stays.
      await reconnect();
      return true;
    } catch (error) {
      // W14-code r5-shared-07: the same c516e93ca addError as trustBridgeFolder in Code; the reason only in the log.
      if (mode === "code" && toasts) { console.warn("Epitaxy trust gate: saveTrust failed", error); codeDanger(t("Trust settings couldn’t be saved. You can try again.")); }
      else setError(error.message);
      return false;
    }
    finally { setTrustingProject(false); }
  }
  // The account's plan (account/read) names the popover header, as on the Usage page; else the bucket's planType.
  const planUsage = useMemo(() => planLimits ? planUsageSummary(planLimits, { core: coreName(boot?.core), account: boot?.account }) : null, [planLimits, boot?.core, boot?.account]);
  // Mode menu with the Bypass opt-in off: the core's requirements decide between the 'Enable' row and a managed
  // 'Disabled by your organization' row (the opt-in itself is still validated in main on every request).
  const [bypassRequirements, setBypassRequirements] = useState(null);
  const permissionMenuToken = menu?.kind === "permission" ? menu.token : null;
  useEffect(() => {
    if (permissionMenuToken === null || boot?.config?.allowBypassPermissions === true || !boot?.connected) return;
    let live = true;
    rpc("configRequirements/read").then((value) => { if (live) setBypassRequirements(requirementsBypass(value)); }, () => { if (live) setBypassRequirements(null); });
    return () => { live = false; };
  }, [permissionMenuToken]);
  const usageMenuToken = menu?.kind === "usage" ? menu.token : null;
  useEffect(() => { if (usageMenuToken !== null) refreshPlanLimits(); }, [usageMenuToken]);
  function updateSidebarPreferences(next) {
    setSidebarPreferences(next);
    call("settings", { sidebarPreferences: next }).catch(actionFailed("save-preference"));
  }
  function applySidebarState(result) {
    if (result.revision < sidebarRevision.current) return;
    sidebarRevision.current = result.revision;
    setSessionMetadata(result.sessionMetadata);
    setCustomGroups(result.customGroups);
    if (Array.isArray(result.sidebarSections)) setSidebarSections(result.sidebarSections);
    if (Object.hasOwn(result, "codexPinnedSectionId")) setCodexPinnedSection(result.codexPinnedSectionId ?? null);
    setSidebarPreferences(result.sidebarPreferences);
    if (Array.isArray(result.pinnedOrder)) setPinnedOrder(result.pinnedOrder);
    if (Array.isArray(result.projectOrder)) setProjectOrder(result.projectOrder);
  }
  // automatic: a turn finishing elsewhere marks its row unread; main.cjs skips it while any window shows the session.
  async function updateSessionMetadata(id, patch, { automatic = false } = {}) {
    if (typeof id === "string" && id.startsWith("cloud:")) return;
    applySidebarState(await call("sidebar-state", { operation: "metadata", id, patch, ...(automatic ? { automatic: true } : {}) }));
  }
  // The session's own worktree before archive / delete (main worktree-status): null when it has none or another session
  // shares it; false when the 'Archive/Delete session with uncommitted changes?' confirm (shared-19 mK/yK → SK) was
  // cancelled. The confirm waits in a queue (cK) so every dirty session of a bulk action is asked in turn, and the
  // action goes on once it is accepted. A delete whose check failed asks with the
  // "Couldn’t check…" copy (hK deadline → unknown); an archive goes ahead (mK: only dirty asks) but keeps the worktree
  // it could not read. The single-session Delete checks inside its own confirm (SourceSessionDeleteDialog, IK).
  // R3-sidebar2 (sidebar-15): a bulk delete (payload.bulk, 2.42304.0 c6b8adeaf de → shared-19 _Y `bulk`: ask "dirty")
  // asks only for dirty worktrees, like an archive; one it could not read is kept, not asked about.
  // R4i-sidebar SI2 / 复核修复: the decision (worktreeDisposalPlan) and the gate are sidebar-bulk-model
  // sessionWorktreeGate / worktreeGatedAction, with call and the queue push injected (tests/sidebar-bulk-flow).
  const worktreeGateHost = { call, enqueue: (entry) => new Promise((resolve) => setWorktreeQueue((queue) => [...queue, { ...entry, resolve }])) };
  function sessionWorktree(action, target, payload) {
    return sessionWorktreeGate(action, target, payload, worktreeGateHost);
  }
  // yK resolve + cK shift: answer the head of the queue; the next confirm counts a press only after 500 ms (SK d.current).
  function settleWorktreeConfirm(entry, accepted) {
    setWorktreeQueue((queue) => {
      const settled = settleWorktreeQueue(queue, entry);
      if (settled.advanced) worktreeQueueAdvanced.current = Date.now();
      return settled.queue;
    });
    entry.resolve(accepted);
  }
  // W14-code r2 fr2-01 / r2-shared-01: 3.6556.2 c48ea26ad X before an archive / delete. With the detach bridge
  // (`s?.detachFromParent`: the /btw children a connected core keeps) and a family that asks (Y), shared-20 FA asks
  // first (askNestedFamily; a single Code delete asks it instead of its "Delete session?" confirm, requestSessionDelete,
  // and hands the answer on as payload.nestedAnswer); null calls the action off. 复核修复: X confirms before anything
  // moves — "only" awaits K (the delete confirm / the archive's worktree confirm) and only then detaches
  // (`let m=await K(e.id,i,t);if(!m)return null;let h=p();…Promise.allSettled(h.map(e=>o(e)))`), and "all" settles
  // every member's confirm (He / Be: K for each, in q's order) before any member goes. So the gate answers false
  // (called off), "go", or a `proceed()` the action runs after its own confirm: "all" takes the confirmed members
  // (each with its checked worktree); "only" re-reads the family (`let h=p()`) and moves the detachable children to
  // the top level (btw-session 'detach', the lineageDetached the sidebar applies). A failed move keeps the moved ones
  // moved and calls the action off with the original error (3A4UmmpZB2 / d8suG8Ad49). proceed answers false then.
  async function askNestedFamily(action, target) {
    if (!boot?.connected || boot?.core?.capabilities?.btwChildSessions !== true) return undefined;
    const family = nestedSessionFamily(target.id, action, { sessions, metadata: sessionMetadata, isWorking: (id) => !!state.active[id] });
    if (!nestedFamilyAsks(family, action)) return undefined;
    nestedFamilyProbes.current.delete(target.id);
    // W14-code r3 fr3-03: c48ea26ad X `checkAll: i === "delete" ? () => (d = g(q(e, i))).done : void 0` (q: the nested
    // sessions, then the session itself).
    const checkAll = action === "delete" ? () => {
      const probe = familyWorktreeProbe([...family.nested, target.id], call);
      nestedFamilyProbes.current.set(target.id, probe);
      return probe.done;
    } : undefined;
    return askNestedSessions({ action, sessionTitle: target.name || undefined, nestedCount: family.nested.length,
      boundCount: family.boundCount, workingCount: family.workingCount, checkAll });
  }
  async function nestedSessionsGate(action, target, payload) {
    if (payload.nestedSettled) return "go";
    const answer = "nestedAnswer" in payload ? payload.nestedAnswer : await askNestedFamily(action, target);
    if (answer === null) return false;
    if (answer === undefined) return "go";
    // The family as of now (the latest render's lists, nestedFamilyHost), as X's p() reads the store again after K.
    const familyNow = () => { const host = nestedFamilyHost.current; return nestedSessionFamily(target.id, action, { sessions: host.sessions, metadata: host.metadata, isWorking: (id) => !!host.active?.[id] }); };
    if (answer === "all") {
      const confirmed = [], probes = nestedFamilyProbes.current.get(target.id);
      nestedFamilyProbes.current.delete(target.id);
      // W14-code r5 R5DC-06: c48ea26ad Be (delete only) — each member's K asks only about uncommitted changes; the members
      // (the session included, q's last) whose worktree could not be read are gathered into one yY "Couldn’t check…"
      // confirm over their titles (`G(i, W(id))`: the title, else "A session") and the family size (`a.length`); a cancel
      // calls the whole delete off (`if (!(await ne(e, a.length, r))) return null`), an accept keeps those worktrees.
      const merge = action === "delete", unknown = [];
      const check = async (member, probed) => {
        if (!merge) return sessionWorktree(action, member, probed ? { probed } : {});
        const status = await Promise.resolve(probed ?? call("worktree-status", { threadId: member.id })).catch(() => null);
        if (familyUnknownRead(status)) unknown.push(member);
        return sessionWorktree(action, member, { probed: Promise.resolve(status), mergeUnknown: true });
      };
      const members = familyNow().nested;
      for (const id of members) {
        const member = nestedFamilyHost.current.sessions.find((entry) => entry.id === id);
        if (!member || (action === "archive" && sessionArchived(member))) continue;
        // Be `m = l ?? g(p)`: a member checkAll read is confirmed on that read.
        const probed = action === "delete" ? probes?.statusFor(id) : undefined;
        const worktree = await check(member, probed);
        if (worktree === false) return false;
        confirmed.push([member, worktree]);
      }
      const targetWorktree = merge ? await check(target, payload.probed) : undefined;
      if (targetWorktree === false) return false;
      if (unknown.length && !await confirmCouldntCheck(unknown.map((member) => member.name?.trim() || t("A session")), members.length + 1)) return false;
      const proceed = async () => {
        for (const [member, worktree] of confirmed)
          if (await sessionAction(action, member, { nestedSettled: true, keepView: true, worktreeChecked: true, worktree }) === false) return false;
        return true;
      };
      // The session's own read, already confirmed above: the delete's worktree gate takes it as checked.
      if (merge) proceed.worktree = targetWorktree;
      return proceed;
    }
    // X: an archive whose family has nothing to move goes on as if nothing was asked (`p().length===0` → U(e)).
    if (action === "archive" && familyNow().detachable.length === 0) return "go";
    return async () => {
      const detachable = familyNow().detachable;
      if (detachable.length === 0) return true;
      const expected = { connectionId: state.approvalConnectionId, connectionEpoch: state.approvalConnectionEpoch };
      const results = await Promise.allSettled(detachable.map((id) => call("btw-session", { op: "detach", sessionId: id, expected })
        .then((result) => { if (result?.status === "disabled") throw new Error(result.reason); return result; })));
      const moved = results.flatMap((result, index) => result.status === "fulfilled" && result.value?.sessionMetadata ? [[detachable[index], result.value.sessionMetadata]] : []);
      if (moved.length) setSessionMetadata((value) => ({ ...value, ...Object.fromEntries(moved) }));
      const failed = results.filter((result) => result.status === "rejected").length;
      if (failed > 0) {
        // fr8-05: c48ea26ad X 3A4UmmpZB2 / d8suG8Ad49 (plural ICU), formatted with intl.
        const message = createStartIntl().formatMessage(action === "delete" ? nestedMoveFailedMessages.deleteFailed : nestedMoveFailedMessages.archiveFailed, { count: failed });
        if (toasts) toasts.add(message, { variant: "danger" }); else setError(message);
        return false;
      }
      return true;
    };
  }
  // c48ea26ad X for a single Code delete: the nested question comes first. W14-code r4 fr4-05 (c48ea26ad Ze c:
  // `!c.asked && !s && !(await m({…}))` — the "Delete session?" confirm `m` opens only when X asked nothing): once the
  // nested question was answered, the delete goes on with that answer and no "Delete session?" (K's x(e,"delete") is
  // shared-46 jD `ask: "dirty"`, so the session and, for "Delete all", each member, are asked again only when their
  // worktree has uncommitted changes or could not be read — sidebar-bulk-model sessionWorktreeGate; "Delete all" hands
  // the session its checkAll read, Be's `m = l ?? g(p)`). Otherwise the "Delete session?" confirm runs it.
  async function requestSessionDelete(target) {
    const answer = await askNestedFamily("delete", target), step = singleDeleteStep(answer);
    if (step === "cancel") return;
    if (step === "delete") {
      const probed = answer === "all" ? nestedFamilyProbes.current.get(target.id)?.statusFor(target.id) : undefined;
      await sessionAction("delete", target, { nestedAnswer: answer, ...(probed ? { probed } : {}) }).catch(actionFailed("delete"));
      return;
    }
    deleteNestedAnswer.current = { id: target.id, answer };
    setConfirmDelete(target);
  }
  sessionActionRef.current = sessionAction;
  // W14-code r2 closeout-2 (fr2-09): what c6aeda0b7 k / A / O read (the sessions, their start environment, running,
  // pinned) and the session delete it runs (here sessionAction's own delete, with its nested / worktree confirms).
  environmentDeleteHost.current = {
    readTargets: (id) => environmentDeleteTargets(id, { sessions, sessionMetadata, pinnedIds: pinnedOrder,
      isRunning: (sessionId) => !!state.active[sessionId] || operationPending(state.operations?.[sessionId]) }),
    deleteSession: (target) => sessionAction("delete", target, {}),
    removeEnvironment: (id) => savedEnvironments.run({ op: 'delete', id }),
    environmentExists: (id) => savedEnvironments.environments.some((row) => row.id === id),
    toast: (message, variant, options = {}) => { if (toasts) toasts.add(message, { variant, ...options }); else if (variant === "danger") setError(message); },
  };
  // W14-code r5 fr5-05: shared-22 QI — `variant: "warning"`, title 97BfxO8deN "{count, plural, one {Session} other {# sessions}}
  // archived with uncommitted changes", description XtKbRXFQoE (one worktree each here, so never +OCoLbFBSb's folder list)
  // and the action JdaR4uyvoG "{count, plural, one {Unarchive} other {Unarchive all}}", which unarchives the listed sessions
  // still archived. A later one while the toast is open joins its list (XI: the open toast is replaced).
  // W14-code r5 复核 (fr5-05 补做): QI's action runs shared-22 d — `Al(e,8,async e=>vi(e)?(await t.unarchive(e,
  // {skipListInvalidate:!0}),!0):!1)` (Al = mapConcurrent), then addSuccess `ha.bulkRestored` ("Unarchived {count, plural,
  // …}", ONUBGyrHFE) `{timeout:3e3}` for the restored count, `u(e.filter((e,t)=>Ai(n[t])))` re-lists the ones that failed
  // (the warning comes back for them) and `c(n, ha.bulkRestoreFailed …)` reports the failures (1kRanlGAB8). Each unarchive
  // is silent (no per-session "Session unarchived." toast).
  async function unarchiveKeptDirty(ids) {
    const rows = ids.map((id) => sessionsRef.current.find((thread) => thread.id === id)).filter(Boolean);
    const results = await mapConcurrent(rows, 8, async (row) => sessionArchived(row) ? (await sessionAction("unarchive", row, { silent: true }), true) : false);
    if (!toasts) return;
    const intl = createStartIntl();
    const restored = results.filter((result) => result.status === "fulfilled" && result.value).length;
    if (restored > 0) toasts.add(intl.formatMessage(sidebarListMessages.bulkRestored, { count: restored }), { variant: "neutral", timeout: 3000 });
    rows.forEach((row, index) => { if (results[index].status === "rejected") warnArchivedWithChanges(row); });
    const failed = results.filter((result) => result.status === "rejected");
    for (const result of failed) console.warn("kept-worktree unarchive failed", result.reason);
    if (failed.length > 0) toasts.add(intl.formatMessage(sidebarListMessages.bulkRestoreFailed, { count: failed.length }), { variant: "danger" });
  }
  function warnArchivedWithChanges(target) {
    if (!toasts || mode !== "code") return;
    const open = toasts.getSnapshot().some((entry) => entry.key === "archived-uncommitted" && entry.phase !== "ending");
    const ids = [...new Set([...(open ? keptDirtyArchives.current : []), target.id])];
    keptDirtyArchives.current = ids;
    const count = ids.length, intl = createStartIntl();
    // fr8-04: QI's descriptors (97BfxO8deN / XtKbRXFQoE / JdaR4uyvoG), formatted with intl as QI does.
    toasts.add({
      title: intl.formatMessage(archivedWithChangesMessages.title, { count }),
      description: intl.formatMessage(archivedWithChangesMessages.description, { count }),
      action: { label: intl.formatMessage(archivedWithChangesMessages.action, { count }), onClick: () => {
        keptDirtyArchives.current = [];
        void unarchiveKeptDirty(ids);
      } },
    }, { variant: "warning", key: "archived-uncommitted" });
  }
  // bugcheck-1206 #24: the open session archived or deleted while the Tasks / Chats / Sessions page is up (it stays open
  // behind the page) only closes; the page stays where it is. Anywhere else the window goes Home as before. The latest
  // navigate / openSession: applySessionList runs from init's event handler (an early render's closure).
  const sectionRef = useRef(section);
  sectionRef.current = section;
  function leaveRemovedSession() {
    if (sectionRef.current === "sessions") void (openSessionRef.current ?? openSession)(null);
    else (navigateRef.current ?? navigate)(null);
  }
  // The sliced nav's row Archive / Delete then goes to its home itself when the row was the lit one (nav-body CoworkSessionRow
  // `r && u.push(f)`), and the Tasks page has no official pathname here (frame-sidebar-nav-host.jsx officialPathname), so the
  // open session's row is lit behind the page: that one push, in the same task as the action's answer, is not followed.
  const navRemovalKeepsPage = useRef(false);
  function keepPageAfterNavRemoval(action, id, pending) {
    if ((action !== "archive" && action !== "delete") || sectionRef.current !== "sessions" || currentRef.current !== id) return pending;
    return pending.then((result) => {
      navRemovalKeepsPage.current = true;
      setTimeout(() => { navRemovalKeepsPage.current = false; }, 0);
      return result;
    });
  }
  async function sessionAction(action, target, payload = {}) {
    // A foreign row (multi-core sidebar) takes only what the app keeps itself until its core runs.
    const foreignCore = foreignCoreOf(target, sessionsCoreRef.current);
    if (foreignCore && !foreignActionAllowed(action)) throw new Error(t("Open this session in {core} first.", { core: coreLabel(foreignCore) }));
    switch (action) {
      case "rename":
        // In Code the thrown copy is this action's one report (its caller's addError toast), so renameSession raises no
        // second toast there (r4-composer-07); Chat / Cowork keep the card as before.
        if (!await renameSession(target.id, payload.name, mode === "code" && toasts ? { onFailure: () => {} } : {})) throw new Error(t(ACTION_ERROR_COPY.rename));
        return;
      case "archive":
      case "unarchive": {
        // W14-code r4 fr4-01 (ce4f4374c $e: Archive has no disabled state): a running session is stopped first, by main.cjs
        // (session-operations.cjs stopForRemoval) once the confirms went through; only a session action still starting here
        // (Fork's lock) waits.
        if (actionLock.current.has(target.id)) throw new Error(t("A session action is already starting."));
        const nested = action === "archive" ? await nestedSessionsGate(action, target, payload) : "go";
        if (nested === false) return false;
        // A session in its own worktree: confirm uncommitted changes first, then the worktree goes with it.
        // W14-code r5 fr5-05: c6b8adeaf's archive does not wait for the check — only a dirty read already in (the menu-open
        // probe, shared-46 oD `known`) asks; otherwise the session is archived now and the read settles after (`late`).
        const gate = action === "archive" ? await archiveWorktreeGate(target, payload, worktreeGateHost) : { worktree: null, late: null };
        if (gate === false) return false;
        const worktree = gate.worktree;
        // c48ea26ad X: the nested sessions move (or go) only once this session's own confirm went through.
        if (typeof nested === "function" && await nested() === false) return false;
        if (action === "unarchive") setUnarchiving((ids) => new Set(ids).add(target.id));
        const result = await rpc("thread/" + action, { threadId: target.id }).finally(() => {
          if (action === "unarchive") setUnarchiving((ids) => { const next = new Set(ids); next.delete(target.id); return next; });
        });
        if (worktree?.worktree && !worktree.shared) void call("worktree-remove", { worktree: worktree.worktree }).catch(() => {});
        // `s?.then(({ status }) => status === "dirty" && (…, Ue(t, Ge(folders))))`: a clean late read lets the worktree go, a
        // dirty one keeps it and warns (QI), an unreadable one keeps it.
        if (gate.late) void gate.late.then((status) => {
          const outcome = lateArchiveWorktree(status);
          if (outcome === "dispose") return call("worktree-remove", { worktree: status.worktree });
          if (outcome === "kept-dirty") warnArchivedWithChanges(target);
        }).catch(() => {});
        if (action === "archive") resumed.current.delete(target.id);
        setSessions(list => list.map(thread => thread.id === target.id ? { ...thread, ...result.thread, archived: action === "archive" } : thread));
        // W14-code r5-shared-06: c6b8adeaf fa's onSuccess `i || f("Session unarchived." (1IdB4APlaT), {timeout: 3e3})` (f =
        // addSuccess) for the row menu (c48ea26ad) and the archived band (c9543da06); a silent caller (c39a247c4's bulk
        // actions, {silent: !0}) raises none. Keyed, so several unarchives in a row share one toast.
        if (action === "unarchive" && mode === "code" && toasts && payload.silent !== true)
          toasts.add(t("Session unarchived."), { variant: "neutral", timeout: 3000, key: "session-unarchived" });
        // ⌘⇧⌫ (source-sidebar.jsx, shared-19 rg) opens the neighbouring row itself (keepView).
        if (action === "archive" && currentRef.current === target.id && !payload.keepView) leaveRemovedSession();
        return true;
      }
      case "delete": {
        // Protocol thread/delete; main.cjs stops a running session first (W14-code r4 fr4-01 / fr4-13b, ce4f4374c $e and
        // c6aeda0b7 M: no disabled Delete, an environment's running sessions go too) and drops the id from every config
        // list. Callers confirm before calling.
        if (actionLock.current.has(target.id)) throw new Error(t("A session action is already starting."));
        const nested = await nestedSessionsGate(action, target, payload);
        if (nested === false) return false;
        // W14-code r5 R5DC-06: "Delete all" checked the session with its family (Be's q ends with it).
        const gated = typeof nested === "function" && "worktree" in nested ? { ...payload, worktreeChecked: true, worktree: nested.worktree } : payload;
        // R4i-sidebar SI2 (Y1-R3-sidebar2-3): called off answers false (shared-19 uY), so a bulk delete counts it neither way.
        // c48ea26ad X: the nested sessions move (or go) after the worktree confirm (prepare), before thread/delete.
        if (!await worktreeGatedAction(action, target, gated, { ...worktreeGateHost, prepare: typeof nested === "function" ? nested : undefined, perform: () => rpc("thread/delete", { threadId: target.id }) })) return false;
        resumed.current.delete(target.id);
        setSessions(list => list.filter(thread => thread.id !== target.id));
        setSessionMetadata(value => { const next = { ...value }; delete next[target.id]; return next; });
        setPinnedOrder(order => order.filter(id => id !== target.id));
        dispatch({ type: "forget-thread", id: target.id });
        setWorkflowRuns((rows) => rows.some((run) => run.threadId === target.id) ? rows.filter((run) => run.threadId !== target.id) : rows);
        if (currentRef.current === target.id) leaveRemovedSession();
        clearStashedDraft(target.id);
        // c03935b01 :4500-4555: a deleted session's open task rows and pending stops go with it.
        taskRowsStore.forget(target.id);
        dismissedTasksStore.forget(target.id);
        backgroundTerminalsSync.forget(target.id);
        agentOpeners.current.delete(target.id);
        // c03935b01 lc → shared-9 H_: per-session state registered with onSessionEvicted (the remembered diff scope).
        notifySessionEvicted(target.id);
        return true;
      }
      case "fork": {
        // Sidebar Fork (official onFork): same session-operations lock as the
        // composer /fork, but for the row's thread instead of the open one.
        const unsupported = unsupportedCommand("fork", commandContext);
        if (unsupported) throw new Error(unsupported);
        if (actionLock.current.has(target.id)) throw new Error(t("A session action is already starting."));
        const expected = { connectionId: state.approvalConnectionId, connectionEpoch: state.approvalConnectionEpoch };
        actionLock.current.add(target.id);
        thrownOperations.current.delete(target.id);
        const stopForkToast = forkingToast();
        let thrown;
        try {
          const targetSurface = sessionSurface(target.id, sessionMetadata);
          const result = await call("session-action", { operation: "fork", threadId: target.id, permission: bypassMode.forSession(target.id, target.cwd, targetSurface), afterPlan: afterPlan.current, mode: targetSurface, expected,
            ...(typeof payload.lastTurnId === "string" && payload.lastTurnId ? { lastTurnId: payload.lastTurnId } : {}) }).catch((error) => { thrown = error; throw error; });
          const fork = result.thread;
          recordForkPoint(target.id, fork.id, typeof payload.lastTurnId === "string" ? payload.lastTurnId : null);
          setSessionMetadata(value => ({ ...value, [fork.id]: result.sessionMetadata }));
          setSessions(value => [fork, ...value.filter(thread => thread.id !== fork.id)]);
          // Forking the open session (⌥⌘O, its row's Fork, Fork from here) opens the fork, as /fork does, so the next
          // message goes to the fork and not the original; a fork of another row stays in the sidebar. Not when the
          // user has moved on or the connection changed while it ran.
          if (currentRef.current === target.id && expected.connectionId === stopLive.current.connectionId && stopLive.current.connected) {
            navigate(fork.id);
            setAdditionalFolders(result.sessionMetadata?.additionalFolders || []);
          }
          if (result.warning) codeWarning(result.warning);
          return result;
        } finally { actionLock.current.delete(target.id); stopForkToast(); settleOperationCall(target.id, thrown); }
      }
      // w13-close-chat-projects-memory: yf / fm's create rows (Sf: "New project", "Create {name}") open the New project dialog.
      case "create-project": setNewProjectFor({ sessionId: target.id, name: typeof payload?.name === "string" ? payload.name : "" }); return true;
      // w13-chatfn-projects: shared-16 yf "Add to project" / "Change project" / "Remove from project" (a Chat or Cowork
      // session's project, main local-projects assign / unassign; the sidebar snapshot comes back with it).
      case "move-to-project":
      case "remove-from-project": {
        const projectId = action === "move-to-project" ? payload.projectId : sessionMetadata[target.id]?.projectId;
        if (typeof projectId !== "string" || !projectId) return false;
        const result = await call("local-projects", { action: action === "move-to-project" ? "assign" : "unassign", id: projectId, threadId: target.id });
        if (result?.state) applySidebarState(result.state);
        return true;
      }
      case "open-terminal": return call("open-terminal", { cwd: target.cwd });
      // ce4f4374c Oe Open PR (g): the session's pull request on GitHub (no in-app PR pane locally).
      case "open-pr": return typeof payload?.url === "string" && /^https:\/\//i.test(payload.url) ? call("external", { url: payload.url }) : undefined;
      case "pinned-order": return applySidebarState(await call("sidebar-state", { operation: "pinned-order", ids: payload.ids }));
      case "reveal-folder": return call("reveal-folder", { cwd: target.cwd });
      case "open-in-editor": return openInEditor(target.cwd, payload?.type); // c856385e2 pn's warning toast
      case "pin": return updateSessionMetadata(target.id, { pinned: true });
      case "unpin": return updateSessionMetadata(target.id, { pinned: false });
      case "mark-read": return updateSessionMetadata(target.id, { unread: false });
      case "mark-unread": return updateSessionMetadata(target.id, { unread: true });
      case "move-to-group": return updateSessionMetadata(target.id, { customGroupId: payload.groupId });
      case "keep-awake": {
        const enabled = payload?.value === true;
        return updateSessionMetadata(target.id, enabled ? { keepAwake: true } : { keepAwake: false, keepAwakeLidClosed: false });
      }
      case "keep-awake-lid-closed":
        return updateSessionMetadata(target.id, { keepAwakeLidClosed: payload?.value === true }).catch((error) => {
          if (toasts) { toasts.add(cleanErrorReason(error), { variant: "danger", key: "action-error:keep-awake-lid-closed" }); return; }
          throw error;
        });
      // ce4f4374c Ne / c39a247c4 P (Set model for {count}): the session's own model, as the composer picks it
      // (sessionMetadata model; the open session's composer follows at once). Reports whether it changed.
      case "set-model": {
        const model = payload?.model;
        if (typeof model !== "string" || !models.some((entry) => (entry.model || entry.id) === model)) throw new Error(t("Unsupported session action."));
        const open = currentRef.current === target.id;
        const previous = open ? (sessionModel.current?.model ?? null) : (sessionMetadata[target.id]?.model ?? null);
        if (open) await chooseModel({ model }); else await updateSessionMetadata(target.id, { model });
        return { changed: previous !== model };
      }
      // A core's own share page (capabilities.threadShare: OpenCode /share): public once shared, so it asks first.
      case "share": {
        if (!payload?.confirmed) { setActionDialog({ kind: "share", target }); return; }
        const result = await rpc("codeDesktop/thread/share", { threadId: target.id, enabled: true });
        setSessions((list) => list.map((thread) => thread.id === target.id ? { ...thread, codeDesktop: { ...thread.codeDesktop, shareUrl: result?.shareUrl ?? null } } : thread));
        if (result?.shareUrl) copyWithToast(result.shareUrl, t("Share link copied to clipboard."));
        return result;
      }
      case "copy-share-link": return target.codeDesktop?.shareUrl ? copyWithToast(target.codeDesktop.shareUrl, t("Share link copied to clipboard.")) : undefined;
      case "unshare": {
        await rpc("codeDesktop/thread/share", { threadId: target.id, enabled: false });
        setSessions((list) => list.map((thread) => thread.id === target.id ? { ...thread, codeDesktop: { ...thread.codeDesktop, shareUrl: null } } : thread));
        toasts?.add(t("This conversation is no longer shared."));
        return;
      }
      // The row's Export (sidebar-session-items.js:467-473): /export's transcript for that session, open or not.
      case "export": {
        const full = await readFullHistory(target.id);
        if (full.truncated || full.unavailable) throw new Error(t("Conversation history is incomplete. Export was not saved."));
        return call("slash-export", { threadId: target.id, markdown: transcriptMarkdown(shownThread(full.thread), shownTurns(full.turns)) });
      }
      default: throw new Error(t("Unsupported session action."));
    }
  }
  async function createGroup(name, sessionId, sessionIds) {
    applySidebarState(await call("sidebar-state", { operation: "create-group", name, sessionId, sessionIds }));
  }
  async function groupAction(action, group, payload = {}) {
    // F08 header menus: the persisted section order (jB Move up / Move down / Sort A to Z) and Mz's
    // "New session" in a custom group (prefilled folder; the started session is filed into the group).
    if (action === "project-order") return applySidebarState(await call("sidebar-state", { operation: "project-order", ids: payload.ids }));
    if (action === "new-session") {
      if (payload.cwd) setCwd(payload.cwd);
      navigate(null);
      setDraftGroup(group.customGroupId);
      return;
    }
    applySidebarState(await call("sidebar-state", { operation: action + "-group", id: group.customGroupId, name: payload.name }));
  }
  // R2-sections: the official section store actions (add / rename / delete / move / view / assign) as sidebar-state requests.
  async function sectionAction(action, payload) {
    applySidebarState(await call("sidebar-state", sidebarSectionRequest(action, payload)));
  }
  // A generated title replaces the first-message name only while the session still has that name (the Codex TUI keeps a
  // name the user gave meanwhile). Best effort: no title, no change.
  async function requestThreadTitle(id, placeholder, text, titleCwd) {
    const previous = latestRename.current.get(id);
    try {
      const result = await rpc("codeDesktop/threadTitle", { threadId: id, text, ...(titleCwd ? { cwd: titleCwd } : {}) });
      const title = typeof result?.title === "string" ? result.title.trim() : "";
      if (!title || title === placeholder || knownThread(id)?.name !== placeholder || latestRename.current.get(id) !== previous) return;
      const request = Symbol();
      latestRename.current.set(id, request);
      await rpc("thread/name/set", { threadId: id, name: title });
      setSessions((list) => latestRename.current.get(id) === request
        ? list.map((thread) => thread.id === id && thread.name === placeholder ? { ...thread, name: title } : thread)
        : list);
    } catch (error) { console.warn(error); }
  }
  // onFailure (the Rename session dialog): report the failure there instead of the composer error row.
  async function renameSession(id, name, { onFailure } = {}) {
    if (typeof id === "string" && id.startsWith("cloud:")) {
      cloudTitleStore.set(id.slice(6), name);
      return true;
    }
    const request = Symbol();
    latestRename.current.set(id, request);
    try {
      await rpc("thread/name/set", { threadId: id, name });
      setSessions(list => latestRename.current.get(id) === request
        ? list.map(thread => thread.id === id ? { ...thread, name } : thread)
        : list);
      return true;
    } catch (error) {
      // r4-composer-07: c4ae8f050 rename mutation onError `"Rename failed. You can try again." (RPJrwRuqFv); L(a), c(a, {error,
      // messageForLogging: "Code session rename failed"})` — in Code that warning toast (as the dialog's), the reason logged.
      if (latestRename.current.get(id) !== request) return false;
      if (onFailure) { console.warn("Rename failed:", error); onFailure(error); }
      else if (mode === "code" && toasts) { console.warn("Code session rename failed", error); toasts.add(t("Rename failed. You can try again."), { variant: "warning" }); }
      else setError(error.message);
      return false;
    }
  }
  // shared-16 Jd: the dialog remembers the name it opened with (initialName) next to the field's value.
  function renameDialogFor(target) {
    renameSelected.current = null;
    const name = target.name || target.preview || "";
    return { id: target.id, name, initial: name };
  }
  // shared-16 Jd b(): close at once; send the trimmed name only when it differs from the one the dialog opened with.
  // c4ae8f050 rename mutation: onMutate shows the new title at once; onError puts the previous title back (when the
  // row still shows the optimistic one) and reports addWarning "Rename failed. You can try again." (the dialog is gone
  // by then), never the composer error row behind it.
  function submitRenameDialog() {
    const target = rename;
    if (!target) return;
    const next = renameSubmission(target.name, target.initial);
    if (!next.close) return;
    setRename(null);
    if (!next.name) return;
    const { id } = target, name = next.name;
    if (typeof id === "string" && id.startsWith("cloud:")) {
      void renameSession(id, name);
      return;
    }
    const previous = sessions.find((thread) => thread.id === id)?.name;
    setSessions((list) => list.map((thread) => thread.id === id ? { ...thread, name } : thread));
    void renameSession(id, name, { onFailure: () => {
      setSessions((list) => list.map((thread) => thread.id === id && thread.name === name ? { ...thread, name: previous } : thread));
      if (toasts) toasts.add(t("Rename failed. You can try again."), { variant: "warning" });
      else setError(t("Rename failed. You can try again."));
    } });
  }
  async function stop() {
    const live = stopLive.current, threadId = currentRef.current;
    if (!live.connected || threadId !== current || !live.active[threadId]) return;
    const request = stopRequests.current.begin({ threadId, turnId: live.active[threadId],
      connectionId: live.connectionId, connectionEpoch: live.connectionEpoch });
    if (!request) return;
    cancelSessionAsides(request.threadId);
    try {
      await call("interrupt", {
        threadId: request.threadId,
        turnId: request.turnId,
        expected: { connectionId: request.connectionId, connectionEpoch: request.connectionEpoch },
        // W14-code r4 shell (review fix): Stop no longer pauses the session's goal. 3.6556.2's Stop only interrupts the turn
        // (its CLI goal has no paused state; cf74bc599 vM shows condition / iterations / lastReason) and, with the goal
        // strip gone (fr4-12a, E95), a paused goal had no Paused label and no Resume. Archive / delete / quit still pause.
      });
    } catch (e) {
      const owned = stopRequests.current.fail(request);
      // W14-code r5-shared-04: c6b8adeaf So's onError `s("Couldn’t stop the response — check your connection and try
      // again." (0iGReZMXeq), {error: e}), R(e, "stop_session_failed")`: addError in Code, the reason only in the log.
      if (owned && currentRef.current === request.threadId && stopRequestMatches(request, stopLive.current)) {
        if (mode === "code" && toasts) { console.warn("stop_session_failed", e); codeDanger(t("Couldn’t stop the response — check your connection and try again.")); }
        else setError(e.message);
      }
    } finally {
      stopRequests.current.reconcile(stopLive.current);
    }
  }
  function applyConfirmedPreferences(saved) {
    setBoot(value => withoutArchivedProjects({...value, config:saved})); // bugcheck-1206 #7: archived projects stay out of the pickers
    setLocalPreferences(appearancePreferences(saved));
    setSpeed(savedSpeed(saved));
    const ownModel = !!currentRef.current && sessionModel.current?.id === currentRef.current;
    for (const key of ["theme","model","effort","mode","displayName","permission"]) {
      const setters = {theme:setTheme,model:setModel,effort:setEffort,mode:setMode,displayName:setDisplayName,permission:setPermission};
      if (ownModel && (key === "model" || key === "effort")) continue;
      if (saved[key] !== undefined && (key !== "model" || saved[key])) setters[key](saved[key]);
    }
  }
  // A model (and its effort) picked in the composer: the open session's own (sessionMetadata), or on Home the default.
  // W14-code composer-08 (c9543da06 Xc qd89Jk8aP4 / oWmAvQ3EH+): a Code model change that fails is a danger toast and the
  // pick goes back to the model still in use.
  function modelChangeFailed(previous) {
    return () => {
      const id = currentRef.current;
      if (previous) { setModel(previous); if (id && sessionModel.current?.id === id) sessionModel.current = { ...sessionModel.current, model: previous }; }
      const name = models.find((entry) => entry.model === previous)?.displayName || previous;
      const message = name ? t("Model change couldn’t be applied. Still using {current}. You can try again.", { current: name }) : t("Model change couldn’t be applied. You can try again.");
      if (toasts) toasts.add(message, { variant: "danger" }); else setError(message);
    };
  }
  function chooseModel(choice) {
    const id = currentRef.current;
    if (!id) return updatePreferences(choice);
    const next = { id, model: choice.model ?? sessionModel.current?.model ?? model, effort: choice.effort ?? sessionModel.current?.effort ?? effort };
    sessionModel.current = next;
    if (choice.model) setModel(choice.model);
    if (choice.effort) setEffort(choice.effort);
    // A model that can't run Ultracode (no high+ effort) turns the session's switch off (6.28899.6 main $x → qx).
    const levels = models.find((entry) => entry.model === next.model)?.supportedReasoningEfforts || [];
    const dropUltracode = sessionMetadata[id]?.ultracode === true && !ultracodeAvailable(levels, true);
    if (dropUltracode) setSessionMetadata((value) => ({ ...value, [id]: { ...value[id], ultracode: undefined } }));
    const saved = updateSessionMetadata(id, { model: next.model, ...(next.effort ? { effort: next.effort } : {}), ...(dropUltracode ? { ultracode: false } : {}) });
    // A change main did not apply leaves the session's switch as main still has it (the caller rolls the model back).
    return dropUltracode ? saved.catch((reason) => { setSessionMetadata((value) => ({ ...value, [id]: { ...value[id], ultracode: true } })); throw reason; }) : saved;
  }
  // Entering a session: its own model and effort when the catalog lists it; leaving to Home: the saved default.
  function applySessionModel(id, reported = null) {
    const liveBoot = bootRef.current ?? boot;
    const liveModels = liveBoot?.models || models;
    if (!id) {
      if (sessionModel.current) {
        sessionModel.current = null;
        const saved = liveBoot?.config;
        if (saved?.model && liveModels.some((entry) => entry.model === saved.model)) setModel(saved.model);
        if (saved?.effort) setEffort(saved.effort);
      }
      return;
    }
    const own = sessionMetadata[id] ?? {};
    const pick = typeof own.model === "string" && own.model ? { model: own.model, effort: own.effort ?? null }
      : typeof reported?.model === "string" && reported.model ? { model: reported.model, effort: reported.reasoningEffort ?? null } : null;
    const listed = pick && liveModels.find((entry) => entry.model === pick.model);
    if (!listed) { if (sessionModel.current) applySessionModel(null); return; }
    // Ultracode is the session's own switch (sessionMetadata[id].ultracode), not a level: the effort is the model's own.
    const levels = listed.supportedReasoningEfforts || [];
    const supports = (value) => !!value && levels.some((item) => (item?.reasoningEffort ?? item) === value);
    const nextEffort = supports(pick.effort) ? pick.effort : (supports(effort) ? effort : null) || listed.defaultReasoningEffort || effort;
    sessionModel.current = { id, model: listed.model, effort: nextEffort };
    setModel(listed.model);
    if (nextEffort) setEffort(nextEffort);
  }
  function updatePreferences(patch) {
    if (Object.hasOwn(patch, "permission")) bypassMode.clear();
    return saveConfirmedPreferences({ revision: preferenceRevision, patch, call, apply: applyConfirmedPreferences });
  }
  function preference(key, value) {
    // Existing direct controls (notably the effort slider) must respond to each
    // keystroke immediately. A late save failure restores confirmed disk state.
    const setters = {theme:setTheme,model:setModel,effort:setEffort,mode:setMode,displayName:setDisplayName,permission:setPermission};
    setters[key]?.(value);
    return updatePreferences({[key]:value}).catch(error => { setError(error.message); });
  }
  // Switching products leaves a running session alone and restores that surface's own draft.
  // w13-close-main-jsx-tests (coworkui-placeholder-02): shared-78 mY lists no cowork surface while Cowork is unavailable
  // (CODE_DESKTOP_COWORK=0), so no entry point navigates there (switchMode refuses it as well).
  const coworkSurfaceListed = () => desktopSurfaces({ coworkEnabled: boot?.coworkEnabled === true }).includes('cowork');
  async function openLocalProject(project) {
    const opened = await call('local-projects', { action: 'open', id: project.id });
    if (!coworkSurfaceListed()) {
      // The project page then opens on the Chat surface, as its Composer mode Chat does (setProjectComposerMode).
      if (!surfaceFolders.current.chat) surfaceFolders.current.chat = (await call('surface-workspace', { surface: 'chat' })).cwd;
      setWorktree(false);
      navigate(null, { surface: 'chat', projectId: opened.id });
      setSection('projects');
      await call('settings', { mode: 'chat' });
      return opened;
    }
    surfaceFolders.current.cowork = opened.cwd;
    setBoot(previous => ({ ...previous, config: { ...previous.config, localProjects: [...(previous.config.localProjects ?? []).filter(project => project.id !== opened.id), opened], surfaceFolders: { ...previous.config.surfaceFolders, cowork: opened.cwd } } }));
    setWorktree(false);
    navigate(null, { surface: 'cowork', projectId: opened.id });
    setSection('projects');
    await call('settings', { mode: 'cowork' });
    return opened;
  }
  // w13-chatfn-projects: the project page's Composer mode (c71dee58b td, Chat / Cowork): the project's next session starts
  // on that surface (a Chat one in the project's folder, read-only: local-projects applyProjectContext).
  async function setProjectComposerMode(project, next) {
    if (!['chat', 'cowork'].includes(next) || next === modeRef.current || sending) return;
    if (!surfaceFolders.current[next]) surfaceFolders.current[next] = (await call('surface-workspace', { surface: next })).cwd;
    navigate(null, { surface: next, projectId: project.id });
    setSection('projects');
  }
  async function switchMode(next) {
    if (!validSurface(next) || next === modeRef.current || sending) return;
    // w13-surfaces-modes: no navigation to a surface shared-78 mY does not list (cowork while Cowork is unavailable); a
    // chat session stays reachable on the merged home.
    if (!desktopSurfaces({ coworkEnabled: boot?.coworkEnabled === true }).includes(next) && next !== 'chat') return;
    const request = ++surfaceNavigation.current;
    surfaceFolders.current[modeRef.current] = current ? surfaceFolders.current[modeRef.current] || cwd : cwd;
    try {
      if (next !== 'code' && !surfaceFolders.current[next]) {
        const workspace = await call('surface-workspace', { surface: next });
        surfaceFolders.current[next] = workspace.cwd;
      }
      if (request !== surfaceNavigation.current) return;
      setWorktree(false);
      navigate(null, { surface: next, keepCloudSession: true });
      // Persist the last product, without a late preference acknowledgement changing a newer navigation.
      await call('settings', { mode: next });
    } catch (error) { if (request === surfaceNavigation.current) setError(error.message); }
  }
  // An approved DeepSeek plan review leaves Plan, as the source plan card's
  // accept changes the mode (approval-current.js Rse → onModeChange). The core
  // already continues the turn that way; the next turn must not go out as Plan.
  // R07: the plan card names its target (codeDesktop.afterPlan: Accept → Manual, the
  // primary → the mode used before Plan), as Rse's accept passes targetMode.
  async function respondApproval(request, payload) {
    const outcome = await call("respond", payload);
    const next = approvedPlanPermission(request, payload, afterPlan.current);
    // 'Accept and bypass permissions' was the user's explicit choice on the card (main validated it): adopt it
    // without the Mode menu's confirmation, as the source plan card's accept sets bypassPermissions directly.
    if (outcome?.ok === true && coreSupports(boot?.core, "permissionHints") && effectivePermission === "plan" && next)
      bypassMode.adopt(next);
    return outcome;
  }
  // Plan → implement handoff on a core without permission hints (Codex and native packs): after a Plan turn that
  // produced a plan item the core waits, as Codex's own client asks "Implement this plan?" (approval-card-model
  // planHandoff). Implement leaves Plan for the mode chosen on the card (the one used before Plan, or Manual) and
  // sends Codex's implementation message as a turn in it; the collaboration mode goes back to default with it
  // (turnPermissionParams). Stay in Plan only puts the card away for that turn.
  const handoff = current && boot?.connected && !loading && !session?.archived ? planHandoff({
    items, hints: coreSupports(boot?.core, "permissionHints"), permission: effectivePermission, mode, running,
    waiting: approvals.length > 0 || sending || actionPending || turnRequested === current || (queue.threadId === current && queue.entries.length > 0),
    turnErrors: state.turnErrors?.[current], answered: planHandoffAnswered[current] }) : null;
  const answerPlanHandoff = (threadId, turnId) => setPlanHandoffAnswered((value) => ({ ...value, [threadId]: turnId }));
  async function implementPlan(target) {
    const id = current, plan = handoff;
    if (!id || !plan || planHandoffBusy) return;
    const next = planImplementationTurn(target ?? afterPlan.current, { bypass: bypassMode.available });
    const turnCwd = workdir || cwd;
    setPlanHandoffBusy(true);
    setError("");
    try {
      await ensureResumed(id);
      setTurnRequested(id);
      await rpc("turn/start", { threadId: id, input: [{ type: "text", text: next.text, text_elements: [] }], ...turnOptions(turnCwd, next.permission) });
      answerPlanHandoff(id, plan.turnId);
      // The turn went out in that mode; the Mode picker follows (a failed start keeps Plan and the card).
      bypassMode.adopt(next.permission);
    } catch (e) {
      setTurnRequested((value) => value === id ? null : value);
      setError(e.message);
    } finally {
      setPlanHandoffBusy(false);
    }
  }
  async function changeFastMode(value) {
    if (fastSaving) return;
    setFastSaving(true);
    try { await updatePreferences({model, fastMode:value}); }
    finally { setFastSaving(false); }
  }
  // A speed by key ('standard', 'fast', 'ultrafast'…): the model menu's Speed rows and /fast <speed>.
  async function changeSpeed(value) {
    if (fastSaving) return;
    setFastSaving(true);
    try { await updatePreferences({model, speed:value}); }
    finally { setFastSaving(false); }
  }
  // W14-code r6-composer-01: c9543da06 rc `h(m.formatMessage(va.fastModeApplyFailed), {error: n, …source:
  // "epitaxy_set_fast_mode"…})` — in Code a failed Fast mode / speed change is the danger toast (c3efc6f9e Pf1IIDTPMM),
  // the reason only logged. Other modes keep the composer error.
  const fastModeFailed = (e) => { if (mode === "code" && toasts) { console.warn("epitaxy_set_fast_mode failed", e); codeDanger(t("Fast mode couldn’t be applied. You can try again.")); } else setError(e?.message); };
  // Cmd+Alt+F: on/off with one faster tier; with several, Standard → each tier in catalog order → Standard.
  const nextSpeed = () => {
    if (speedTiers.length <= 1) return fastEnabled ? STANDARD_SPEED : (fastTier?.key ?? STANDARD_SPEED);
    const order = [STANDARD_SPEED, ...speedTiers.map(tier => tier.key)];
    return order[(order.indexOf(activeTier?.key ?? STANDARD_SPEED) + 1) % order.length];
  };
  // First-run setup opens by itself once: on the DeepSeek core with no key at all (no DeepSeek key and no custom
  // provider key), unless it was finished or put off before (config.onboarded).
  const onboardingOffered = useRef(false);
  // shared-5 Sy: NUX coachmarks wait out onboarding and the profile's first day (its config.activity.startedAt stands
  // in for the account's created_at), measured from when this window mounted.
  const [nuxMountedAt] = useState(() => Date.now());
  const nuxAllowed = !onboarding && nuxAccountAged(boot?.config?.activity?.startedAt, nuxMountedAt);
  // The running core's sign-in options (core descriptor `login`, e.g. Codex: ChatGPT, device code, API key).
  const signInCore = boot?.connected ? coreForEngine(boot.core?.engine) : null;
  // Setup's Sign in step only for a core whose login offers something to do (Qwen Code's is empty: its provider is
  // configured in its own settings file, so setup finishes instead of showing a card with only 'Skip for now').
  const signInOptions = (login) => ["browser", "deviceCode", "apiKey"].some((kind) => Array.isArray(login?.[kind]) && login[kind].length > 0);
  // The card's browser sign-in (a native core's first browser option, e.g. Codex "Continue with ChatGPT").
  const signInBrowser = signInCore?.login?.browser?.[0] || null;
  // A Codex custom endpoint (Settings › Models) needs no sign-in: account/read says requiresOpenaiAuth false.
  const signedIn = !!boot?.account?.account || usesCustomEndpoint(boot?.account, boot?.core);
  // Home's sign-in card and the composer warning, for the running core (no card while setup's Sign in step is open).
  const signInPrompt = boot?.connected && onboarding !== "signin" ? coreSignInPrompt(boot.account, boot.core) : null;
  // The composer's warning and the send gate: a core whose account/read says a sign-in is required.
  const signInRequired = !!signInPrompt && boot.account?.requiresOpenaiAuth === true;
  // A sign-in already under way (account-operations boot.auth): Home's card shows its next step instead of Sign in.
  const signInPending = !!boot?.auth?.login && ["waiting", "cancelling"].includes(boot.auth.phase);
  // OpenCode's Claude models run the user's own Claude Code, whose claude.ai sign-in can end between two messages
  // (claude-signin-model.mjs). 'Sign in to Claude again' opens for a Claude turn that failed for that (every new such
  // failure), and once per run for a Claude session whose sign-in is gone or about to end (until a Not now; a new end
  // date asks again). Its Sign in is the core's own claude-agent sign-in (boot.auth, as in Settings › Account).
  const [claudeSignIn, setClaudeSignIn] = useState(null);
  const shownClaudeSignIn = useDialogRetention(claudeSignIn);
  const claudePrompted = useRef(new Set()), claudeDismissed = useRef(false), claudeMountedAt = useRef(Date.now());
  const openClaudeSignIn = (value) => setClaudeSignIn((open) => open ?? value);
  useEffect(() => {
    const errors = current ? state.turnErrors?.[current] : null, times = current ? state.turnErrorAt?.[current] : null;
    if (!boot?.connected || !errors || !times) return;
    let latest = null;
    for (const [turnId, error] of Object.entries(errors)) {
      const at = times[turnId];
      // Only failures that arrive while this window is open: an old session's history isn't news.
      if (!error || !Number.isFinite(at) || at < claudeMountedAt.current || !isClaudeAuthFailure(error, { model })) continue;
      if (!latest || at > latest.at) latest = { turnId, at, error };
    }
    if (!latest) return;
    const key = `turn:${current}:${latest.turnId}:${latest.at}`;
    if (claudePrompted.current.has(key)) return;
    claudePrompted.current.add(key);
    const entry = claudeAccountEntry(boot.account), need = claudeSignInNeed(entry);
    const reason = need && need.reason !== "authFailed" ? need.reason : /time limit|expired/i.test(latest.error.message || "") ? "expired" : "authFailed";
    // The end date only once it has passed: a stored sign-in still running says nothing about why this turn failed.
    const expiry = claudeExpiry(entry);
    const prompt = { reason, expiresAt: expiry?.ended ? expiry.at : null, email: typeof entry?.email === "string" ? entry.email : "", threadId: current, turnId: latest.turnId };
    openClaudeSignIn(prompt);
  }, [state.turnErrors, state.turnErrorAt, current, model, boot?.connected]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // One window side asks for the account (a split's other side shares this renderer and account).
    if (side !== 0 || !boot?.connected || onboarding || claudeSignIn || claudeDismissed.current) return;
    const prompt = claudeSignInPrompt(boot.account, { model });
    const key = claudePromptKey(prompt);
    if (!prompt || claudePrompted.current.has(key)) return;
    claudePrompted.current.add(key);
    openClaudeSignIn(prompt);
  }, [boot?.account, boot?.connected, model, onboarding, claudeSignIn]); // eslint-disable-line react-hooks/exhaustive-deps
  // A sign-in that succeeded here (any core's, account-operations signedInAt) settles the official card's older 401
  // failures into its quiet 'Signed in again' (code-transcript $G: reloginReturnedAt newer than the item's timestamp).
  useEffect(() => {
    const at = boot?.auth?.signedInAt;
    if (Number.isFinite(at) && at > (officialReauthStore.getState().reloginReturnedAt ?? 0)) officialReauthStore.setState({ reloginReturnedAt: at });
  }, [boot?.auth?.signedInAt]);
  const closeClaudeSignIn = () => {
    // Signed in: later sign-in problems ask again. Otherwise this run asks again only for a new failed turn.
    if (Number.isFinite(boot?.auth?.signedInAt) && boot.auth.signedInAt >= claudeMountedAt.current && !claudeSignInNeed(claudeAccountEntry(boot?.account))) {
      claudeDismissed.current = false; claudePrompted.current = new Set([...claudePrompted.current].filter((key) => key.startsWith("turn:")));
    } else claudeDismissed.current = true;
    setClaudeSignIn(null);
  };
  // Home card's Sign in, the composer warning's Sign in and the send gate: a native core's browser sign-in starts here,
  // a bridge core's (one of several providers) is chosen in Settings › Account — but a Claude session whose Claude Code
  // sign-in is gone gets the Claude dialog, which signs in right there.
  function startCoreSignIn() {
    const claudeNeed = isClaudeAgentModel(model) ? claudeSignInNeed(claudeAccountEntry(boot?.account)) : null;
    if (claudeNeed && signInPrompt?.action !== "login") {
      const entry = claudeAccountEntry(boot?.account), expiry = claudeExpiry(entry);
      openClaudeSignIn({ reason: claudeNeed.reason, expiresAt: expiry?.ended ? expiry.at : null, email: typeof entry?.email === "string" ? entry.email : "" });
      return;
    }
    if (signInPrompt?.action === "login") {
      // A sign-in already under way (account-operations refuses a second start): its page opens again; one starting,
      // being cancelled or being checked is left to finish.
      const phase = boot?.auth?.phase || "idle";
      if (phase === "waiting") { call("account-auth", { operation: "open" }).catch((e) => setError(e.message)); return; }
      if (phase !== "idle") return;
      call("login", { type: signInBrowser?.type || "chatgpt", ...(signInBrowser?.provider ? { codeDesktop: { provider: signInBrowser.provider } } : {}) }).catch((e) => setError(e.message));
      return;
    }
    setSettings("account#account");
  }
  useEffect(() => {
    if (side !== 0 || NO_SIDEBAR || onboardingOffered.current || !boot?.config || boot.config.onboarded === true) return;
    // A fresh Windows install can reach agent selection even if the default core failed to start.
    if (!boot.connected) {
      if (HOST_PLATFORM === "win32" && boot.connected === false && !boot.config.threadIds?.length) {
        onboardingOffered.current = true;
        setOnboarding("welcome");
      }
      return;
    }
    // A core other than DeepSeek Harness chosen during setup (the window reloaded onto it): its Sign in step, or done.
    if (boot.config.core && boot.config.core !== "deepseek" && signInOptions(signInCore?.login)) {
      onboardingOffered.current = true;
      if (signedIn) updatePreferences({ onboarded: true }).catch(() => {});
      else setOnboarding("signin");
      return;
    }
    if (!boot.account?.deepseek || boot.account.account) return;
    onboardingOffered.current = true;
    setOnboarding("welcome");
  }, [boot?.connected, boot?.config, boot?.account, signInCore?.id]);
  // The Sign in step ends when the core reports an account.
  useEffect(() => {
    if (onboarding !== "signin" || !signedIn) return;
    const timer = setTimeout(() => { setOnboarding(null); updatePreferences({ onboarded: true }).catch(e => setError(e.message)); }, 600);
    return () => clearTimeout(timer);
  }, [onboarding, signedIn]);
  // Saved connection → restart the core so it reads the new key, then make the chosen model the default.
  // Connect a model sets up DeepSeek Harness, so finishing it runs that core: a core an earlier pick in Choose your
  // agent left selected (selected before its start failed) gives way to it.
  async function finishOnboarding({ model: chosen, route }) {
    const reselect = typeof boot?.config?.core === "string" && boot.config.core !== "deepseek";
    if (reselect) await call("cores", { op: "select", id: "deepseek" });
    const b = await reconnect();
    if (!b?.connected) throw new Error(t("The connection was saved, but the core didn’t start. Check Settings › Models."));
    const list = b.models || [];
    const pick = list.find(entry => entry.model === chosen)
      || list.find(entry => entry.provider === route && (entry.model === `${route}/${chosen}` || entry.model.endsWith(`/${chosen}`) || entry.model.endsWith(`:${chosen}`)));
    await updatePreferences({ onboarded: true, ...(pick ? { model: pick.model, effort: pick.defaultReasoningEffort || effort } : {}) });
    setOnboarding(null);
    // Update copy to DeepSeek's assistant name in place (no reload).
    if (reselect && coreAssistant("deepseek") !== getAssistantName()) setAssistantName(coreAssistant("deepseek"));
  }
  // Setup › Choose your agent picked a core other than DeepSeek Harness (core-manager.cjs installed it if needed):
  // choose it, restart the connection on it, and finish setup.
  async function chooseOnboardingCore(id) {
    // The copy names the new core's assistant: switchCore reloads (setup continues at Sign in after the reload).
    const { b, reload } = await switchCore(id, { requireConnected: true });
    if (!b?.connected) throw new Error(t("The core didn’t start. Check Settings › Cores."));
    if (reload) return;
    if (signInOptions(coreForEngine(b.core?.engine).login) && !b.account?.account && !usesCustomEndpoint(b.account, b.core)) { setOnboarding("signin"); return; }
    await updatePreferences({ onboarded: true });
    setOnboarding(null);
  }
  // Choosing a core (Settings › Cores, Setup): select it, restart the connection on it and, when the assistant name
  // changes ("Message Codex"), reload for the new copy. An active Bypass rides along to the new connection only
  // (main.cjs bypassCarry, one shot), for the scope it was confirmed in (this folder and session, as the Bypass scope
  // key holds them); the reloaded page applies it, so this page doesn't consume it first.
  // Multi-core sidebar: a session another core recorded opens on that core. A live turn or approval on the running core
  // is asked about first (switching stops it, as Settings › Cores asks); the session to open is kept in sessionStorage
  // for the page load a switch that changes the assistant reloads into (init's takePendingForeignOpen), and opened here
  // when the connection restarts in place.
  async function openForeignSession(id, core, { confirmed = false } = {}) {
    // A core that is not set up here (its pack not added, its agent not installed) says so instead of "Unknown core.".
    if (!confirmed) {
      const cached = moveCoresCache.current.listing && Date.now() - moveCoresCache.current.at < 60000 ? moveCoresCache.current.listing : null;
      const listing = cached || await call("cores", { op: "list", quick: true }).catch(() => null);
      const row = listing?.cores?.find?.((entry) => entry.id === core);
      if (listing && !row?.installed) {
        // A bundled pack not added yet is not a cores row; Settings › Cores offers it under its own name.
        const offers = row?.name ? null : await call("extensions", { op: "list" }).catch(() => null);
        const name = row?.name ?? offers?.bundled?.find?.((entry) => entry.id === core)?.name ?? coreLabel(core);
        setError(t("Set up {core} in Settings › Cores to open this session.", { core: name }));
        return;
      }
    }
    if (!confirmed && (hasLiveWork(latestState.current) || sendingRef.current)) { setActionDialog({ kind: "switch-core", id, core }); return; }
    // Release an idle session on the leaving core before switching (frees DeepSeek Harness write locks).
    if (currentRef.current) releaseSession(currentRef.current, null);
    const storage = globalThis.sessionStorage;
    savePendingForeignOpen(storage, { id, core });
    try {
      const { b, reload } = await switchCore(core, { targetSessionId: id });
      if (reload) return;
      clearPendingForeignOpen(storage);
      if (b?.connected && coreEngine(b.core) === core) navigate(id);
    } catch (e) {
      clearPendingForeignOpen(storage);
      setError(e?.message || String(e));
    }
  }
  // Moving a Code session to another core (core-move-model.mjs): a drop on the sidebar's "Continue in" panel
  // (source-sidebar-core-drop.jsx) or the row menu's Continue in. The session is read on its own core (chat-import
  // capture), brought into the target (chat-import import {capture}) and the new session opens; the original stays as it
  // was.
  async function loadMoveCores({ fresh = false } = {}) {
    const cache = moveCoresCache.current;
    if (!fresh && cache.listing && Date.now() - cache.at < 60000) return cache.listing;
    cache.loading ??= call("cores", { op: "list", quick: true }).then((listing) => { cache.listing = listing; cache.at = Date.now(); setMoveListing(listing); return listing; })
      .finally(() => { cache.loading = null; });
    return cache.loading;
  }
  /** The core a listed Code session belongs to (the running one, or a foreign row's), null for anything else. */
  function sessionCoreOf(id) {
    const row = sessionsRef.current.find((entry) => entry.id === id);
    if (!row || row.archived || childThreads.current.has(id)) return null;
    return foreignCoreOf(row, sessionsCoreRef.current) ?? sessionsCoreRef.current ?? null;
  }
  /**
   * The model choice a move to `core` offers (core-groups-model.mjs moveModelMenu over the catalog the core last reported):
   * its providers with their models when the catalog spans providers (OpenCode), else null (the core's own default).
   */
  function moveModelGroups(core) {
    return moveModelMenu(core === sessionsCoreRef.current ? models : coreCatalog(globalThis.localStorage, core));
  }
  // options.model / modelName: the target's model (picked in its provider › model menu); options.point: where a drop on a
  // core whose catalog spans providers opens that menu, so the model is chosen before anything moves.
  async function moveSessionToCore(id, to, { confirmed = false, model = null, modelName = null, point = null } = {}) {
    const from = sessionCoreOf(id);
    if (!from || !to || from === to) return;
    if (moveRunning.current) { codeWarning(t("A conversation is already moving to another core.")); return; }
    const listing = await loadMoveCores().catch(() => null);
    const target = moveTargets(listing, from, coreLabel).find((core) => core.id === to);
    if (!target) { codeDanger(t("Set up {core} in Settings › Cores to continue this conversation there.", { core: coreLabel(to) })); return; }
    if (point && !model) {
      const groups = moveModelGroups(to);
      if (groups) { openMenu("move-model", null, { id, core: to, name: target.name, groups }, undefined, point); return; }
    }
    // Switching cores stops a running response or a waiting approval (as Settings › Cores asks first).
    if (!confirmed && (hasLiveWork(latestState.current) || sendingRef.current)) { setActionDialog({ kind: "move-core", id, core: to, model, modelName }); return; }
    const row = sessionsRef.current.find((entry) => entry.id === id);
    await driveCoreMove(newMove({ id, from, to, toName: target.name, title: row?.name || row?.preview || null, model, modelName }), sessionsCoreRef.current);
  }
  // Group by › Core's "New session in {core}": the New session page on that core (switching to it first).
  async function startInCore(core, { confirmed = false } = {}) {
    if (!core) return;
    if (core === sessionsCoreRef.current) { navigate(null); setTimeout(() => textarea.current?.focus(), 0); return; }
    if (!confirmed && (hasLiveWork(latestState.current) || sendingRef.current)) { setActionDialog({ kind: "switch-core", id: null, core }); return; }
    navigate(null);
    try { await switchCore(core); setTimeout(() => textarea.current?.focus(), 0); } catch (e) { setError(e?.message || String(e)); }
  }
  // Import Core: a core added to the sidebar gets its section, and the Code list shows the cores (Group by › Core).
  function addCoreToSidebar(id) {
    // The running core is kept too, so its section stays after a switch to the added one (it may list no rows then).
    if (sessionsCoreRef.current && sessionsCoreRef.current !== id) addSidebarCore(globalThis.localStorage, sessionsCoreRef.current);
    setSidebarCores(addSidebarCore(globalThis.localStorage, id));
    setHiddenCores(unhideSidebarCore(globalThis.localStorage, id));
    updateHideOtherCores(false);
    chooseNavCoreGroups(true);
    void loadMoveCores({ fresh: true }).catch(() => {});
  }
  function removeCoreFromSidebar(id) {
    setSidebarCores(removeSidebarCore(globalThis.localStorage, id));
  }
  function hideCoreFromSidebar(id) {
    if (!id || id === sessionsCoreRef.current) return;
    setHiddenCores(hideSidebarCore(globalThis.localStorage, id));
  }
  async function deleteCoreFromSidebar(id) {
    if (!id || id === sessionsCoreRef.current) return;
    if ((coreChatCounts[id] ?? 0) > 0) {
      const result = await call("cores", { op: "forget-sessions", id });
      const removed = new Set(Array.isArray(result?.removed) ? result.removed : []);
      if (removed.size) setSessions((rows) => rows.filter((row) => !removed.has(row.id)));
    }
    setSidebarCores(removeSidebarCore(globalThis.localStorage, id));
    setHiddenCores(unhideSidebarCore(globalThis.localStorage, id));
  }
  async function driveCoreMove(move, running) {
    moveRunning.current = true;
    const status = (step) => { if (toasts) toasts.add(moveStatusText(step, move, coreLabel), { variant: "neutral", timeout: 0, key: "core-move" }); };
    try {
      const result = await runCoreMove({ move, running, call, switchCore, storage: globalThis.sessionStorage, nameOf: coreLabel, onStep: status });
      if (result.pending) return;
      importDone(result);
      // The model picked for it (OpenCode's provider › model menu): the new session runs on it (applySessionModel).
      if (move.model) await updateSessionMetadata(result.threadId, { model: move.model }).catch(() => {});
      await refreshSession(result.threadId);
      (navigateRef.current ?? navigate)(result.threadId);
      const name = move.modelName ? `${move.toName || coreLabel(move.to)} · ${move.modelName}` : move.toName || coreLabel(move.to);
      const title = t("Continuing in {core}. The original stays in {from}.", { core: name, from: coreLabel(move.from) });
      const description = importedNotice(result, name);
      if (toasts) toasts.add(description ? { title, description } : title, { variant: "neutral", key: "core-move" });
    } catch (e) {
      // Main's own sentences (chat-import capture / import) are looked up too; any other text stays as given.
      const message = t("Couldn’t move the conversation: {error}", { error: t(e?.message || String(e)) });
      const detail = typeof e?.detail === "string" && e.detail ? t(e.detail) : ""; // the target core's connection error
      if (toasts) toasts.add(detail ? { title: message, description: detail } : message, { variant: "danger", key: "core-move" }); else setError(detail ? `${message}\n${detail}` : message);
    } finally { moveRunning.current = false; }
  }
  // A target core's model menu: "Default model", then one submenu per provider with its models (OpenCode's Claude, GPT,
  // Zen, the user's own providers). Picking one moves the session onto that model.
  function moveModelItems(sessionId, core, name, groups) {
    const go = (model, modelName) => { closeMenu(); void moveSessionToCore(sessionId, core, { model, modelName }); };
    return <>
      <SourceMenu.Group>
        <SourceMenu.Item data-move-model="" onClick={() => go(null, null)}>{t("{core}’s default model", { core: name })}</SourceMenu.Item>
      </SourceMenu.Group>
      <SourceMenu.Separator />
      <SourceMenu.Group>
        {groups.map((group) => <SourceMenu.Submenu key={group.id}>
          <SourceMenu.SubmenuTrigger label={group.name} data-move-provider={group.id}>{group.name}</SourceMenu.SubmenuTrigger>
          <SourceMenu.Popup label={group.name}>
            <SourceMenu.Group>
              {group.models.map((entry) => <SourceMenu.Item key={entry.model} data-move-model={entry.model} onClick={() => go(entry.model, entry.name)}>{entry.name}</SourceMenu.Item>)}
            </SourceMenu.Group>
          </SourceMenu.Popup>
        </SourceMenu.Submenu>)}
      </SourceMenu.Group>
    </>;
  }
  function moveCoreSubmenu(session) {
    const from = session?.id ? sessionCoreOf(session.id) : null;
    const targets = from ? moveTargets(moveListing, from, coreLabel) : [];
    if (!targets.length) return null;
    const logo = (id) => <span className="smenu-icon"><SidebarCoreLogo core={id} size={16} /></span>;
    return <>
      <SourceMenu.Separator />
      <SourceMenu.Submenu>
        <SourceMenu.SubmenuTrigger label={t("Continue in")}>{t("Continue in")}</SourceMenu.SubmenuTrigger>
        <SourceMenu.Popup label={t("Continue in")}>
          <SourceMenu.Group>
            {targets.map((core) => {
              const groups = moveModelGroups(core.id);
              // A core whose catalog spans providers (OpenCode): core › provider › model.
              if (groups) return <SourceMenu.Submenu key={core.id}>
                <SourceMenu.SubmenuTrigger label={core.name} leading={logo(core.id)} data-move-core={core.id}>{core.name}</SourceMenu.SubmenuTrigger>
                <SourceMenu.Popup label={core.name}>{moveModelItems(session.id, core.id, core.name, groups)}</SourceMenu.Popup>
              </SourceMenu.Submenu>;
              return <SourceMenu.Item key={core.id} data-move-core={core.id} leading={logo(core.id)}
                onClick={() => { closeMenu(); void moveSessionToCore(session.id, core.id); }}>{core.name}</SourceMenu.Item>;
            })}
          </SourceMenu.Group>
        </SourceMenu.Popup>
      </SourceMenu.Submenu>
    </>;
  }
  async function switchCore(id, { requireConnected = false, targetSessionId = undefined } = {}) {
    const from = sessionsCoreRef.current || coreEngine(boot?.core) || null;
    const animate = side === 0 && typeof id === "string" && !!id && id !== from;
    // Defer the full-screen switching veil: warm core switches finish in a few milliseconds and feel just like switching
    // conversations (no veil flash), while slower cold starts still show the smooth handoff card.
    let veilShown = false;
    const veilTimer = animate ? setTimeout(() => { veilShown = true; setCoreSwitch({ from, to: id, phase: "switching" }); }, 220) : null;
    const clearVeil = (dissolve = false) => {
      if (veilTimer) clearTimeout(veilTimer);
      clearCoreSwitchTransition(globalThis.sessionStorage);
      if (!veilShown) return;
      setCoreSwitch(dissolve ? (curr) => (curr ? { ...curr, phase: "leaving" } : null) : null);
    };
    try {
      const carry = bypassMode.permission === "bypass" ? { carryBypass: true, carryCwd: cwd || "", carrySession: current || null } : null;
      const next = await call("cores", { op: "select", id, ...carry });
      const targetCore = next?.selected ?? id;
      setHiddenCores(unhideSidebarCore(globalThis.localStorage, targetCore));
      coreSwitchReload.current = false;
      pendingSwitchRef.current = { switching: true, targetSessionId };
      const b = await reconnect(carry || undefined);
      if (b?.connected || !requireConnected) {
        const nextAssistant = coreAssistant(targetCore);
        if (nextAssistant !== getAssistantName()) setAssistantName(nextAssistant);
      }
      clearVeil(true);
      return { next, b, reload: false };
    } catch (e) {
      pendingSwitchRef.current = null;
      coreSwitchReload.current = false;
      clearVeil(false);
      throw e;
    }
  }
  function skipOnboarding() {
    setOnboarding(null);
    updatePreferences({ onboarded: true }).catch(e => setError(e.message));
  }
  // options {carryBypass, carryCwd, carrySession}: only switchCore asks main to carry Bypass to the new connection; a plain Reconnect revokes it.
  async function reconnect(options) {
    const navigation = loadSeq.current;
    const target = currentRef.current;
    const switchCtx = pendingSwitchRef.current;
    pendingSwitchRef.current = null;
    manualReconnectRef.current = true;
    if (!switchCtx?.switching) setLoading(true);
    resumed.current.clear();
    try {
      const b = await call("reconnect", options?.carryBypass === true ? { carryBypass: true, carryCwd: options.carryCwd, carrySession: options.carrySession } : undefined);
      if (b.approvalSnapshot)
        dispatch({ event: { ...b.approvalSnapshot, kind: "approval-snapshot" } });
      for (const notice of Array.isArray(b.connectionNotices) ? b.connectionNotices : []) dispatch({ event: notice });
      registerCores(b.extensionCores); // imported Extension Pack cores (extension-packs.cjs)
      const nextEngine = b.connected ? coreEngine(b.core) : null;
      const coreChanged = b.connected && sessionsLoadedRef.current && sessionsCoreRef.current !== nextEngine;
      if (b.connected && (coreChanged || switchCtx?.switching || b.warmSwitch)) {
        const nextAssistant = coreAssistant(nextEngine);
        if (nextAssistant !== getAssistantName()) setAssistantName(nextAssistant);
        resetCoreScopedCaches();
      }
      // bugcheck-1206 #6: merged into the boot init built, so what only init answers (cowork / coworkEnabled, host, auth, …)
      // survives a Reconnect, a Retry or a core switch.
      setBoot((value) => withoutArchivedProjects({ ...value, ...b })); // library-fix Q7: an archived project is in no picker or sidebar list
      // Main reconciled and saved config.model/effort/fastMode against this core's catalog on connect
      // (per-core memory), so it comes first: after a core switch or a Settings › Models Restart the
      // remembered model returns. The model in use and the catalog default are the fallbacks.
      const saved = b.models?.find(item => item.model === b.config?.model);
      const selected = saved || b.models?.find(item => item.model === modelRef.current)
        || b.models?.find(item => item.isDefault) || b.models?.[0];
      const supports = value => selected?.supportedReasoningEfforts?.some(item => item.reasoningEffort === value);
      setModel(selected?.model || "");
      setEffort(value => saved && supports(b.config?.effort) ? b.config.effort : supports(value) ? value : selected?.defaultReasoningEffort || "medium");
      if (b.config) setSpeed(savedSpeed(b.config));
      // r3-composer-02: a reconnect that worked clears the error; its b.warnings are warning toasts in Code (cc43287c9 H).
      if (mode === "code" && toasts) { setError(""); for (const warning of b.warnings ?? []) codeWarning(warning); }
      else setError(b.warnings?.join("\n") || "");
      // A launch without Codex never read the session list; the first
      // successful reconnect does, so the home can leave its placeholder.
      // On a core switch, re-partition the sidebar synchronously from threadMetadata (0ms) so the clicked session opens
      // immediately without head-of-line blocking behind N × thread/read calls, then refresh in the background.
      let listed = null;
      if (b.connected && (!sessionsLoadedRef.current || sessionsOptimisticRef.current || coreChanged)) {
        if (coreChanged || switchCtx?.switching) {
          listed = applyOptimisticSessions(b);
          if (deferredSessionsTimer.current) clearTimeout(deferredSessionsTimer.current);
          deferredSessionsTimer.current = setTimeout(() => {
            deferredSessionsTimer.current = null;
            void loadSessions(b).catch(() => {});
          }, 60);
        } else {
          listed = await loadSessions(b);
        }
      }
      const stillListed = !coreChanged || !!listed?.active.some((thread) => thread.id === target) || !!listed?.archived.some((row) => row.id === target);
      if (!switchCtx?.targetSessionId && navigation === loadSeq.current && target === currentRef.current && target) await openSession(stillListed ? target : null);
      return b;
    } catch (e) {
      setError(e.message);
    } finally {
      manualReconnectRef.current = false;
      if (navigation === loadSeq.current) setLoading(false);
    }
  }
  // Each open carries a token so a re-targeted menu (right-click while another
  // menu is open) mounts a fresh popup instead of updating the live one.
  const menuToken = useRef(0);
  // point: a right-click's cursor ({x, y}); the menu opens there as a ContextMenu and a repeat right-click re-targets
  // it instead of toggling it closed (shared-21 IV contextMenuAt).
  const openMenu = (kind, anchor, data, entry, point) => {
    // W14-code r5 复核 (fr5-05 补做): cc43287c9's header session menu opens with `onMenuOpen:nn`, `nn=()=>{t&&da([t])}` (da =
    // shared-46 aD): the 'session-title' menu probes its session's worktree, as the sidebar row menu does (shared-21 ho).
    if (kind === "session-title" && mode === "code" && data?.id && !(menu?.kind === kind && menu.anchor === anchor && !point && entry === undefined)) prefetchWorktreeProbes([data.id]);
    setMenu((m) =>
      !point && m?.kind === kind && m.anchor === anchor && entry === undefined ? null : { kind, anchor, data, entry, point, token: ++menuToken.current },
    );
  };
  const closeMenu = () => setMenu(null);
  // Composer folder picker (recent-folders-model.mjs): recents from the Code sessions' origin folders (worktree
  // sessions count for their repository; missing folders and scratch workspaces drop out) then detected projects,
  // the chosen folder prepended, minus the dismissals main.cjs persists (dismiss-recent-folder →
  // config.dismissedRecentFolders). c749529a1 P: main.cjs 'recent-folder-sessions' (getAll's originCwd,
  // folderExists, isScratchWorkspace) and 'detected-projects' are read while the Code home's folder chip shows and
  // every 30 s; until both answered the chip opens the menu rather than browsing (NZ frecentsLoading).
  const dismissedRecentFolders = boot?.config?.dismissedRecentFolders;
  // Local folders and saved environments still work when the session list could not load.
  const recentFoldersEnabled = mode === "code" && !current && (sessionsLoaded || initSettled);
  const allCodeSessions = useMemo(() => surfaceSessions(sessions, "code", sessionMetadata), [sessions, sessionMetadata]);
  const coreChatCounts = useMemo(() => {
    const running = sessionsCoreRef.current;
    const counts = {};
    for (const session of allCodeSessions) {
      const owner = foreignCoreOf(session, running) ?? running;
      if (owner) counts[owner] = (counts[owner] || 0) + 1;
    }
    return counts;
  }, [allCodeSessions, sessionsLoaded]);
  const codeSessions = useMemo(() => filterOtherCoreSessions(allCodeSessions, {
    hide: hideOtherCores,
    hiddenCores,
    isForeign: (session) => !!foreignCoreOf(session, sessionsCoreRef.current),
    foreignCoreOf: (session) => foreignCoreOf(session, sessionsCoreRef.current),
  }), [allCodeSessions, hideOtherCores, hiddenCores, sessionsLoaded]);
  // frame-sidebar-nav LocalSessions (frame-sidebar-nav-host.jsx): the Code sessions in the official record shape, in every
  // mode (the official LocalSessionManager list does not follow the shown surface), one array per change of the list.
  // The row's status dot (running / awaiting input) follows the engine state: active turns, pending approvals and their owners.
  // Core marks on sidebar session rows are omitted so titles stay clean (groups already identify cores),
  // except idle/exited Antigravity Cloud sessions which carry a subtle Cloud glyph (overridden by running/awaiting dots).
  const navCoreMarks = useMemo(() => {
    const map = new Map();
    if (!antigravityCloudEnabled || !cloudSessions.length) return map;
    for (const cs of cloudSessions) {
      const snap = cloudSnapshots[cs.id] ?? null;
      const isAwaiting = cs.status === "running" && !!(snap?.pendingPrompt || cs.toolConfirmationPending);
      const isRunning = cs.status === "running" && !isAwaiting && !!(snap?.responding ?? cs.responding);
      if (!isRunning && !isAwaiting) {
        map.set(`cloud:${cs.id}`, React.createElement(CdsIcon, { name: "Cloud", size: "xs", className: "text-muted shrink-0", "data-env-glyph": "cloud" }));
      }
    }
    return map;
  }, [antigravityCloudEnabled, cloudSessions, cloudSnapshots]);
  // Group by › Core (frame-sidebar-nav-groups.jsx): the sections of the Code list, one per core: the running one, the cores
  // whose sessions it lists, the ones Import Core added (while set up here). A session's core is its row's.
  const navCoreOfSession = useMemo(() => {
    const running = sessionsCoreRef.current;
    const cores = new Map(codeSessions.map((session) => [session.id, foreignCoreOf(session, running) ?? running]));
    if (antigravityCloudEnabled) {
      for (const cs of cloudSessions) cores.set(`cloud:${cs.id}`, "antigravity");
    }
    return (id) => cores.get(id) ?? (typeof id === "string" && id.startsWith("cloud:") ? "antigravity" : null);
  }, [codeSessions, sessionsLoaded, antigravityCloudEnabled, cloudSessions]);
  const installedCores = useMemo(() => (Array.isArray(moveListing?.cores) ? new Set(moveListing.cores.filter((core) => core.installed === true).map((core) => core.id)) : null), [moveListing]);
  const allNavCores = useMemo(() => sidebarCoreList({ running: sessionsCoreRef.current ?? null, sessions: allCodeSessions,
    coreOf: (session) => foreignCoreOf(session, sessionsCoreRef.current) ?? sessionsCoreRef.current ?? null,
    added: sidebarCores, hidden: hiddenCores, installed: installedCores, nameOf: coreLabel }), [allCodeSessions, sessionsLoaded, sidebarCores, hiddenCores, installedCores]);
  const navCores = useMemo(() => (hideOtherCores
    ? sidebarCoreList({ running: sessionsCoreRef.current ?? null, sessions: codeSessions, coreOf: (session) => navCoreOfSession(session.id),
      added: [], installed: installedCores, nameOf: coreLabel })
    : allNavCores), [hideOtherCores, codeSessions, sessionsLoaded, navCoreOfSession, installedCores, allNavCores]);
  // Added cores are listed once the cores list says they are still set up here. D-10 (ui-display-bugcheck 12-10): the
  // list is fetched on connect even with no added core, so a launch's first session menu already has "Continue in"
  // instead of growing it after opening.
  useEffect(() => { if (boot?.connected) void loadMoveCores().catch(() => {}); }, [boot?.connected, sidebarCores.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each core's catalog as it last reported it: a move to a core that is not running offers its models from it
  // (OpenCode: Continue in › OpenCode › provider › model).
  useEffect(() => { if (boot?.connected && models.length) rememberCoreCatalog(globalThis.localStorage, coreEngine(boot.core), models); }, [boot?.connected, boot?.core, models]);
  const backgroundWorkIdsKey = useMemo(() => {
    if (boot?.connected === false || state.connected === false) return "";
    const ids = new Set();
    if (current && backgroundWorkRunning) ids.add(current);
    for (const run of workflowRuns) if (run?.threadId && run.status === "running") ids.add(run.threadId);
    for (const [sid, bg] of Object.entries(state.background || {})) {
      if (sid === current || bg?.connectionId !== state.approvalConnectionId || !Array.isArray(bg.terminals) || !bg.terminals.length) continue;
      if (bg.terminals.some((t) => !["monitor", "monitor_mcp", "monitor_ws"].includes(t?.codeDesktop?.kind))) ids.add(sid);
    }
    for (const [sid, children] of Object.entries(state.childThreads || {})) {
      if (!Array.isArray(children) || !children.length || ids.has(sid)) continue;
      for (const cid of children) {
        if (state.threads?.[cid]?.source?.subAgent?.thread_spawn && (state.active?.[cid] || state.agentLifecycle?.[cid]?.status === "running")) {
          ids.add(sid);
          break;
        }
      }
    }
    return [...ids].sort().join("\0");
  }, [boot?.connected, state.connected, current, backgroundWorkRunning, workflowRuns, state.background, state.approvalConnectionId, state.childThreads, state.threads, state.active, state.agentLifecycle]);
  const backgroundWorkIds = useMemo(() => new Set(backgroundWorkIdsKey ? backgroundWorkIdsKey.split("\0") : []), [backgroundWorkIdsKey]);
  const navLocalSessions = useMemo(() => codeSessions.map((session) => officialLocalSession(session, sessionMetadata[session.id], officialSessionLive(session, { active: state.active, threadStatus: state.threadStatus, approvals: state.approvals, threadParents: state.threadParents }, { connected: boot?.connected !== false, hasBackgroundWork: backgroundWorkIds.has(session.id) }))),
    [codeSessions, sessionMetadata, state.active, state.threadStatus, state.approvals, state.threadParents, boot?.connected, backgroundWorkIds]);
  const cloudNavRecords = useMemo(() => {
    if (!antigravityCloudEnabled || !cloudSessions.length) return [];
    return cloudSessions.map((cs) => {
      const snap = cloudSnapshots[cs.id] ?? null;
      const isAwaiting = cs.status === "running" && !!(snap?.pendingPrompt || cs.toolConfirmationPending);
      const isRunning = cs.status === "running" && !isAwaiting && !!(snap?.responding ?? cs.responding);
      const title = cloudSessionTitle(cs, cloudTitles);
      return {
        sessionId: `cloud:${cs.id}`,
        cwd: "",
        originCwd: "",
        isRunning,
        turnRunning: isRunning,
        pendingToolPermissions: isAwaiting ? CLOUD_PENDING_PERMISSIONS : undefined,
        title,
        createdAt: cs.createdAt || Date.now(),
        lastActivityAt: cs.lastActivityAt || cs.createdAt || Date.now(),
        branch: cs.repos?.[0]?.branch || undefined,
        model: cs.model?.id || undefined,
        startedFromEnvironmentId: cs.environmentId || undefined,
        isArchived: false,
        isStarred: false,
      };
    });
  }, [antigravityCloudEnabled, cloudSessions, cloudSnapshots, cloudTitles]);
  // U-03: the Chat and Cowork sessions for the nav's LocalAgentModeSessions bridge (the merged rail's "Chats and tasks").
  const navAgentSessions = useMemo(() => surfaceSessions(sessions, "cowork", sessionMetadata).map((session) => officialAgentSession(session, sessionMetadata[session.id], officialSessionLive(session, { active: state.active, threadStatus: state.threadStatus, approvals: state.approvals, threadParents: state.threadParents }, { connected: boot?.connected !== false, hasBackgroundWork: backgroundWorkIds.has(session.id) }))),
    [sessions, sessionMetadata, state.active, state.threadStatus, state.approvals, state.threadParents, boot?.connected, backgroundWorkIds]);
  // The sidebar's list keeps its identity across renders: a fresh filter per render re-ran the sidebar's [sessionById]
  // effects on every keystroke, and their queued updates chained into React #185 under fast typing.
  const sidebarSessions = useMemo(() => {
    if (mode !== "code") return surfaceSessions(sessions, mode, sessionMetadata);
    if (!antigravityCloudEnabled || !cloudSessions.length) return codeSessions;
    const cloudEntries = cloudSessions.map((cs) => {
      const snap = cloudSnapshots[cs.id] ?? null;
      const isAwaiting = cs.status === "running" && !!(snap?.pendingPrompt || cs.toolConfirmationPending);
      const isRunning = cs.status === "running" && !isAwaiting && !!(snap?.responding ?? cs.responding);
      const title = cloudSessionTitle(cs, cloudTitles);
      return {
        id: `cloud:${cs.id}`,
        name: title,
        title,
        preview: title,
        cwd: "",
        createdAt: cs.createdAt || Date.now(),
        updatedAt: cs.lastActivityAt || cs.createdAt || Date.now(),
        archived: false,
        isCloud: true,
        cloudResponding: isRunning,
        cloudPendingPrompt: isAwaiting,
      };
    });
    return [...cloudEntries, ...codeSessions];
  }, [mode, codeSessions, sessions, sessionMetadata, antigravityCloudEnabled, cloudSessions, cloudSnapshots, cloudTitles]);
  const codeSessionFolders = useMemo(() => codeSessions.filter((session) => typeof session?.cwd === "string" && session.cwd).map((session) => ({ id: session.id, cwd: session.cwd })), [codeSessions]);
  const codeSessionFoldersKey = JSON.stringify(codeSessionFolders);
  const [recentFolderFields, setRecentFolderFields] = useState(null), [detectedProjects, setDetectedProjects] = useState(null);
  const startReady = recentFoldersEnabled && recentFolderFields !== null && detectedProjects !== null && savedEnvironments.ready;
  // Pending requests by owning session: they mark it awaiting and give the start card's ask (question / permission).
  const startCardSessions = useMemo(() => startSessions(codeSessions, {
    metadata: sessionMetadata, fields: recentFolderFields, active: state.active, errors: state.errors,
    approvals: state.approvals.map(approval => ({ sessionId: ownerThreadId(state, approval.params?.threadId), method: approval.method })),
  }), [codeSessions, sessionMetadata, recentFolderFields, state.active, state.errors, state.approvals, state.threadParents]);
  useEffect(() => {
    if (!recentFoldersEnabled) return;
    let live = true, lastReadAt = 0;
    const activeWindow = () => document.visibilityState === "visible" && (typeof document.hasFocus !== "function" || document.hasFocus());
    const read = () => {
      lastReadAt = Date.now();
      call("recent-folder-sessions", { sessions: codeSessionFolders })
        .then((fields) => { if (live) setRecentFolderFields(fields && typeof fields === "object" ? fields : {}); })
        .catch(() => { if (live) setRecentFolderFields((value) => value ?? {}); });
    };
    const readIfStale = () => { if (activeWindow() && Date.now() - lastReadAt >= RECENT_FOLDER_REFRESH_MS) read(); };
    read();
    const timer = setInterval(() => { if (activeWindow()) read(); }, RECENT_FOLDER_REFRESH_MS);
    window.addEventListener("focus", readIfStale);
    document.addEventListener("visibilitychange", readIfStale);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", readIfStale);
      document.removeEventListener("visibilitychange", readIfStale);
    };
  }, [recentFoldersEnabled, codeSessionFoldersKey]);
  useEffect(() => {
    if (!recentFoldersEnabled) return;
    let live = true, lastReadAt = 0;
    const activeWindow = () => document.visibilityState === "visible" && (typeof document.hasFocus !== "function" || document.hasFocus());
    const read = () => {
      lastReadAt = Date.now();
      call("detected-projects")
        .then((list) => { if (live) setDetectedProjects(Array.isArray(list) ? list : []); })
        .catch(() => { if (live) setDetectedProjects((value) => value ?? []); });
    };
    const readIfStale = () => { if (activeWindow() && Date.now() - lastReadAt >= RECENT_FOLDER_REFRESH_MS) read(); };
    read();
    const timer = setInterval(() => { if (activeWindow()) read(); }, RECENT_FOLDER_REFRESH_MS);
    window.addEventListener("focus", readIfStale);
    document.addEventListener("visibilitychange", readIfStale);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", readIfStale);
      document.removeEventListener("visibilitychange", readIfStale);
    };
  }, [recentFoldersEnabled]);
  const recentFolderList = useMemo(() => {
    const list = recentFolders({ sessions: withRecentFolderFields(codeSessions, recentFolderFields || {}), detectedProjects: detectedProjects || [], current: workdir, dismissedAt: dismissedRecentFolders });
    return { rows: recentFolderRows(list, workdir), browseDirectly: folderPickerBrowsesDirectly(list, { loading: recentFolderFields === null || detectedProjects === null }) };
  }, [codeSessions, recentFolderFields, detectedProjects, workdir, dismissedRecentFolders]);
  // A Recent pick goes the way a browsed folder does (cc43287c9 FZ P → onSelectFolder; shared-75 ccd-session-store
  // persists selectedFolder): main.cjs 'folder' with the path saves it as config.cwd, so New session and a relaunch
  // reopen in it.
  // `open`: the ⌘K palette's Projects row, which also opens a New session in that folder (after the folder is set, so
  // openSession(null) restores it rather than the previous one).
  const pickRecentFolder = (dir, { open = false } = {}) => {
    const surface = modeRef.current;
    call("folder", { surface, path: dir }).then(async (saved) => {
      if (!saved || surface !== modeRef.current) return;
      if (surface === 'code') await savedEnvironments.run({ op: 'select', id: null });
      surfaceFolders.current[surface] = saved;
      if (surface !== "code") setBoot(previous => ({ ...previous, config: { ...previous.config, surfaceFolders: { ...previous.config.surfaceFolders, [surface]: saved } } }));
      setCwd(saved);
      if (open) (navigateRef.current ?? navigate)(null);
    }).catch((e) => setError(e.message));
  };
  const selectSavedEnvironment = async id => {
    try {
      await savedEnvironments.run({ op: 'select', id });
    } catch (reason) { setError(reason?.message ? t(reason.message) : String(reason)); }
  };
  const refreshCloudStatus = useCallback(() => (
    cloudApi
      ? cloudApi.call("status", { force: true }).then((res) => { if (res) setCloudStatus(res); return res; }).catch(() => null)
      : Promise.resolve(null)
  ), [cloudApi]);
  const startAntigravityCloudSession = async ({ prompt = "", continueLatest = false, environment = null, stay = false } = {}) => {
    if (!cloudApi) {
      setError(t("Antigravity Cloud terminal is not available in this window."));
      return null;
    }
    if (cloudStartingRef.current || cloudStarting) return null;
    cloudStartingRef.current = true;
    const targetEnv = environment ?? selectedCloudEnvironment ?? {
      id: ANTIGRAVITY_CLOUD_DEFAULT_ID,
      name: t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL),
      target: { kind: "cloud", worker: { type: "environment", id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [] },
    };
    const details = cloudEnvironmentDetails(targetEnv);
    setCloudStarting(true);
    setError("");
    try {
      const result = await cloudApi.call("start", {
        environmentId: details.id,
        environmentName: details.name,
        project: details.project,
        repos: details.repos,
        continueLatest,
        prompt,
        model: model || "",
        effort: effort || "",
        permission: effectivePermission || "",
      });
      if (!details.isDefault) {
        void savedEnvironments.run({ op: "used", id: details.id }).catch(() => {});
      }
      if (result?.session) {
        setCloudSessions((list) => upsertCloudSession(list, result.session));
        if (result.snapshot) {
          setCloudSnapshots((prev) => ({ ...prev, [result.session.id]: result.snapshot }));
        }
        if (!stay) {
          const cloudKey = `cloud:${result.session.id}`;
          const at = historyAtRef.current;
          const recordLeft = withLeftHomeRecorded(at);
          setHistory((h) => [...recordLeft(h).slice(0, at + 1), cloudKey]);
          setHistoryAt(at + 1);
          setActiveCloudSessionId(result.session.id);
          noteSessionSwitch(cloudKey);
          const firstToken = typeof prompt === "string" ? prompt.trim().split(/\s+/)[0].toLowerCase() : "";
          if (CLOUD_SLASH_COMMANDS.has(firstToken)) {
            openCloudTerminalTile(result.session.id, { pickerHint: firstToken });
          }
        }
        return result.session;
      }
      return null;
    } catch (reason) {
      setError(reason?.message ? t(reason.message) : String(reason));
      return null;
    } finally {
      cloudStartingRef.current = false;
      setCloudStarting(false);
    }
  };
  const sendAntigravityCloudPrompt = async (id, text, { clearDraft = false } = {}) => {
    if (!cloudApi || !id) return;
    const clean = typeof text === "string" ? text.trim() : "";
    if (!clean) return;
    setCloudSending(true);
    setError("");
    try {
      const result = await cloudApi.call("send", { id, text: clean });
      if (result?.snapshot) {
        setCloudSnapshots((prev) => ({ ...prev, [id]: result.snapshot }));
      }
      if (result?.interactive) {
        const cmd = clean.startsWith("/") ? clean.split(/\s+/)[0] : true;
        openCloudTerminalTile(id, { pickerHint: cmd });
      } else if (clearDraft) {
        transcriptRef.current?.jumpToLatest?.();
      }
      if (clearDraft) {
        setCloudDrafts((prev) => ({ ...prev, [id]: "" }));
      }
    } catch (reason) {
      setError(reason?.message ? t(reason.message) : String(reason));
    } finally {
      setCloudSending(false);
    }
  };
  const openCloudTerminalAndSend = (id, cmd) => {
    if (!id || !cmd) return;
    const hint = typeof cmd === "string" && cmd.startsWith("/") ? cmd.split(/\s+/)[0] : true;
    openCloudTerminalTile(id, { pickerHint: hint });
    void sendAntigravityCloudPrompt(id, cmd, { clearDraft: false });
  };
  const interruptAntigravityCloudSession = async (id) => {
    if (!cloudApi || !id) return;
    setCloudStopping((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await cloudApi.call("interrupt", { id });
      if (!res?.ok) {
        setCloudStopping((prev) => {
          if (!prev[id]) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    } catch (reason) {
      setCloudStopping((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setError(reason?.message ? t(reason.message) : String(reason));
    }
  };
  const respondAntigravityCloudPrompt = async (id, opts = {}) => {
    if (!cloudApi || !id) return;
    try {
      await cloudApi.call("respond", { id, ...opts });
    } catch (reason) {
      setError(reason?.message ? t(reason.message) : String(reason));
    }
  };
  const restartAntigravityCloudSession = async (id, { continueLatest = false } = {}) => {
    if (!cloudApi || !id) return;
    if (cloudRestartingRef.current.has(id)) return;
    cloudRestartingRef.current.add(id);
    setCloudRestarting((prev) => ({ ...prev, [id]: true }));
    setError("");
    try {
      const result = await cloudApi.call("restart", {
        id,
        continueLatest,
        model: model || "",
        effort: effort || "",
        permission: effectivePermission || "",
      });
      if (result?.session) {
        setCloudSessions((list) => upsertCloudSession(list, result.session));
        if (result.snapshot) {
          setCloudSnapshots((prev) => ({ ...prev, [result.session.id]: result.snapshot }));
        }
      }
    } catch (reason) {
      const msg = reason?.message ? String(reason.message) : String(reason);
      if (!/Cloud session restart cancelled/i.test(msg)) {
        setError(reason?.message ? t(reason.message) : msg);
      }
    } finally {
      cloudRestartingRef.current.delete(id);
      setCloudRestarting((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };
  const closeAntigravityCloudSession = async (id) => {
    if (!cloudApi || !id) return;
    try {
      const nextActive = nextCloudSessionIdAfterRemoval(cloudSessionsRef.current, id);
      await cloudApi.call("close", { id });
      setCloudSessions((list) => list.filter((entry) => entry.id !== id));
      setCloudSnapshots((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, id)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCloudDrafts((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, id)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCloudStopping((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, id)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      cleanupCloudSessionUiState(id);
      setActiveCloudSessionId((prev) => (prev === id ? nextActive : prev));
    } catch (reason) {
      setError(reason?.message ? t(reason.message) : String(reason));
    }
  };
  const editSavedEnvironment = id => {
    closeMenu();
    const editing = id ? savedEnvironments.environments.find(row => row.id === id) : null;
    if (id && !editing) { setError(t('This environment no longer exists.')); return; }
    setEnvironmentEditor(editing
      ? { editing }
      : selectedCloudEnvironment && antigravityCloudEnabled
        ? { initialTarget: { kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [] }, initialSettings: {} }
        : { initialTarget: { kind: 'local', cwd: workdir || '', additionalFolders }, initialSettings: { worktree, branch: branchCheckoutTarget(workspaceInfo) || undefined } });
  };
  const editCloudSessionEnvironment = (cloudSession) => {
    closeMenu();
    const envId = cloudSession?.environmentId;
    const isSaved = envId && envId !== ANTIGRAVITY_CLOUD_DEFAULT_ID;
    const editing = isSaved ? savedEnvironments.environments.find((row) => row.id === envId) : null;
    if (editing) {
      setEnvironmentEditor({ editing });
      return;
    }
    setEnvironmentEditor({
      initialTarget: {
        kind: "cloud",
        worker: { type: "environment", id: ANTIGRAVITY_CLOUD_WORKER_PREFIX },
        repos: Array.isArray(cloudSession?.repos) ? cloudSession.repos : [],
        ...(cloudSession?.project ? { project: cloudSession.project } : {}),
      },
      initialSettings: {},
    });
  };
  // W14-code r3 r3-shared-02: cc43287c9 c8 through h2 (`shortcutsActive: s?.chords?.active`, hse `de = t && O`: the picker
  // is shown and its pane ownsGlobalShortcuts; shared-46 qL `gate: "sessionPresets"`): on the Code start page of the
  // focused side, ⌘⌥1…9 picks the picker's Nth place and ⌘⌥0 opens New environment (source-environment-menu.jsx).
  const environmentChords = useEnvironmentChords({ environments: savedEnvironments.environments, starred: savedEnvironments.starred,
    selectedId: selectedCloudEnvironment && !isDefaultCloudSelected ? selectedCloudEnvironment.id : selectedEnvironment?.id,
    onSelect: selectSavedEnvironment, onLocal: () => selectSavedEnvironment(null),
    onCloud: () => selectSavedEnvironment(ANTIGRAVITY_CLOUD_DEFAULT_ID),
    cloudEnabled: antigravityCloudEnabled, cloudSelected: isDefaultCloudSelected,
    onNew: () => editSavedEnvironment(null),
    shortcutsActive: mode === "code" && section === "new" && !current && !cloudViewActive && splitActive && savedEnvironments.ready && hostGrowthBookFlag("claudeai_cc_epitaxy_session_presets_main"),
    menu: { rootPopup: () => (menu?.kind === "home-environment" ? document.querySelector(".smenu-popup.environment-picker-popup") : null), close: closeMenu } });
  // W14-code r8 gen-final-8 review fix: cc43287c9 Dle `$i = yte({onRequestComposerFocus: ht, isPanelActive: Mt,
  // keyboardOnly: !0})` (c227f4d5e K6), the presets environment bar's picker and folder menu finalFocus (menuContent's
  // "home-environment" / "home-folder"), mapped onto the host finalFocus by composer-final-focus-model.mjs.
  const composerFinalFocus = useComposerFinalFocus({ onRequestComposerFocus: () => textarea.current?.focus(), isPanelActive: splitActive, keyboardOnly: true });
  const dismissRecentFolder = (dir) => {
    const withDismissed = (dismissed) => setBoot((b) => (b ? { ...b, config: { ...b.config, dismissedRecentFolders: dismissed } } : b));
    withDismissed({ ...(dismissedRecentFolders || {}), [dir]: Date.now() });
    call("dismiss-recent-folder", { path: dir }).then(withDismissed).catch(actionFailed("dismiss-recent"));
  };
  // Branch picker order (cc43287c9 :12062-12071): the default branch first, the rest by localeCompare.
  const branchChoices = useMemo(() => {
    const branches = workspaceInfo?.branches || [];
    return sortBranches(branches, defaultBranch({ originHead: workspaceInfo?.originHead, branches }));
  }, [workspaceInfo]);
  // w13-chatfn-attachments (C5): in a Chat session a staged PDF / Word / RTF / HTML / ODT file is converted to text by the
  // main process (convert-document) and sent as that text (attachmentInputs); a refusal leaves it a file reference. Until
  // the answer the send is held (source-composer.jsx attachmentsReady, w13-close-chat-composer). C6: from 80 of the 100 images the chat
  // says so once per conversation and state (shared-7 Cv; the composer band below, ChatImageLimitNotice). C2: Fs's capture.
  const conversionsInFlight = useRef(new Set());
  useEffect(() => {
    for (const entry of pendingConversions(attachments, { surface: mode, inFlight: conversionsInFlight.current })) {
      conversionsInFlight.current.add(entry.id);
      call("convert-document", { path: entry.path }).catch(() => ({ ok: false, reason: "unreadable" }))
        .then((result) => setAttachments((entries) => entries.map((item) => (item.id === entry.id ? { ...item, ...conversionPatch(result) } : item))))
        .finally(() => conversionsInFlight.current.delete(entry.id));
    }
  }, [attachments, mode]);
  // w13-close-chat-composer (chatfn-attachments-03): Cv's warning is the composer band (ChatImageLimitNotice, below the
  // composer's beforeComposer slot), dismissed per conversation in localStorage, not a toast.
  const chatImageNotice = mode === "chat" ? imageLimitNotice(conversationImageCount({ items, entries: attachments })) : null;
  const captureScreenshot = () =>
    call("capture-screenshot")
      .then((file) => stageAttachments((entries) => {
        const staged = stageFiles(entries, [file], { imagesAllowed, imageNotice });
        let next = staged.entries;
        for (const entry of staged.added) if (entry.kind === "image") next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
        return { entries: next, notices: staged.notices };
      }))
      // r4-composer-07: c752b32f8 `n(formatMessage("Could not capture screen.", uGOETn5bfV), {error, messageForLogging})`,
      // n = addError.
      .catch((error) => { console.warn("Could not capture screen", error); codeDanger(t("Could not capture screen.")); });
  // Add → "Add files or photos": the dialog returns stat facts; images are
  // referenced by path (preview from the file), other files become mentions.
  attachRef.current = () => attach();
  const attach = () =>
    call("attachments")
      .then((files) => {
        if (!files?.length) return;
        stageAttachments((entries) => {
          const staged = stageFiles(entries, files, { imagesAllowed, imageNotice });
          let next = staged.entries;
          for (const entry of staged.added) if (entry.kind === "image") next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
          return { entries: next, notices: staged.notices };
        });
      })
      .catch((e) => setError(e.message));
  // Skill chips: selecting a skill (Add menu, a plugin's skill row or Settings › Skills "Use in message") replaces
  // any skill chip in the draft and puts the picked one plus a space at its start (c099c328d-CbkcmYSW.js:7926-7940
  // B → wv), not an attachment pill; that leading chip becomes the {type:"skill"} input on submit (composerInput).
  // Focus follows once Settings has let go of the window.
  const applySkill = useCallback((item) => {
    const name = item.skillName || item.name || item.label;
    const row = customizeStore.getSnapshot().skills.skills.find((skill) => skill.path === item.path);
    textarea.current?.insertSkill?.({ id: name, description: item.description || row?.description || "", argumentHint: item.argumentHint || "" });
    setSettings(false);
    requestAnimationFrame(() => textarea.current?.focus());
  }, []);
  const addSkills = useMemo(() => ({
    loading: customizeSnapshot.skills.status === "loading",
    items: skillMenuItems(offeredSkills.filter((row) => !row.pluginId)),
  }), [customizeSnapshot.skills]);
  const addPlugins = useMemo(() => ({
    loading: customizeSnapshot.plugins.status === "loading" || customizeSnapshot.skills.status === "loading",
    groups: pluginMenuGroups(customizeSnapshot.plugins.rows, customizeSnapshot.skills.skills),
  }), [customizeSnapshot.plugins, customizeSnapshot.skills]);
  // w12b-slash-plugin-groups: us's rows over those groups (customize-model pluginMenuRows, 3.6556.2 c752b32f8).
  const addPluginRows = useMemo(() => pluginMenuRows(addPlugins.groups).items, [addPlugins.groups]);
  // Settings › Customize props: `call` is module-level, so these stay stable
  // across App re-renders. An unstable `call` would re-run PluginsPage's
  // plugin/read effect (and reset its detail) on every streamed token.
  const customizeCall = useCallback((payload) => call("customize", payload), []);
  const customizeOpenExternal = useCallback((url) => call("external", { url }), []);
  const customizeReveal = useCallback((target) => call("reveal-item", { path: target }).catch(actionFailed("reveal-file")), []);
  const toolSelection = boot?.core?.capabilities?.toolSelection === true;
  useEffect(() => {
    // w13-close-main-process: a Chat conversation (or the New chat) reads it as it opens, so its Web search row, the
    // recommended tools and the web search nudge (chat-tools-model.mjs searchSupport) aren't "loading" until + is opened.
    if ((menu?.kind !== "add" && section !== "projects" && mode !== "chat") || !toolSelection) return; // w13-chatfn-tools: the project page's recommended tools read it too
    let live = true;
    call("tools-list").then(result => { if (live) setToolsCatalog(result); }, () => {});
    return () => { live = false; };
  }, [menu?.kind, section === "projects", toolSelection, mode === "chat" ? current ?? "new" : null]);
  // The tools the open session (or the New draft) turns off, and switching them: a session's set is saved by
  // main (config.threadTools) and reaches the core with its next message.
  const toolProfiles = normalizeProfiles(boot?.config?.toolProfiles);
  const sessionTools = current ? normalizeSelection(boot?.config?.threadTools?.[current])
    : draftTools !== undefined ? draftTools : defaultProfile(boot?.config)?.tools ?? null;
  function setSessionTools(next) {
    if (!current) { setDraftTools(normalizeSelection(next)); return; }
    const threadId = current;
    call("thread-tools", { threadId, tools: next }).then(saved => setBoot(value => {
      if (!value?.config) return value;
      const threadTools = { ...value.config.threadTools };
      if (saved) threadTools[threadId] = saved; else delete threadTools[threadId];
      return { ...value, config: { ...value.config, threadTools } };
    })).catch(e => setError(e.message));
  }
  // w13-chatfn-tools (chatfn-23): the project page's recommended tools (c9b54eb90 pe / ye adapters,
  // source-project-v3-adapters.jsx): this machine's search support and customize connectors, the New chat's switches
  // (chat-tools-model.mjs recommendedToolsChange → the New chat's settings, its tool selection, a connector's switch).
  const projectTools = section === "projects" ? {
    support: searchSupport({ codexNative: coreForEngine(boot?.core?.engine).id === "codex" && !coreSupports(boot?.core, "permissionHints"), toolSelection, catalog: toolsCatalog }),
    thinking: models.some((m) => (m.supportedReasoningEfforts?.length ?? 0) > 0),
    connectors: (customizeSnapshot.mcp?.rows || []).filter((row) => !row.blocked).map((row) => ({ name: row.name, title: row.title, connected: row.kind === "connected", connecting: row.kind === "connecting",
      enabled: (customizeSnapshot.mcpConfig?.status === "ready" ? customizeSnapshot.mcpConfig.servers?.[row.name]?.enabled : row.kind !== "disabled") !== false })),
    settings: chatSettingsFor(boot?.config?.chatTools, null), selection: draftTools !== undefined ? draftTools : defaultProfile(boot?.config)?.tools ?? null,
    globalMode: boot?.config?.codexWebSearch ?? null,
    apply: (change) => {
      if (change.selection !== undefined) setDraftTools(normalizeSelection(change.selection));
      if (Object.keys(change.settings).length) call("chat-tools", { op: "set", threadId: null, settings: change.settings })
        .then((store) => setBoot((value) => (value?.config ? { ...value, config: { ...value.config, chatTools: store } } : value)), (e) => setError(e.message));
      for (const { name, on } of change.connectors) customizeStore.setMcpEnabled(name, on).catch((e) => setError(e.message));
    },
  } : undefined;
  // w13-chatfn-tools (chatfn-39): a Chat conversation's Extended thinking switch in the model menu (shared-7 vw rows,
  // chat-tools-model.mjs chatThinkingSection): kept as its paprika_mode ("chat-tools" set), applied as the model effort.
  const chatThinking = mode === "chat" ? chatThinkingSection({ levels: efforts, settings: chatSettingsFor(boot?.config?.chatTools, current || null), label: (message) => t(message.defaultMessage) }) : null;
  function toggleChatThinking(next) {
    const change = toggleThinking({ levels: efforts, mode: next });
    if (change.effort) pickEffort(change.effort);
    call("chat-tools", { op: "set", threadId: current || null, settings: change.settings })
      .then((store) => setBoot((value) => (value?.config ? { ...value, config: { ...value.config, chatTools: store } } : value)), (e) => setError(e.message));
  }
  function applyToolProfile(profile) {
    setSessionTools(profile?.tools ?? null);
    if (profile?.model && models.some(m => m.model === profile.model)) preference("model", profile.model);
    if (profile?.permission) bypassMode.select(profile.permission);
  }
  // gH Iv: the draft folder's GitHub issue availability, asked for each draft folder and again as the Add menu opens
  // (gh's sign-in can change meanwhile), so the row is in place when the menu shows.
  const addMenuOpen = menu?.kind === "add";
  useEffect(() => {
    if (current || !issueFolder) return undefined;
    let live = true;
    Promise.resolve(call("github-issues", { operation: "status", cwd: issueFolder })).then(
      (value) => { if (live && value && typeof value === "object") setIssueStatus({ folder: issueFolder, available: value.available === true, unavailableReason: value.unavailableReason ?? null, repo: value.repo ?? null }); },
      () => { if (live) setIssueStatus({ folder: issueFolder, available: false, unavailableReason: null, repo: null }); });
    return () => { live = false; };
  }, [addMenuOpen, current, issueFolder]);
  useEffect(() => {
    if (menu?.kind !== "add") return;
    customizeStore.loadSkills({ cwd: workdir || cwd });
    customizeStore.loadPlugins({ cwd: workdir || cwd });
    if (boot?.connected) customizeStore.loadMcp({ cwd: workdir || cwd, threadId: current ?? null });
    // A native core's connector on/off states, for the Connectors submenu's switches.
    if (boot?.connected && customizeCore(boot?.core).connectorSettings) customizeStore.loadMcpConfig({ cwd: workdir || cwd });
  }, [menu?.kind, workdir, cwd]);
  // The '/' list needs the skills too: a draft that starts with '/' loads them (cached per cwd by the store).
  const slashDraft = draft.startsWith("/");
  useEffect(() => {
    if (slashDraft && boot?.connected) customizeStore.loadSkills({ cwd: workdir || cwd });
  }, [slashDraft, boot?.connected, workdir, cwd]);
  // Settings › DeepSeek "Restart" (and its privacy switches): the Reconnect path restarts the core. W14-code r5-shared-01:
  // Customize has no restart control; a change the core loads on start waits for the next new session (main.cjs coreRestart).
  const reconnectRef = useRef(null);
  reconnectRef.current = reconnect;
  const customize = useMemo(() => ({ store: customizeStore, threadId: current, cwd: workdir || cwd, call: customizeCall,
    onUseSkill: applySkill, onOpenExternal: customizeOpenExternal, onRevealPath: customizeReveal, onRestartCore: () => reconnectRef.current?.(),
    // Customize › Skills › Add › "Record your screen" (shared-6 wz, customize_skills_add): a new session, as the original's cowork_new.
    watchRecord: watchRecord.available ? { isStarting: watchRecord.isStarting, start: () => watchRecord.tryStart("customize_skills_add", { newSession: true }) } : null }),
    [current, workdir, cwd, customizeCall, applySkill, customizeOpenExternal, customizeReveal, watchRecord.available, watchRecord.isStarting, watchRecord.tryStart]);
  // shared-21 IO (sidebar-rows.js:8597-8613): the tV header identity + org line and the pw footer
  // `identity · orgPrimary` (account-label-model.mjs); no invented user without a preferred name.
  // boot.core outlives a disconnect (a crash, a reconnect in progress); before the first connect, the chosen core.
  const accountLines = accountIdentity(displayName, boot?.account, boot?.core || boot?.config?.core || undefined);
  // The footer button (shared-19 E0, user ruling 2026-10-18): initials avatar, first name, `· plan` (accountFooter).
  const accountButton = accountFooter(displayName, boot?.account, boot?.core || boot?.config?.core || undefined);
  // shared-2 commitSidebarWidth (qm clamp): the handle calls this once per
  // drag end / key press, so each commit is exactly one settings write; the
  // live drag only moves --df-sidebar-width on the root.
  const saveWidth = (w) => {
    if (NO_SIDEBAR) return;
    const next = clampSidebarWidth(w);
    setSidebarWidth(next);
    call("settings", { sidebarWidth: next }).catch(() => {});
  };
  // shared-2 dframe-store persists collapsed beside sidebarWidth: one settings
  // write per actual change, which also relabels View > Hide/Show Sidebar.
  const setSidebarCollapsed = (next) => {
    // A session popout has no sidebar, and its keys must not change the main window's saved state.
    if (NO_SIDEBAR || collapsedRef.current === next) return;
    collapsedRef.current = next;
    clearTimeout(peekTimer.current);
    setPeek((previous) => ({ ...previous, hovering: false, peeked: false }));
    setCollapsed(next);
    call("settings", { sidebarCollapsed: next }).catch(() => {});
  };
  // F08 collapsed hover peek. shared-19 Nh: a mouse pointerenter on the 'Show sidebar' trigger, the peek
  // bridge or the card opens it (setHovering: hovering + peeked); leaving starts the 180ms Ah grace, which
  // waits while a menu is open or a text field in the card has focus. Mh: a navigation closes it and,
  // when focus was in the card, returns focus to the trigger; Escape (Nb) closes it and focuses the trigger.
  // W12 frame: no trigger geometry is measured any more; since w11-frame-root-cont the drawer is laid out by the
  // loaded shared-styles [data-collapsed] rules, and nothing read the old top/left/bridge fields.
  const peekTimer = useRef(null), peekState = useRef(peek);
  peekState.current = peek;
  const peekTrigger = () => document.querySelector('.df-collapsed-chrome button[aria-controls="frame-peek-popover"]');
  // The frame is collapsed by the stored preference or by the narrow viewport (shared-2 Dg).
  const frameCollapsed = () => collapsedRef.current || narrowRef.current;
  const peekEnter = (event) => {
    if (event.pointerType !== "mouse" || !frameCollapsed()) return;
    clearTimeout(peekTimer.current); peekTimer.current = null;
    setPeek((previous) => previous.hovering ? previous : { ...previous, hovering: true, peeked: true });
  };
  // shared-2 toggleCollapsed while Dg (narrow): {hovering: true, peeked: true}.
  const openPeek = () => {
    clearTimeout(peekTimer.current); peekTimer.current = null;
    setPeek((previous) => ({ ...previous, hovering: true, peeked: true }));
  };
  const peekLeave = (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(peekTimer.current);
    const settle = () => {
      const active = document.activeElement;
      const typing = active instanceof HTMLElement && (active.matches("input, textarea") || active.isContentEditable)
        && !!document.getElementById("frame-peek-popover")?.contains(active);
      if (document.querySelector('[role="menu"]') || typing) { peekTimer.current = setTimeout(settle, 180); return; }
      peekTimer.current = null;
      setPeek((previous) => previous.hovering ? { ...previous, hovering: false } : previous);
    };
    peekTimer.current = setTimeout(settle, 180);
  };
  const closePeek = ({ focusTrigger = false } = {}) => {
    if (!frameCollapsed() || !peekState.current.hovering) return false;
    clearTimeout(peekTimer.current); peekTimer.current = null;
    const active = document.activeElement;
    if (focusTrigger || (document.getElementById("frame-peek-popover")?.contains(active) && !active?.matches?.("input, textarea"))) peekTrigger()?.focus();
    setPeek((previous) => ({ ...previous, hovering: false }));
    return true;
  };
  useEffect(() => () => clearTimeout(peekTimer.current), []);
  // shared-2 setIsNarrowViewport resets the peek (wg) on entering the narrow viewport; leaving it docks
  // or collapses from the stored preference with the card closed.
  // shared-52 setIsCuDocked(true) resets it the same way (Lm), also when the window was narrow already; undocking doesn't.
  useEffect(() => {
    clearTimeout(peekTimer.current); peekTimer.current = null;
    setPeek((previous) => previous.hovering || previous.peeked ? { ...previous, hovering: false, peeked: false } : previous);
  }, [narrowViewport]);
  useEffect(() => {
    if (!cuDocked) return;
    clearTimeout(peekTimer.current); peekTimer.current = null;
    setPeek((previous) => previous.hovering || previous.peeked ? { ...previous, hovering: false, peeked: false } : previous);
  }, [cuDocked]);
  // SB-0 / H11 (round4 wave8b sidebar): the main window's frame (generated/frame-sidebar, titlebar-frame, frame-sidebar-nav)
  // reads the official frame store shared-92 Y (cds-core store_shared92_Y), not a host store. main.jsx drives Y with Y's own
  // actions from its sidebar model (the stored preference and width of its settings, the peek, the narrow viewport and the
  // computer-use dock): setCollapsedPref / commitSidebarWidth / setSidebarFloor / setIsNarrowViewport / setIsCuDocked /
  // setHovering, resetTransients when the peek is gone; and follows what the sliced frame does to Y itself (cj and fO's
  // toggleCollapsed, ZA / rT's commitSidebarWidth / setCollapsedPref, the official closePeek / resetTransients): collapsed and
  // width go to its settings (setSidebarCollapsed / saveWidth, one write per change), hovering / peeked to its peek.
  const frameStoreDriven = side === 0 && !NO_SIDEBAR;
  const frameFollow = useRef(null);
  frameFollow.current = { setSidebarCollapsed, saveWidth, collapsed: collapsedRef.current, sidebarWidth };
  useLayoutEffect(() => { if (frameStoreDriven) officialFrameStore.getState().setCollapsedPref(!!collapsed); }, [frameStoreDriven, collapsed]);
  useLayoutEffect(() => {
    if (frameStoreDriven && officialFrameStore.getState().sidebarWidth !== sidebarWidth) officialFrameStore.getState().commitSidebarWidth(sidebarWidth);
  }, [frameStoreDriven, sidebarWidth]);
  useLayoutEffect(() => { if (frameStoreDriven) officialFrameStore.getState().setSidebarFloor(sidebarFloor); }, [frameStoreDriven, sidebarFloor]);
  useLayoutEffect(() => {
    if (frameStoreDriven && officialFrameStore.getState().isNarrowViewport !== (narrowMedia || paneSqueeze)) officialFrameStore.getState().setIsNarrowViewport(narrowMedia || paneSqueeze);
  }, [frameStoreDriven, narrowMedia, paneSqueeze]);
  useLayoutEffect(() => {
    if (frameStoreDriven && officialFrameStore.getState().isCuDocked !== cuDocked) officialFrameStore.getState().setIsCuDocked(cuDocked);
  }, [frameStoreDriven, cuDocked]);
  useLayoutEffect(() => {
    if (!frameStoreDriven) return;
    const frame = officialFrameStore.getState();
    if (peek.hovering) { if (!frame.hovering || !frame.peeked) frame.setHovering(true); }
    else if (frame.hovering) frame.setHovering(false);
    else if (!peek.peeked && frame.peeked && !frame.isResizing) frame.resetTransients();
  }, [frameStoreDriven, peek.hovering, peek.peeked]);
  useEffect(() => {
    if (!frameStoreDriven) return undefined;
    return officialFrameStore.subscribe((state, previous) => {
      const follow = frameFollow.current;
      if (state.collapsed !== previous.collapsed && state.collapsed !== follow.collapsed) follow.setSidebarCollapsed(state.collapsed);
      if (state.sidebarWidth !== previous.sidebarWidth && state.sidebarWidth !== follow.sidebarWidth) follow.saveWidth(state.sidebarWidth);
      if (state.hovering !== previous.hovering || state.peeked !== previous.peeked) {
        const shown = peekState.current;
        if (state.hovering === shown.hovering && state.peeked === shown.peeked) return;
        clearTimeout(peekTimer.current); peekTimer.current = null;
        setPeek((value) => ({ ...value, hovering: state.hovering, peeked: state.peeked }));
      }
    });
  }, [frameStoreDriven]);
  // shared-2 toggleCollapsed: while narrow (Dg) it opens or closes the peek card instead of the stored
  // preference. Used by ⌘B, View > Show/Hide Sidebar and the 'Show sidebar' trigger (Nb onClick Tb(r)).
  const toggleNarrowPeek = () => { if (peekState.current.hovering) closePeek(); else openPeek(); };
  const expandSidebar = () => { if (narrowRef.current) toggleNarrowPeek(); else setSidebarCollapsed(false); };
  // ⌘B and the View menu share one toggle; it is inert under Settings, action
  // dialogs, inline rename and What's New (their own key handling owns focus).
  toggleSidebarRef.current = () => {
    if (settings || actionDialog || rename || whatsNew) return;
    // W14-code fr2-04: 3.6556.2 shared-21 JD — `let n = qD(); Ay(e); let r = qD(); r === n || !di() || aee(r ? "Side
    // navigation shown" (xm9H1+AC8M) : "Side navigation hidden" (JNSxvxVBBp))`; qD = `!Yi(e) || e.hovering` (shown or
    // peeking), di = shared-52 $g (a sidebar body GI is mounted: here !NO_SIDEBAR on side 0).
    const hovering = !!peekState.current.hovering;
    const before = narrowRef.current ? hovering : !collapsedRef.current || hovering;
    const after = narrowRef.current ? !hovering : collapsedRef.current;
    if (after !== before && side === 0 && !NO_SIDEBAR) announcePolite(after ? t("Side navigation shown") : t("Side navigation hidden"));
    if (narrowRef.current) { toggleNarrowPeek(); return; }
    setSidebarCollapsed(!collapsedRef.current);
  };
  // ⌘⇧D / ⌘⇧F: the Changes toggle (cl) and the view menu's Files row exist only
  // for an open session in the chat section (SourceTitlebar `session &&
  // section === "new"`); Files also needs a workspace folder.
  paneShortcutRef.current = (kind) => {
    if (cloudViewActive) return;
    // B39: Preview also works on the New session page (its folder's browser; previewAvailable says when).
    // R2-topbar TT-02: Files too, where the New session page's titlebar offers it (filesAvailable).
    if (settings || actionDialog || rename || whatsNew || (!session && kind !== "preview" && !(kind === "files" && filesAvailable)) || section !== "new") return;
    // ⌘⇧Y toggleDiffFileList (pane-shortcuts.mjs fileListRoute; c936fcd42 ei/$r,
    // code-workspace.js:2230-2241): the focused (or only) Files pane's tree
    // (fileTreeToggleRef), else the open Changes pane's file list (diffTreeToggleRef,
    // registered while the column can show), else Changes opens with the list shown.
    if (kind === "file-list") {
      const route = fileListRoute({ filesOpen: openPanes.has("files") && !!fileTreeToggleRef.current, changesOpen: openPanes.has("changes"),
        focused: focusedPaneKind(), changesCanShow: !!diffTreeToggleRef.current });
      if (route === "files") fileTreeToggleRef.current?.();
      else if (route === "changes") diffTreeToggleRef.current?.();
      else if (route === "open-changes") { openPaneTile("changes"); if (!tileStore.getState().diffShowTree) tileStore.setGlobal({ diffShowTree: true }); }
      return;
    }
    if (kind === "files" && !workdir) return;
    if (kind === "preview" && !previewAvailable) return;
    // sidebar-titlebar r4-06: a Chat session has no Preview pane (no titlebar toggle either), so ⇧⌘P does nothing there.
    if (kind === "preview" && mode === "chat") return;
    // U-ALL-FIX-1126: nor does the Cowork new page (no session: c21f11e6d, the only Cowork host of the panes, is not mounted).
    if (kind === "preview" && mode === "cowork" && !current) return;
    togglePaneTile(kind);
  };
  // Official ce4f4374c "Transcript view" submenu (c360a9e1c Dm rows): radio
  // items, Thinking only when the session has reasoning, and a separated
  // "Make {mode} the default" row when the session's view differs from the
  // default. A pick runs the default-view nudge (pickSessionView, cc43287c9 jV / kV); no analytics.
  function transcriptViewSubmenu(sessionId) {
    if (!sessionId) return null;
    const transcriptItems = typeof sessionId === "string" && sessionId.startsWith("cloud:")
      ? (cloudSnapshots[sessionId.slice(6)]?.items || [])
      : (state.items[sessionId] || []);
    const rows = transcriptViewMenu({ sessionView: sessionViews[sessionId], defaultView: prefs.transcriptView,
      hasThinking: sessionHasThinking(transcriptItems) });
    return <SourceMenu.Submenu>
      <SourceMenu.SubmenuTrigger label={t("Transcript view")}>{t("Transcript view")}</SourceMenu.SubmenuTrigger>
      <SourceMenu.Popup label={t("Transcript view")}>
        <SourceMenu.Group>
          {rows.items.map(row => <SourceMenu.Item key={row.view} checked={row.checked} checkedRole="radio" data-transcript-view={row.view}
            onClick={() => { if (row.view !== rows.current) pickSessionView(sessionId, row.view, "view_menu"); }}>{t(row.label)}</SourceMenu.Item>)}
        </SourceMenu.Group>
        {rows.makeDefault && <>
          <SourceMenu.Separator />
          <SourceMenu.Item data-transcript-view-default={rows.makeDefault.view}
            onClick={() => { updatePreferences({ transcriptView: rows.makeDefault.view }).catch(actionFailed("save-preference")); }}>{/* U-17: cc43287c9 "Make {mode} the default" (41fOlD8UGe), mode = the view's own message */ t("Make {mode} the default", { mode: t(TRANSCRIPT_VIEW_LABELS[rows.makeDefault.view]) })}</SourceMenu.Item>
        </>}
      </SourceMenu.Popup>
    </SourceMenu.Submenu>;
  }

  const menuContent = () => {
    switch (menu.kind) {
      case "home-environment":
        // R3-home: the picker opens its own SearchablePopup (h2: the search field is the popup's fixed header).
        return <SourceSavedEnvironmentMenu popup={{ anchor: menu.anchor, side: ENV_MENUS[menu.kind].side, align: ENV_MENUS[menu.kind].align, label: t(ENV_MENUS[menu.kind].label), onClose: closeMenu,
          finalFocus: hostComposerFinalFocus(composerFinalFocus, menu.anchor) }}
          environments={savedEnvironments.environments} starred={savedEnvironments.starred}
          selectedId={selectedCloudEnvironment && !isDefaultCloudSelected ? selectedCloudEnvironment.id : selectedEnvironment?.id}
          cloudEnabled={antigravityCloudEnabled} cloudSelected={isDefaultCloudSelected}
          onCloud={() => selectSavedEnvironment(ANTIGRAVITY_CLOUD_DEFAULT_ID)}
          onSelect={selectSavedEnvironment} onEdit={editSavedEnvironment} onCreate={() => editSavedEnvironment(null)} onLocal={() => selectSavedEnvironment(null)}
          onStar={id => savedEnvironments.run({ op: 'star', id }).catch(reason => setError(reason?.message ? t(reason.message) : String(reason)))}
          onVariables={() => { closeMenu(); setLocalEnvOpen(true); }} error={savedEnvironments.error} chords={environmentChords}
          folders={<SourceRecentFolderMenu rows={recentFolderList.rows} onSelect={pickRecentFolder} onDismiss={dismissRecentFolder} onBrowse={folder} />} />;
      case "home-folder":
        // W14-code composer-01/02: 3.6556.2 cc43287c9 hse → P8 with the footer (Also included, Branch, Worktree) for the
        // presets environment bar (source-composer-folder-menu.jsx); the menu renders its own popup.
        return <SourceComposerFolderMenu popup={{ anchor: menu.anchor, side: ENV_MENUS[menu.kind].side, align: ENV_MENUS[menu.kind].align, label: t(ENV_MENUS[menu.kind].label), onClose: closeMenu, initialHighlight: menu.entry,
          finalFocus: hostComposerFinalFocus(composerFinalFocus, menu.anchor) }}
          rows={recentFolderList.rows} onSelectFolder={pickRecentFolder} onBrowse={folder}
          extraFolders={additionalFolders} onRemoveFolder={(dir) => setAdditionalFolders((list) => list.filter((item) => item !== dir))}
          checkout={workspaceInfo?.isRepo || workspaceInfo?.gitUnavailable ? { branch: workspaceInfo.branch || "", branches: workspaceInfo.isRepo ? branchChoices : [], branchDisabled: running || sending, onSelectBranch: selectBranch } : null}
          worktree={{ supported: !(running || sending), enabled: !!worktree, set: (value) => setWorktree(value) }} />;
      case "folder":
        // c360a9e1c-GPs-MV9u.js:6760-6830 Fp → Gt.Popup side bottom / align start, and :6555-6588 Ep: a Group
        // with GroupLabel 'Working directory' over the shared repo items (Ko/qo → gitRepoMenuItems).
        return (
          <SourceMenu.Group>
            <SourceMenu.GroupLabel>{t("Working directory")}</SourceMenu.GroupLabel>
            {gitRepoMenuItems({ openFolder: true, copyPath: true, openTerminal: true }).map((item) => <React.Fragment key={item.label}>
              {item.separatorBefore && <SourceMenu.Separator />}
              <SourceMenu.Item onClick={() => item.label === "Copy path" || item.label === t("Copy path")
                ? copyWithToast(workdir, t("Path copied to clipboard."))
                : item.label === "Open in terminal" ? openTerminalIn(workdir).catch(e => setError(e.message))
                : call("reveal-folder", { cwd: workdir }).catch(e => setError(e.message))}>{item.label === "Show in Finder" ? revealInFileManagerLabel() : t(item.label)}</SourceMenu.Item>
            </React.Fragment>)}
          </SourceMenu.Group>
        );
      case "cloud-origin": {
        const origin = menu.data;
        if (!origin) return null;
        const dotTone = origin.status === "disconnected"
          ? "bg-fill-danger"
          : origin.status === "waitingForYou"
            ? "bg-fill-warning"
            : origin.status === "connecting" || origin.status === "working"
              ? "bg-fill-accent"
              : "bg-fill-success";
        const accountDisplay = origin.account && origin.planTier
          ? `${origin.account} (${origin.planTier})`
          : origin.account || origin.planTier || "";
        const detailRows = [
          origin.environmentName ? { label: t("Environment"), value: origin.environmentName } : null,
          accountDisplay ? { label: origin.account ? t("Account") : t("Plan"), value: accountDisplay } : null,
          origin.project ? { label: t("Project"), value: origin.project } : null,
          origin.statusLabel ? { label: t("Status"), value: origin.statusLabel } : null,
        ].filter(Boolean);
        return <>
          <SourceMenu.Group>
            <SourceMenu.GroupLabel className="flex items-center justify-between gap-2">
              <span>{t("Cloud")}</span>
              <span className={`inline-block size-[7px] shrink-0 rounded-full ${dotTone}`} aria-hidden="true" />
            </SourceMenu.GroupLabel>
            {detailRows.length > 0 && (
              <div className="px-2 pb-1 flex flex-col gap-1 text-footnote">
                {detailRows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-as-secondary shrink-0">{row.label}</span>
                    <span className="min-w-0 truncate text-primary" title={row.value}>{row.value}</span>
                  </div>
                ))}
              </div>
            )}
          </SourceMenu.Group>
          {(origin.onRestart || origin.onEditEnvironment) && <>
            <SourceMenu.Separator />
            <SourceMenu.Group>
              {origin.onRestart && (
                <SourceMenu.Item icon="ArrowClockwise" disabled={!!origin.restarting} onClick={() => { closeMenu(); origin.onRestart(); }}>
                  {t("Restart session")}
                </SourceMenu.Item>
              )}
              {origin.onEditEnvironment && (
                <SourceMenu.Item icon="Settings" onClick={() => { closeMenu(); origin.onEditEnvironment(); }}>
                  {t("Edit cloud environment")}
                </SourceMenu.Item>
              )}
            </SourceMenu.Group>
          </>}
        </>;
      }
      case "cloud-repo": {
        const origin = menu.data;
        if (!origin) return null;
        const repoSlug = origin.primaryRepo || "";
        const repoUrl = cloudGitHubUrl(repoSlug);
        const branchName = origin.branch || "";
        const cloudId = origin.sessionId || activeCloudSession?.id || null;
        const canSlash = origin.status !== "disconnected";
        return (
          <SourceMenu.Group>
            <SourceMenu.GroupLabel>{t("Cloud environment")}</SourceMenu.GroupLabel>
            {repoUrl && (
              <SourceMenu.Item icon="ArrowUpRight" onClick={() => { closeMenu(); call("external", { url: repoUrl }).catch(actionFailed("open-link")); }}>
                {t("Open repository")}
              </SourceMenu.Item>
            )}
            {repoSlug && (
              <SourceMenu.Item onClick={() => { closeMenu(); copyWithToast(repoSlug, t("Copied to clipboard.")); }}>
                {t("Copy repository")}
              </SourceMenu.Item>
            )}
            {branchName && (
              <SourceMenu.Item onClick={() => { closeMenu(); copyWithToast(branchName, t("Branch name copied to clipboard.")); }}>
                {t("Copy branch name")}
              </SourceMenu.Item>
            )}
            {(repoUrl || repoSlug || branchName) && (cloudId || origin.onEditEnvironment) && <SourceMenu.Separator />}
            {cloudId && (
              <SourceMenu.Item icon="Folder" disabled={!canSlash} onClick={() => { closeMenu(); openCloudTerminalAndSend(cloudId, "/projects"); }}>
                {t("Manage remote projects (/projects)")}
              </SourceMenu.Item>
            )}
            {origin.onEditEnvironment && (
              <SourceMenu.Item icon="Settings" onClick={() => { closeMenu(); origin.onEditEnvironment(); }}>
                {t("Edit cloud environment")}
              </SourceMenu.Item>
            )}
          </SourceMenu.Group>
        );
      }
      case "add": {
        // Official composer Add menu (ca80fca8d KN/GN + zN :12490-12620 = [GN 'Add files or photos', 'Add folder'
        // (icon Folder), ...jN: 'Slash commands', connectors, plugins], no separators; 'Import GitHub/Linear issue'
        // need integrations absent here). GN's 'Add image' label is for a surface without file attachments; every
        // local composer attaches files (non-images become mentions), so the label stays 'Add files or photos'.
        // Local additions between Slash commands and Connectors: the per-session Tools submenu and the Skills
        // submenu (an older build's jy: icon Scroll, skill rows sorted by label, footer separator + 'Manage
        // skills'); the current build reaches skills through '/', which lists them too.
        // w13-chatfn-tools: the host rows the Chat + menu reuses as c752b32f8 Js element slots (Record a skill, Skills,
        // Connectors; their comments stay at their place in the Code menu below, which renders them as before).
        const addTeachRow = watchRecord.available && <SourceMenu.Item icon="Recording" data-testid="add-record-skill" disabled={watchRecord.isStarting}
          onClick={() => watchRecord.tryStart("plus_menu")}>{t(WATCH_RECORD_COPY.menuLabel)}</SourceMenu.Item>;
        const addSkillsRow = addSkills.items.length > 0 && (
          <SourceMenu.Submenu>
            <SourceMenu.SubmenuTrigger icon="Scroll" data-testid="add-skills">{t("Skills")}</SourceMenu.SubmenuTrigger>
            <SourceMenu.Popup label={t("Skills")} className="add-skills-popup">
              {addSkills.items.map((item) => <SourceMenu.SkillItem key={item.path} item={item} onSelect={applySkill} />)}
              <SourceMenu.Separator />
              <SourceMenu.Item icon="Tool" onClick={() => setSettings("customize-skills")}>{t("Manage skills")}</SourceMenu.Item>
            </SourceMenu.Popup>
          </SourceMenu.Submenu>
        );
        const addConnectorsRow = boot?.connected && (() => {
          const entry = addConnectorsEntry({ rows: customizeSnapshot.mcp?.rows || [], status: customizeSnapshot.mcp?.status,
            settingFor: (row) => customizeSnapshot.mcpConfig?.status === "ready" ? customizeSnapshot.mcpConfig.servers?.[row.name]
              : customizeCore(boot?.core).connectorToggle ? { enabled: row.kind !== "disabled", editable: true } : null });
          const openConnectors = () => setSettings("customize-connectors");
          // ne (:12085-12090): a connector's row and its Reconnect open that connector's page.
          const openConnector = (row) => setSettings(`customize-connectors#${encodeURIComponent(row.name)}`);
          if (entry.kind === "loading") return <div className="smenu-skeleton-row" data-add-loading="connectors">
            <span className="smenu-skeleton" style={{ width: 20, height: 20 }} />
            <span aria-hidden="true" className="smenu-skeleton" style={{ width: 96, height: 16 }} />
          </div>;
          if (entry.kind === "manage") return <SourceMenu.Item icon="Connectors" data-testid="add-connectors" onClick={openConnectors}>{t("Manage connectors")}</SourceMenu.Item>;
          return <SourceMenu.Submenu>
            <SourceMenu.SubmenuTrigger icon="Connectors" data-testid="add-connectors"
              hint={entry.reconnectCount > 0 ? tn(entry.reconnectCount, "{count} needs reconnection", "{count} need reconnection") : undefined}>{t("Connectors")}</SourceMenu.SubmenuTrigger>
            <SourceMenu.Popup label={t("Connectors")} className="add-connectors-popup">
              <SourceMenu.Item icon="Tool" onClick={openConnectors}>{t("Manage connectors")}</SourceMenu.Item>
              <SourceMenu.Separator />
              {entry.items.map((item) => {
                const { row, setting } = item;
                if (item.type === "connecting") return <SourceMenu.Item key="connecting" disabled aria-busy="true">{t("Connecting…")}</SourceMenu.Item>;
                if (item.type === "reconnect") return <SourceMenu.Item key={row.id} icon="CloudSlash" data-connector={row.name} description={t("Reconnect")}
                  onClick={() => openConnector(row)}>{row.title || row.name}</SourceMenu.Item>;
                if (item.type === "toggle") return <SourceMenu.Item key={row.id} icon="Connectors" data-connector={row.name} keepOpen role="menuitemcheckbox"
                  aria-checked={setting.enabled !== false} hint={setting.enabled === false ? t("Off") : row.kind !== "connected" ? MCP_STATUS_LABELS[row.kind] || undefined : undefined}
                  trailing={<SourceSwitch decorative checked={setting.enabled !== false} />}
                  onClick={() => { customizeStore.setMcpEnabled(row.name, setting.enabled === false).catch((e) => { if (toasts) toasts.add(e.message, { variant: "warning" }); else setError(e.message); }); }}>{row.title || row.name}</SourceMenu.Item>;
                return <SourceMenu.Item key={row.id} icon="Connectors" data-connector={row.name} onClick={() => openConnector(row)}>{row.title || row.name}</SourceMenu.Item>;
              })}
            </SourceMenu.Popup>
          </SourceMenu.Submenu>;
        })();
        // w13-chatfn-tools: the Chat + menu is c752b32f8 Js (source-chat-tools-menu.jsx: ra testids → shared-8 lN groups →
        // separator-tools / separator-modes). Slots: uploadFile (Ws), teach (Us, while Record a skill is available),
        // screenshot (Fs), skills, connectors, plugins (gs's Chat branch: `isChatModeGatedOff` → a disabled "Plugins" row
        // with its reason), research (yz), webSearch (Tz), memory (ns). Add folder (IN) is for an agent or Cowork route,
        // not Chat; Slash commands, Import GitHub issue and the local Tools submenu are Code's (no Js slot). Web search and
        // Research are this conversation's (chat-tools-model.mjs: Codex's thread web_search, a tool-selection core's web
        // tools, else no Web search row and Research disabled).
        // composer U-ALL-FIX-1126 new#1 (DECISIONS 新增第 1 题 A): the Cowork + menu is the same shared-8 wP CDS Dropdown with
        // Js's rows in agent mode (lN drops project / github / haystack / research / webSearch) plus wM's Add folder; Js has no
        // Slash commands or Tools slot (typing "/" still opens the slash menu). Memory is Chat's (chat-memory) only.
        if (mode === "chat" || mode === "cowork") {
          const codexNative = coreForEngine(boot?.core?.engine).id === "codex" && !coreSupports(boot?.core, "permissionHints");
          const toolsInput = { support: searchSupport({ codexNative, toolSelection, catalog: toolsCatalog }),
            settings: chatSettingsFor(boot?.config?.chatTools, current || null), selection: sessionTools, globalMode: boot?.config?.codexWebSearch ?? null };
          const toolSlots = chatToolSlots(toolsInput);
          // mz: the switch's patch goes to this conversation (or the New chat), a tool-selection core's web tools with it.
          const switchTools = (result) => {
            if (result.selection !== undefined) setSessionTools(result.selection);
            call("chat-tools", { op: "set", threadId: current || null, settings: result.settings })
              .then((store) => setBoot((value) => (value?.config ? { ...value, config: { ...value.config, chatTools: store } } : value)), (e) => setError(e.message));
            if (result.autoEnabledWebSearch) toasts?.add(t(chatToolsMessages.webSearchAutoEnabled.defaultMessage), { variant: "neutral" });
          };
          // w13-chatfn-memory: c752b32f8 ns — checkbox, icon Memory, closes on click; this conversation's memory, else (no
          // conversation yet) the account setting. The label is a server string (`me({id:"quond8"})`); the host shows the
          // Memory section's name.
          const memory = boot?.config?.chatMemory ?? {};
          const memoryOn = memory.enabled === true && memory.paused !== true && !(current && memory.threads?.[current] === false);
          // w13-chatfn-tools (review 补做): c752b32f8 ks "Add to project" — gated by shared-8 EP, which hides it on a
          // project's page (wP `/project/`); its popup (As → Ms over Es) lists the local projects, and a pick is Ns: the
          // conversation moves to the project or leaves it (local-projects assign / unassign), a draft takes it or drops it.
          const currentProjectId = current ? sessionMetadata[current]?.projectId ?? null : projectDraftId;
          const pickChatProject = ({ action, projectId }) => {
            if (current) { sessionAction(action === "remove" ? "remove-from-project" : "move-to-project", { id: current }, { projectId }).catch((e) => setError(e.message)); return; }
            const next = action === "remove" ? null : projectId;
            if (next === projectDraftRef.current) return;
            forgetDraft(browserStorage(), draftKey(null, modeRef.current, projectDraftRef.current), { text: liveComposer.current?.text ?? "" });
            projectDraftRef.current = next;
            setProjectDraftId(next);
          };
          // r2 chat-home-r2-01: ks's renderPopup slot (CDS rows, source-chat-project-popup.jsx chatProjectSlot).
          const projectSlot = section !== "projects" ? chatProjectSlot({ projects: boot?.config?.localProjects ?? [], currentProjectId, onPick: pickChatProject,
            onCreate: (name) => setNewProjectFor(current ? { sessionId: current, name } : { draft: true, name }) }) : undefined; // w13-close-chat-projects-memory: Es's create rows
          const slots = {
            // r2 chat-home-r2-01: the host rows as c752b32f8 row descriptors on the CDS popup (source-chat-tools-menu.jsx).
            ...chatAddMenuSlots({ attach, attachShortcut: "cmd+u", screenshot: captureScreenshot, project: projectSlot,
              teach: chatTeachSlot({ available: watchRecord.available, isStarting: watchRecord.isStarting, label: t(WATCH_RECORD_COPY.menuLabel), onStart: () => watchRecord.tryStart("plus_menu") }),
              addFolder: mode === "cowork" && workdir ? addFolderFromMenu : undefined,
              skills: chatSkillsSlot({ items: addSkills.items, onSkill: applySkill, onManage: () => setSettings("customize-skills") }),
              connectors: boot?.connected ? chatConnectorsSlot(addConnectorsEntry({ rows: customizeSnapshot.mcp?.rows || [], status: customizeSnapshot.mcp?.status,
                settingFor: (row) => customizeSnapshot.mcpConfig?.status === "ready" ? customizeSnapshot.mcpConfig.servers?.[row.name]
                  : customizeCore(boot?.core).connectorToggle ? { enabled: row.kind !== "disabled", editable: true } : null }), {
                statusLabel: (row) => row.kind !== "connected" ? MCP_STATUS_LABELS[row.kind] || undefined : undefined, reconnectHint: (count) => tn(count, "{count} needs reconnection", "{count} need reconnection"),
                onManage: () => setSettings("customize-connectors"), onOpen: (row) => setSettings(`customize-connectors#${encodeURIComponent(row.name)}`),
                onToggle: (row, setting) => { customizeStore.setMcpEnabled(row.name, setting.enabled === false).catch((e) => { if (toasts) toasts.add(e.message, { variant: "warning" }); else setError(e.message); }); } }) : null,
              // r2 chat-home-r2-02: shared-8 xN — claude_ai_plugins_in_chat on (host-growthbook) makes arePluginsAvailable true and
              // isChatModeGatedOff false, so Chat gets gs's normal branch (loading / Add plugins / Plugins submenu), as Code does.
              plugins: hostGrowthBookFlag("claude_ai_plugins_in_chat")
                ? chatPluginsSlot(addPluginsEntry({ loading: addPlugins.loading, status: customizeSnapshot.plugins.status, groups: addPlugins.groups }),
                  { rows: addPluginRows, onSkill: applySkill, onManage: () => setSettings("customize-plugins"), onBrowse: () => setSettings("customize-plugins") })
                : { type: "button", label: t(chatToolsMessages.plugins.defaultMessage), icon: "Plugin", disabled: true, tooltip: t(chatToolsMessages.pluginsUnavailableInChat.defaultMessage) },
              webSearch: toolSlots.webSearch && { ...toolSlots.webSearch, onToggle: () => switchTools(toggleWebSearch({ ...toolsInput, on: !toolSlots.webSearch.checked })) },
              research: toolSlots.research && { ...toolSlots.research, tooltip: toolSlots.research.tooltip ? t(toolSlots.research.tooltip.defaultMessage) : undefined,
                onToggle: () => switchTools(toggleResearch({ ...toolsInput, on: !toolSlots.research.checked })) } }),
            memory: mode !== "chat" ? null : { type: "checkbox", label: t("Memory"), icon: "Memory", checked: memoryOn, closeOnClick: true, onAction: () => {
              call("chat-memory", { op: "thread", threadId: current || null, enabled: !memoryOn })
                .then((result) => { if (result?.settings) setBoot((previous) => ({ ...previous, config: { ...previous.config, chatMemory: result.settings } })); }, (e) => setError(e.message));
            } },
          };
          return <ChatAddMenuItems entries={chatAddMenuEntries(slots, { agentMode: mode === "cowork" })} />;
        }
        // composer-12 (6.28899.6 c953ed1e5#Q): Code "+" menu migrated from SourceMenu (.add-menu) to CDS Dropdown
        // (ComposerAddMenu + ChatAddMenuItems + codeAddMenuEntries), reusing the official row descriptors and adding
        // plugin/connector loading & error state copy.
        const codeEntries = codeAddMenuEntries({
          attach,
          attachShortcut: "cmd+u",
          addFolder: workdir ? addFolderFromMenu : undefined,
          teach: chatTeachSlot({ available: watchRecord.available, isStarting: watchRecord.isStarting, label: t(WATCH_RECORD_COPY.menuLabel), onStart: () => watchRecord.tryStart("plus_menu") }),
          github: !current && issueStatus?.folder === issueFolder && (issueStatus.available || issueStatus.unavailableReason)
            ? { available: !!issueStatus.available, disabledReason: issueStatus.available ? undefined : githubIssueUnavailableMessage(issueStatus.unavailableReason), onSelect: () => setIssuePicker(true) }
            : null,
          slashCommands: () => { setDraft(d => d.startsWith("/") ? d : "/" + d); textarea.current?.focus(); textarea.current?.dispatchEvent(new Event("open-slash")); },
          tools: toolSelection ? codeToolsMenuSlot({ catalog: toolsCatalog, selection: sessionTools, profiles: toolProfiles,
            onToggle: (name, options) => setSessionTools(toggleInSelection(sessionTools, name, options)),
            onProfile: applyToolProfile, onManage: () => setSettings("profiles") }) : null,
          skills: chatSkillsSlot({ items: addSkills.items, onSkill: applySkill, onManage: () => setSettings("customize-skills") }),
          connectors: boot?.connected ? chatConnectorsSlot(addConnectorsEntry({ rows: customizeSnapshot.mcp?.rows || [], status: customizeSnapshot.mcp?.status,
            settingFor: (row) => customizeSnapshot.mcpConfig?.status === "ready" ? customizeSnapshot.mcpConfig.servers?.[row.name]
              : customizeCore(boot?.core).connectorToggle ? { enabled: row.kind !== "disabled", editable: true } : null }), {
            statusLabel: (row) => row.kind !== "connected" ? MCP_STATUS_LABELS[row.kind] || undefined : undefined,
            reconnectHint: (count) => tn(count, "{count} needs reconnection", "{count} need reconnection"),
            onManage: () => setSettings("customize-connectors"),
            onOpen: (row) => setSettings(`customize-connectors#${encodeURIComponent(row.name)}`),
            onToggle: (row, setting) => { customizeStore.setMcpEnabled(row.name, setting.enabled === false).catch((e) => { if (toasts) toasts.add(e.message, { variant: "warning" }); else setError(e.message); }); },
          }) : null,
          plugins: chatPluginsSlot(addPluginsEntry({ loading: addPlugins.loading, status: customizeSnapshot.plugins.status, groups: addPlugins.groups }), {
            rows: addPluginRows, onSkill: applySkill,
            onManage: () => setSettings("customize-plugins"), onBrowse: () => setSettings("customize-plugins"),
          }),
          pluginsStatus: customizeSnapshot.plugins.status,
          onRetryPlugins: () => customizeStore.loadPlugins?.({ cwd: workdir || cwd }),
        });
        return <ChatAddMenuItems entries={codeEntries} />;
      }
      case "titlebar": {
        const isCloudTitlebar = !!(menu.data?.cloud || (typeof menu.data?.id === "string" && menu.data.id.startsWith("cloud:")));
        const cloudId = isCloudTitlebar ? (menu.data.cloudId || String(menu.data.id).slice(6)) : null;
        const cloudCanSlash = isCloudTitlebar && menu.data?.cloudSession?.status === "running";
        const railRows = titlebarRailMenuItems(titlebarRailFolded ? sessionRailToggle : undefined);
        const viewRows = titlebarViewOptionsItems({ surface: mode, session: !!menu.data, terminalAvailable, previewAvailable, filesAvailable, panes: openPanes,
            hiddenCount: titlebarHidden, hasTasks: tasks.length > 0, hasPlan: !!(state.plans[current]?.length || state.planDocs?.[current]),
            hasRuns: mode === "code" && !!menu.data && sessionHasRuns(menu.data.id, { sessions, metadata: sessionMetadata }),
            sideChatAvailable: mode === "code" && !!menu.data && menu.data.id === current && !sessionArchived(menu.data) && commandContext.sideQuestions === true,
            sideChatShown: sideChat.open || openPanes.has("session"), taskCount: runningTaskCount,
            onToggleTerminal: toggleTerminalPane, onTogglePane: togglePaneTile,
            onToggleSideChat: () => setSideChat((value) => ({ open: !value.open, pending: null })),
            cloud: isCloudTitlebar, cloudTerminalAvailable: effectiveTerminalAvailable });
        const hasPriorRows = railRows.length > 0 || viewRows.length > 0 || isCloudTitlebar || (!isCloudTitlebar && !sessionArchived(menu.data));
        return <>
          {/* R3-topbar TT-03 (2.42304.0 c73f45bc3 Vh): first the toggles the titlebar folded away (`jh(Rh(...),
              hiddenMainPaneCount).folded`, in toggle order, each with the toggle's icon, label and shortcut, checked while
              its pane is open), then Background tasks, Plan. */}
          {/* R4f-rail SR-6 (2.42304.0 cf74bc599 tE): ahead of them, the folded session rail toggle is the first group,
              `k = XT(a, {icon: "ListCard", label: Hide/Show session rail, onSelect: a?.onToggle})`, unchecked. */}
          {railRows.map((item) => <SourceMenu.Item key="session-rail"
            icon={item.icon} onClick={item.onSelect}>{t(item.label)}</SourceMenu.Item>)}
          {/* cf74bc599 mM: a count above 0 is the trailing neutral sm Counter (`ee` = shared-frame ks, data-cds "Counter": the filled
              bg-neutral pill, not the outlined Badge); a counted row that is not checked keeps no check slot. */}
          {viewRows
            .map(item => <SourceMenu.Item key={item.kind} className="st-view-item" icon={item.icon} shortcut={item.shortcut}
              {...(item.count !== undefined && !item.checked ? { role: "menuitemcheckbox", "aria-checked": false } : { checked: item.checked })}
              trailing={item.count > 0 ? <CdsCounter size="sm" variant="neutral" value={item.count} /> : undefined}
              onClick={item.onSelect}>{t(item.label)}</SourceMenu.Item>)}
          {isCloudTitlebar && <>
            {(railRows.length > 0 || viewRows.length > 0) && <SourceMenu.Separator />}
            <SourceMenu.Group>
              {transcriptViewSubmenu(menu.data?.id)}
              {cloudId && (
                <SourceMenu.Item icon="Folder" disabled={!cloudCanSlash} onClick={() => { closeMenu(); openCloudTerminalAndSend(cloudId, "/projects"); }}>
                  {t("Manage remote projects (/projects)")}
                </SourceMenu.Item>
              )}
              {cloudId && (
                <SourceMenu.Item icon="History" disabled={!cloudCanSlash} onClick={() => { closeMenu(); openCloudTerminalAndSend(cloudId, "/resume"); }}>
                  {t("Switch remote conversation (/resume)")}
                </SourceMenu.Item>
              )}
            </SourceMenu.Group>
          </>}
          {/* cf74bc599 ZT (11900-12070) View options: the view items, then a separator and 'Keep computer awake' (only
              for this session). Lifecycle items (rename, export, fork, archive, delete), Open in and Transcript view live in
              the header session menu ('session-title'); zt clears them from this one. Its Debug submenu is gated off
              (KT("")) and the session rail toggle has no local counterpart. c593f7513 kp (6759-6777) offers keepAwake
              only for a session that is not archived; without it ZT renders neither the row nor its separator. */}
          {!isCloudTitlebar && !sessionArchived(menu.data) && <>
            {/* hM `U = z && F.length > 0 && Separator`: only below rail / view rows, never leading the menu. */}
            {(railRows.length > 0 || viewRows.length > 0) && <SourceMenu.Separator />}
            <SessionKeepAwakeGroup session={menu.data} metadata={sessionMetadata[menu.data.id]} showIcons showGroupLabel
              onAction={(...args) => sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))} />
          </>}
          {/* ZT ends with the pane items (wm It ← shared-21 Qse, kept by zt; only Om's title menu drops them): while
              split, this pane's moves ($7, J7 labels) and Close split view, after a separator. */}
          {(() => {
            const items = paneMenuItems(splitStore.getState(), side);
            return items.length > 0 && <>
              {hasPriorRows && <SourceMenu.Separator />}
              {items.map((item) => <SourceMenu.Item key={item.label} data-split-pane-item={item.kind}
                onClick={() => (item.kind === "close" ? void closeSplitSide(side, splitStore.close) : splitStore.move(side, item.target))}>{t(item.label)}</SourceMenu.Item>)}
            </>;
          })()}
        </>;
      }
      case "session-title":
        // w13-close-cowork-sidebar (chatui-sidebar-star-02): a Chat session's title is ca2ef848d F5 (y5's session branch,
        // c21f11e6d BP's props; chat-starred-model.mjs chatTitleMenuEntries): Schedule / Turn into skill fill the composer
        // (Bae Fi / Ii), Pin / Unpin, Rename (om me: the nm rename dialog), the move-to-space block (fm oe), Delete (om he:
        // hm "Delete chat", 100ms later). No Archive for a chat session (y5 `Ot = Dt ? void 0 : D`).
        if (mode === "chat") {
          const target = menu.data;
          const projects = boot?.config?.localProjects;
          return <SourceChatTitleMenu cds session={target} metadata={sessionMetadata[target.id]} onClose={closeMenu}
            onAction={(...args) => sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))}
            onRename={() => setRename(renameDialogFor(target))}
            onDelete={() => { setTimeout(() => setActionDialog({ kind: "delete-chat", target }), CHAT_TITLE_DELETE_DELAY_MS); }}
            onSchedule={() => setDraft(t(CHAT_TITLE_MENU_MESSAGES.schedulePrompt.defaultMessage))}
            onTurnIntoSkill={() => { setDraft(TURN_INTO_SKILL_PROMPT); setMentions([]); setAttachments([]); }}
            projectItems={Array.isArray(projects) ? <ChatTitleProjectItems projects={projects} currentProjectId={sessionMetadata[target.id]?.projectId ?? null}
              onMove={(projectId) => { closeMenu(); sessionAction("move-to-project", target, { projectId }).catch(actionFailed(sessionActionErrorKind("move-to-project"))); }}
              onCreateProject={(name) => { closeMenu(); sessionAction("create-project", target, { name }).catch(actionFailed(sessionActionErrorKind("create-project"))); }}
              onRemove={() => { closeMenu(); sessionAction("remove-from-project", target).catch(actionFailed(sessionActionErrorKind("remove-from-project"))); }} /> : null} />;
        }
        // U-ALL-FIX-1126 new#6: a Cowork title is ca2ef848d $ie → fm with Archive (source-titlebar-cowork-menu.jsx), CDS like
        // Chat; the host Transcript view / Open in / Export / Keep awake rows follow after a separator (host boundary).
        if (mode === "cowork") {
          const target = menu.data, projects = boot?.config?.localProjects, act = (action, payload) => sessionAction(action, target, payload).catch(actionFailed(sessionActionErrorKind(action)));
          const view = transcriptViewMenu({ sessionView: sessionViews[target.id], defaultView: prefs.transcriptView, hasThinking: sessionHasThinking(state.items[target.id] || []) });
          return <SourceCoworkTitleMenu session={target} metadata={sessionMetadata[target.id]} archived={sessionArchived(target)} unarchiving={unarchiving.has(target.id)} onClose={closeMenu}
            onAction={(action) => act(action)} onRename={() => setRename(renameDialogFor(target))} onDelete={() => void requestSessionDelete(target)}
            onSchedule={() => setDraft(t(CHAT_TITLE_MENU_MESSAGES.schedulePrompt.defaultMessage))}
            onTurnIntoSkill={() => { setDraft(TURN_INTO_SKILL_PROMPT); setMentions([]); setAttachments([]); }}
            projectItems={Array.isArray(projects) ? <ChatTitleProjectItems projects={projects} currentProjectId={sessionMetadata[target.id]?.projectId ?? null}
              onMove={(projectId) => { closeMenu(); act("move-to-project", { projectId }); }} onCreateProject={(name) => { closeMenu(); act("create-project", { name }); }}
              onRemove={() => { closeMenu(); act("remove-from-project"); }} /> : null}
            hostItems={{ transcriptView: { ...view, label: (v) => t(TRANSCRIPT_VIEW_LABELS[v]), onPick: (v) => pickSessionView(target.id, v, "view_menu"),
                onMakeDefault: (v) => { updatePreferences({ transcriptView: v }).catch(actionFailed("save-preference")); } },
              openIn: coworkTitleOpenInRows({ session: target, editors, windowActions, act }), onExport: () => act("export"),
              keepAwake: sessionArchived(target) ? null : { checked: sessionMetadata[target.id]?.keepAwake === true, onToggle: (value) => act("keep-awake", { value }) },
              keepAwakeLidClosed: sessionArchived(target) ? null : { checked: sessionMetadata[target.id]?.keepAwakeLidClosed === true, onToggle: (value) => act("keep-awake-lid-closed", { value }) } }} />;
        }
        if (mode === "code" && (menu.data?.cloud || String(menu.data?.id || "").startsWith("cloud:"))) {
          const target = menu.data;
          const cloudId = target.cloudId || String(target.id).slice(6);
          const cs = target.cloudSession || cloudSessions.find((entry) => entry.id === cloudId) || null;
          const canSlash = cs?.status === "running";
          const splitItem = windowActions?.splitItem?.(target.id) ?? null;
          return <div className="source-session-menu-contents" data-cloud-title-menu="">
            {(splitItem?.kind === "open" || splitItem?.kind === "close") && <>
              <SourceMenu.Group>
                {splitItem.kind === "open" && windowActions?.onOpenSplit && (
                  <SourceMenu.Submenu>
                    <SourceMenu.SubmenuTrigger icon="ArrowUpRight" label={t("Open in")}>{t("Open in")}</SourceMenu.SubmenuTrigger>
                    <SourceMenu.Popup label={t("Open in")}>
                      <SourceMenu.Item icon="PaneRight" data-testid="open-in-split-trigger" onClick={() => { closeMenu(); windowActions.onOpenSplit(target); }}>
                        {t("Split view")}
                      </SourceMenu.Item>
                    </SourceMenu.Popup>
                  </SourceMenu.Submenu>
                )}
                {splitItem.kind === "close" && windowActions?.onCloseSplit && (
                  <SourceMenu.Item icon="PaneRight" onClick={() => { closeMenu(); windowActions.onCloseSplit(splitItem.side); }}>
                    {t("Close split view")}
                  </SourceMenu.Item>
                )}
              </SourceMenu.Group>
              <SourceMenu.Separator />
            </>}
            <SourceMenu.Group>
              <SourceMenu.Item icon="Edit" shortcut="R" onClick={() => {
                closeMenu();
                const id = target.id;
                setTimeout(() => setTitleRenameRequest((last) => ({ id, token: (last?.token ?? 0) + 1 })), RENAME_START_DELAY_MS);
              }}>{t("Rename")}</SourceMenu.Item>
              {transcriptViewSubmenu(target.id)}
            </SourceMenu.Group>
            <SourceMenu.Separator />
            <SourceMenu.Group>
              <SourceMenu.Item icon="Settings" onClick={() => editCloudSessionEnvironment(cs)}>
                {t("Edit cloud environment")}
              </SourceMenu.Item>
              <SourceMenu.Item icon="Folder" disabled={!canSlash} onClick={() => { closeMenu(); openCloudTerminalAndSend(cloudId, "/projects"); }}>
                {t("Manage remote projects (/projects)")}
              </SourceMenu.Item>
              <SourceMenu.Item icon="History" disabled={!canSlash} onClick={() => { closeMenu(); openCloudTerminalAndSend(cloudId, "/resume"); }}>
                {t("Switch remote conversation (/resume)")}
              </SourceMenu.Item>
              <SourceMenu.Item icon="ArrowClockwise" disabled={!!cloudRestarting[cloudId]} onClick={() => { closeMenu(); void restartAntigravityCloudSession(cloudId); }}>
                {t("Restart cloud session")}
              </SourceMenu.Item>
            </SourceMenu.Group>
            <SourceMenu.Separator />
            <SourceMenu.Group>
              <SourceMenu.Item icon="Disconnect" variant="danger" onClick={() => { closeMenu(); void closeAntigravityCloudSession(cloudId); }}>
                {t("Close session")}
              </SourceMenu.Item>
            </SourceMenu.Group>
          </div>;
        }
        // c593f7513 wm Rt → Om k (7740-7850, 8150-8210): the title's CaretDown and its context menu. canPin false, no
        // readState, hideMoveToGroup, and Om drops keepAwake/paneItems: Open PR, Open in, Rename (onRenameStart: the
        // inline title edit, deferred 100ms), Export, Share/Copy link, Fork, then the Transcript view submenu (xm),
        // then Archive/Delete.
        return <SourceSidebarSessionMenu header session={menu.data} metadata={sessionMetadata[menu.data.id]} state={state} editors={editors} shareable={sessionsShareable} windowActions={windowActions}
          unarchiving={unarchiving.has(menu.data.id)} settingsItems={transcriptViewSubmenu(menu.data?.id)}
          onAction={(...args) => sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))} onClose={closeMenu}
          onFork={(target) => sessionAction("fork", target).catch(actionFailed("fork"))} forkUnavailable={unsupportedCommand("fork", commandContext) || undefined}
          onDelete={() => void requestSessionDelete(menu.data)}
          onRename={() => { const id = menu.data.id; setTimeout(() => setTitleRenameRequest((last) => ({ id, token: (last?.token ?? 0) + 1 })), RENAME_START_DELAY_MS); }} />;
      case "move-model":
        // A chat dropped on a core whose catalog spans providers (OpenCode): which of its models continues it.
        return <>
          <SourceMenu.Group><SourceMenu.GroupLabel>{t("Continue in {core} with", { core: menu.data.name })}</SourceMenu.GroupLabel></SourceMenu.Group>
          {moveModelItems(menu.data.id, menu.data.core, menu.data.name, menu.data.groups)}
        </>;
      case "session":
        if (menu.data?.isCloud) {
          return <SourceSidebarCloudSessionMenu
            session={menu.data}
            windowActions={windowActions}
            canEditEnvironment={!!antigravityCloudEnabled}
            onClose={closeMenu}
            onRename={() => setRename(renameDialogFor(menu.data))}
            onEditEnvironment={() => editCloudSessionEnvironment(menu.data.cloudSession)}
            onRestart={() => void restartAntigravityCloudSession(menu.data.cloudId)}
            onCloseSession={() => void closeAntigravityCloudSession(menu.data.cloudId)}
          />;
        }
        // Multi-core sidebar: another core's row gets its short menu (Open in {core}, Pin) until that core runs.
        if (foreignCoreOf(menu.data, sessionsCoreRef.current)) return <>
          <SourceSidebarForeignSessionMenu session={menu.data} core={foreignCoreOf(menu.data, sessionsCoreRef.current)}
            metadata={sessionMetadata[menu.data.id]} onClose={closeMenu} onOpen={(target) => navigate(target.id)}
            onAction={(...args) => sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))}
            onDelete={(target) => void requestSessionDelete(target)} />
          {moveCoreSubmenu(menu.data)}
        </>;
        // bugcheck-1206 #23: a Chat or Cowork row (the Tasks / Chats page lists them) takes the menu its sidebar row has
        // (source-sidebar.jsx): a Chat row shared-16 fm for sessionType "chat" (no Archive, "Delete chat"), a Cowork row the
        // session menu with its project block; neither offers Code's Continue in.
        if (sessionSurface(menu.data.id, sessionMetadata) !== "code") {
          const target = menu.data, projects = boot?.config?.localProjects, chat = sessionSurface(target.id, sessionMetadata) === "chat";
          const act = (action, payload) => sessionAction(action, target, payload).catch(actionFailed(sessionActionErrorKind(action)));
          const projectItems = Array.isArray(projects) ? <SourceChatProjectMenuItems kind={chat ? "chat" : "cowork"} projects={projects}
            currentProjectId={sessionMetadata[target.id]?.projectId ?? null} onMove={(projectId) => { closeMenu(); act("move-to-project", { projectId }); }}
            onCreateProject={(name) => { closeMenu(); act("create-project", { name }); }} onRemove={() => { closeMenu(); act("remove-from-project"); }} /> : null;
          if (chat) return <SourceChatRowMenu session={target} metadata={sessionMetadata[target.id]} state={state} onClose={closeMenu}
            onAction={(action, _session, payload) => act(action, payload)} onRename={() => setRename(renameDialogFor(target))}
            onDelete={() => setActionDialog({ kind: "delete-chat", target })} projectItems={projectItems} />;
          return <SourceSidebarSessionMenu session={target} metadata={sessionMetadata[target.id]} customGroups={customGroups} state={state} editors={editors} shareable={sessionsShareable} windowActions={windowActions}
            unarchiving={unarchiving.has(target.id)} onAction={(...args) => sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))} onClose={closeMenu}
            onDelete={() => void requestSessionDelete(target)} onRename={() => setRename(renameDialogFor(target))} projectItems={projectItems} />;
        }
        return <>
          {/* shell-36: the Transcript view submenu fills the settings section (6 ce4f4374c Pn / BE), as for the header. */}
          <SourceSidebarSessionMenu session={menu.data} state={state} editors={editors} shareable={sessionsShareable} windowActions={windowActions}
            {...(menu.nav
              ? { metadata: { ...sessionMetadata[menu.data.id], customGroupId: navSections.groupOf(menu.data.id) }, customGroups: navSectionGroups }
              : { metadata: sessionMetadata[menu.data.id], customGroups })}
            unarchiving={unarchiving.has(menu.data.id)} settingsItems={transcriptViewSubmenu(menu.data?.id)}
            onAction={(...args) => menu.nav && args[0] === "move-to-group" ? void navSections.move([args[1].id], args[2]?.groupId ?? null)
              : sessionAction(...args).catch(actionFailed(sessionActionErrorKind(args[0])))} onClose={closeMenu}
            onDelete={() => void requestSessionDelete(menu.data)}
            onRename={() => setRename(renameDialogFor(menu.data))} />
          {moveCoreSubmenu(menu.data)}
        </>;
      case "account":
        // sidebar-rows.js:16155-16432 $B (J.Popup side top, pw's w-[17rem]): tV Header (IO identity, then
        // "org · secondary" only when there is an org line), Settings, Usage (uV), then the Language and
        // Inference configuration slots (:16222-16241), here (no appearance item: that is Settings › Theme)
        // on the DeepSeek core the key row (Settings › Preferences › DeepSeek account). After the
        // separator: View changelog (Scroll, :16345-16354) reopens the What's new notes, and Learn more
        // (Info, min-w-[208px], :16356-16432) ends with Keyboard shortcuts ⌘/ (:16424-16431). Its
        // About / Usage policy / Privacy / Terms links are omitted: this project holds no DeepSeek URL
        // for them; Learn more adds the running core's project page (descriptor homepage) instead. Log out
        // (:16434-16440, after a separator) is Sign out here, offered exactly when Settings › Preferences
        // offers it (accountMenuSignOut: the core reports a signed-in account of its own), with the same
        // confirmed two-step logout.
        return (
          <>
            {/* sidebar-titlebar r2-03: the official menu is the CDS Dropdown (shared-19 Y = shared-frame UD, cds-core CdsDropdown)
                drawn by frame-sidebar-host.jsx AccountMenu (shared-19 BF / qF: Y.Root > Y.Popup side "top"); xF's header is
                Y.Header "truncate" > span.block.truncate user-menu-header + div.truncate.font-normal user-menu-header-org. */}
            {/* shell-05 (6.28899.6 1:1): 6 shared-19-CxubpVir.js#xR draws `v(q.Header,{className:"break-words",children:[O,A]})`
                (A = VL, the HIPAA badge: no backend here, renders nothing). */}
            <CdsDropdown.Header className="break-words">
              <span className="block truncate" data-testid="user-menu-header">{accountLines.identity}</span>
              {accountLines.orgPrimary && <div className="truncate font-normal" data-testid="user-menu-header-org">{accountOrgLine(accountLines)}</div>}
            </CdsDropdown.Header>
            <CdsDropdown.Item icon="Settings" shortcut="cmd+," data-testid="user-menu-settings" onClick={() => setSettings(true)}>{t("Settings")}</CdsDropdown.Item>
            {/* sidebar-rows.js:16769-16793 uV (claudified_usage_page_pace treatment): Usage, right after Settings,
                opens the nav-hidden Usage section in the stacked Settings dialog (fidelity F14). */}
            <CdsDropdown.Item icon="UsageGaugeMiddle" data-testid="user-menu-usage" onClick={() => setSettings("usage")}>{t("Usage")}</CdsDropdown.Item>
            {/* shared-21 $B :16218-16227: Language (Globe, user-menu-language) opens "Choose your language". */}
            <CdsDropdown.Item icon="Globe" data-testid="user-menu-language" onClick={() => setLanguagePicker(true)}>{t("Language")}</CdsDropdown.Item>
            {HOST_PLATFORM === "win32" && <>
              <CdsDropdown.Item icon="ListCard" data-testid="user-menu-code-start" onClick={() => setQuietStart(!quietStart)}>
                {quietStart ? t("Use the Code start card") : t("Use Quiet Start in Code")}
              </CdsDropdown.Item>
              <CdsDropdown.Item icon="Key" data-testid="user-menu-setup" onClick={() => setOnboarding("welcome")}>{t("Set up OpenClaude Desktop")}</CdsDropdown.Item>
            </>}
            {boot?.account?.deepseek && <CdsDropdown.Item icon="Key" data-testid="user-menu-deepseek-key" onClick={() => setSettings("account#account")}>{t("DeepSeek API key")}</CdsDropdown.Item>}
            <CdsDropdown.Separator />
            <CdsDropdown.Item icon="Scroll" onClick={() => setWhatsNew(true)}>{t("View changelog")}</CdsDropdown.Item>
            <CdsDropdown.Submenu>
              <CdsDropdown.SubmenuTrigger icon="Info">{t("Learn more")}</CdsDropdown.SubmenuTrigger>
              {/* U-ALL-FIX-1126 Q4: xF's Learn more Y.Popup also carries collisionAvoidance {side: "shift"} and the menu's collisionPadding. */}
              <AccountSubmenuPopup className="min-w-[208px]">
                {/* w12c-wiring (w12b-settings-dialogs S6; 3.6556.2 cd75f6c8c `c.Popup,{className:"min-w-[208px]",…children:[Qt,en,…,fn,pn,gn]}`):
                    the external links first, each St `c.Item,{trailing:X,href:o,target:"_blank",rel:"noopener"}` with
                    `X=n(g,{name:"ArrowOutSquare",size:"sm"})`, then the Separator (pn), Keyboard shortcuts (gn) last. */}
                {boot?.connected && /^https:\/\//.test(coreForEngine(boot?.core?.engine).homepage || "") && <>
                  <CdsDropdown.Item data-testid="user-menu-core-homepage" trailing={<CdsIcon name="ArrowOutSquare" size="sm" />}
                    onClick={() => call("external", { url: coreForEngine(boot.core?.engine).homepage }).catch(actionFailed("open-link"))}>
                    {t("{core} project page", { core: coreName(boot.core) })}</CdsDropdown.Item>
                  <CdsDropdown.Separator />
                </>}
                {/* shared-21-D098Wd--.js:16424-16431: J.Item {shortcut: Mn("shortcuts_modal").shortcutString} → ⌘/, no icon. */}
                <CdsDropdown.Item shortcut={SHORTCUTS_DIALOG_KEYS} onClick={()=>setActionDialog({kind:"shortcuts"})}>{t("Keyboard shortcuts")}</CdsDropdown.Item>
              </AccountSubmenuPopup>
            </CdsDropdown.Submenu>
            {accountMenuSignOut(boot?.account, { engine: boot?.core, connected: boot?.connected }) && <>
              <CdsDropdown.Separator />
              <CdsDropdown.Item icon="Logout" data-testid="user-menu-logout" onClick={() => setActionDialog({ kind: "sign-out" })}>{t("Sign out")}</CdsDropdown.Item>
            </>}
          </>
        );
      default:
        return null;
    }
  };
  // Transcript right-click menus (source-transcript.jsx; transcript-context-menu-model.mjs): message text by row id,
  // attach only while this session's composer can take it, file references through the Files pane, the session-scoped
  // reveal IPC and the c3e58cab4 'Copied to clipboard.' path copies; links open through the external opener.
  const composerAttachable = section === "new" && !session?.archived;
  sessionChordRef.current = (command, { probe = false } = {}) => {
    const row = current ? (sessions.find((thread) => thread.id === current) ?? session) : null;
    const fail = actionFailed(command === "fork-session" ? "fork" : "session-action");
    return dispatchSessionChord(command, {
      probe, row, metadata: row ? sessionMetadata[row.id] : undefined, state, locked: !!row && actionLock.current.has(row.id),
      updateMetadata: (id, patch) => void updateSessionMetadata(id, patch).catch(fail),
      onRename: (target) => setRename(renameDialogFor(target)),
      onArchive: (target) => void runSessionChordArchive(target, {
        archiveSession: (r) => sessionAction("archive", r),
        archiveWithCommit: (r) => sessionAction("archive", r, { keepView: true }),
        teardownSessionPanes: (id) => { if (currentRef.current === id) navigate(null); },
      })?.catch(actionFailed("archive")),
      onSessionAction: (act, target, extra) => void sessionAction(act, target, extra).catch(actionFailed(act === "open-pr" ? "open-link" : act)),
      prUrl: (target) => sessionPullRequestUrl(target, bandBranchPr),
    });
  };
  // ⌘K Actions (sidebar-palette-model.mjs paletteActions): the open session's commands (cf74bc599 wO B(id, G && … ? fn :
  // undefined)), its panes' toggles and Close pane (c11959232 Ud, the View menu's pane report), the prompt jumps (only
  // with a prompt to land on), Keyboard shortcuts and Add files or photos, each through the handler its chord uses.
  const paletteCommands = () => {
    if (settings) return null;
    const inSession = paneMenuAvailable && !!current;
    const row = inSession ? (sessions.find((thread) => thread.id === current) ?? session) : null;
    const meta = row ? sessionMetadata[row.id] ?? {} : {};
    const archived = !!row && sessionArchived(row);
    const pane = (entry) => entry ? { enabled: !!entry.enabled, shown: !!entry.open } : null;
    return {
      session: row ? {
        // wO c = t?.title: the rows name the session as the sidebar shows it (sessionName without its fallback);
        // Unarchive is left out while one is in flight (f_ isUnarchiving).
        title: row.name?.trim() || row.preview?.trim() || "", unarchiving: unarchiving.has(row.id),
        // W14-code r4 fr4-01: cf74bc599 WN `S = !g && !b` offers Archive / Delete whether or not the session runs (it stops).
        archived, pinned: !!(meta.pinned ?? row.pinned), canArchive: true, canDelete: true, canRename: true,
        // W14-code fr7-01/02: cf74bc599 WN `$e("fork_code_session", K && !g && Oe ? nt : void 0)` — neither running nor
        // archived hides Fork (main session-operations forks both; a core's refusal is the fork failure toast).
        canFork: !!boot?.connected && !unsupportedCommand("fork", commandContext),
        onAction: (command) => {
          if (command === "archive" || command === "unarchive") void sessionAction(command, row).catch(actionFailed(command));
          else if (command === "delete") void requestSessionDelete(row);
          else if (command === "rename") sessionChordRef.current?.("rename-session");
          else if (command === "pin") sessionChordRef.current?.("pin-session");
          else if (command === "fork") sessionChordRef.current?.("fork-session");
          else if (command === "new-from-current") newSessionFromCurrent();
        },
      } : null,
      panes: { terminal: pane(menuState.panes.terminal), changes: pane(menuState.panes.changes), files: pane(menuState.panes.files),
        preview: pane(menuState.panes.preview), sideChat: pane(menuState.panes.sideChat) },
      onTogglePane: (kind) => {
        if (kind === "terminal") toggleTerminalPane();
        else if (kind === "sideChat" && modeRef.current === "chat") { if (current) chatSideChatStore.getState().toggle(current); } // G9: Chat's side chat
        else if (kind === "sideChat") setSideChat((value) => ({ open: !value.open, pending: null }));
        else paneShortcutRef.current?.(kind);
      },
      onClosePane: menuState.closePane.enabled ? () => menuCommandRef.current?.({ kind: "close-pane" }) : undefined,
      prompts: { available: inSession && !!transcriptRef.current?.getContent?.()?.querySelector?.('[data-cds="UserMessage"], [data-code-feed-prompts]' /* ct-feed R4T-09: the feed list's prompt count */), onJump: jumpToPrompt },
      onShortcuts: openShortcuts,
      onFileUpload: section === "new" ? () => attachRef.current?.() : undefined,
    };
  };
  // A session's row or titlebar menu: Open in split view / Close split view / Open in new window (official lE/uE, cE).
  // B27 agent window layout (agent-tools/window.mjs → main.cjs → "layout-command"; c2189a16b runLayoutCommand): this
  // window decides from what it shows (layout-command-model.mjs), applies the change and answers with the layout.
  // layoutOpenedBy: the split panes an agent opened (pane key → its session), the only ones close_split may close.
  const layoutOpenedBy = useRef({});
  function layoutCommandSnapshot(event) {
    const split = splitStore.getState();
    const panes = split.panes.map((pane, at) => ({ key: pane.key, sessionId: split.sides[at + 1]?.current ?? null, col: pane.pos.col, row: pane.pos.row }));
    for (const key of Object.keys(layoutOpenedBy.current)) if (!panes.some((pane) => String(pane.key) === key)) delete layoutOpenedBy.current[key];
    const active = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    // c2189a16b E: a text field, an editable node, a frame or a terminal holds the cursor.
    const typing = !!active && (active.isContentEditable || active instanceof HTMLTextAreaElement || active instanceof HTMLIFrameElement || !!active.closest?.(".xterm")
      || (active instanceof HTMLInputElement && !["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"].includes(active.type)));
    const paneNode = active?.closest?.(".dframe-pane-extra[data-pos]");
    const focusedPane = paneNode ? panes.findIndex((pane) => posKey({ col: pane.col, row: pane.row }) === paneNode.getAttribute("data-pos")) + 1 || null : null;
    // shared-16 $i: a new pane fits (a free column, or a free cell under the focused one).
    const room = splitRoomState(split);
    return {
      primary: split.sides[0]?.current ?? null, panes, focused: split.active, popout: SESSION_POPOUT, windowHidden: event.windowHidden === true || document.visibilityState === "hidden",
      sidebarCollapsed: NO_SIDEBAR || collapsedRef.current || narrowViewport, sidebarConstrained: narrowViewport, sidebarFocused: !!active?.closest?.(".source-sidebar, .dframe-sidebar"),
      dialogOpen: !!(settings || actionDialog || rename || whatsNew || layerOpen()), typing, focusedPane, openedBy: { ...layoutOpenedBy.current },
      hasRoom: room.newRight || room.newBelow,
      popoutSessionIds: Array.isArray(event.popoutSessionIds) ? event.popoutSessionIds : [], otherPopoutCount: event.otherPopoutCount ?? 0,
    };
  }
  function runLayoutCommandHere(event) {
    const command = event.command ?? {};
    const caller = command.callerSessionId;
    const { result, effect } = runLayoutCommand(command, layoutCommandSnapshot(event));
    let response = result, openWindow = null;
    if (effect?.kind === "open-split") {
      splitStore.open(effect.sessionId);
      splitStore.focus(effect.keepFocus);
      const after = splitStore.getState(), at = after.sides.findIndex((value, index) => index > 0 && value.current === effect.sessionId);
      if (at === -1) response = { outcome: "failed", reason: "no_room" };
      else { layoutOpenedBy.current[String(after.panes[at - 1].key)] = caller; response = { ...result, paneIndex: at }; }
    } else if (effect?.kind === "focus") splitStore.focus(effect.index);
    else if (effect?.kind === "navigate") { splitStore.focus(0); navigate(effect.sessionId); }
    else if (effect?.kind === "close") { const key = splitStore.getState().panes[effect.index - 1]?.key; splitStore.close(effect.index); if (key !== undefined) delete layoutOpenedBy.current[String(key)]; }
    else if (effect?.kind === "sidebar") setSidebarCollapsed(effect.collapsed);
    else if (effect?.kind === "open-window") openWindow = effect.sessionId;
    const layout = layoutSnapshot(layoutCommandSnapshot(event), caller);
    call("layout-command-result", { requestId: event.requestId, response: { ...response, layout }, ...(openWindow ? { openWindow } : {}) }).catch(() => {});
  }
  const runLayoutCommandRef = useRef(null);
  runLayoutCommandRef.current = runLayoutCommandHere;
  // A session popout (B27) has no split view and is the session's own window: its header menu offers neither.
  const windowActions = SESSION_POPOUT ? { splitItem: () => null } : {
    splitItem: (id) => sessionSplitItem(splitView, id),
    onOpenSplit: (row) => splitStore.open(row.id),
    onCloseSplit: (index) => void closeSplitSide(index, splitStore.close),
    // position: a row torn off the sidebar (source-sidebar-drag.jsx, shared-19 DY initialPosition) opens its window there.
    onOpenWindow: (row, { position } = {}) => {
      // c43d98448 "Open in new window" onSelect calls the openThreadWindow context (window.open … returns false) with no
      // failure copy: a failed open stays silent, only logged.
      call("window-open", { sessionId: row.id, ...(position ? { position } : {}) }).catch((e) => { console.warn("open_in_window failed", cleanErrorReason(e?.message || "")); });
    },
  };
  // Code links use the current source chooser and per-origin browser tabs. Other surfaces
  // retain their existing route until their own source capability paths are integrated.
  // WebLinkContext consumers keep a stable callback that reads this render's session.
  const webLinkRef = useRef(null);
  // "Open links in preview" is the profile's preference (config.previewLinks): every window and side reads it.
  const savedPreviewLinks = boot?.config?.previewLinks;
  const savePreviewLinksRef = useRef(null);
  savePreviewLinksRef.current = (value) => updatePreferences({ previewLinks: value });
  useEffect(() => {
    if (!boot?.config) return;
    previewLinksStore.connect(typeof savedPreviewLinks === "boolean" ? savedPreviewLinks : undefined, (value) => savePreviewLinksRef.current(value));
  }, [savedPreviewLinks, !!boot?.config]);
  const savedPreviewChooserSeen = boot?.config?.previewLinksChooserSeen;
  useEffect(() => {
    if (!boot?.config) return;
    previewChooserStore.connect(savedPreviewChooserSeen, value => updatePreferences({ previewLinksChooserSeen: value }));
  }, [savedPreviewChooserSeen, !!boot?.config]);
  const linkRoutingHost = useRef(null);
  linkRoutingHost.current = {
    openPreview: (sessionId, url) => call('preview-link-open', { sessionId, url }),
    reveal: sessionId => openPaneTile('preview', sessionId),
    openExternal: url => call('external', { url }).catch(actionFailed('open-link')),
  };
  const [linkRouter] = useState(() => createPreviewLinkRouter({
    linksEnabled: previewLinksStore.getSnapshot, chooserSeen: previewChooserStore.getSnapshot,
    openPreview: (...args) => linkRoutingHost.current.openPreview(...args),
    reveal: (...args) => linkRoutingHost.current.reveal(...args),
    openExternal: (...args) => linkRoutingHost.current.openExternal(...args),
  }));
  useLayoutEffect(() => { linkRouter.setOwner(mode === 'code' && previewAvailable ? current : null); }, [linkRouter, current, mode, previewAvailable]);
  useEffect(() => () => linkRouter.dispose(), [linkRouter]);
  const pendingPreviewLink = useSyncExternalStore(linkRouter.subscribe, linkRouter.getSnapshot, linkRouter.getSnapshot);
  webLinkRef.current = (url, event) => {
    if (mode === 'code') {
      void Promise.resolve(linkRouter.request(url, event, previewAvailable && !!current)).catch(actionFailed('open-link'));
      return;
    }
    if (webLinkRoute(url, event, { previewAvailable: previewAvailable && !!current, enabled: previewLinksStore.getSnapshot() }) === "preview") {
      openPaneTile("preview", current);
      call("preview-navigate", { sessionId: current, url }).catch(actionFailed("open-link"));
      return;
    }
    call("external", { url }).catch(actionFailed("open-link"));
  };
  const openWebLink = useCallback((url, event) => webLinkRef.current?.(url, event), []);
  // R4i-cowork CW3 (X2 CW-4 / CW-6): a Cowork session's Restart conversation from here and the error card's Go back
  // (cowork-session-actions.mjs: 2.42304.0 CoworkSessionView mo / so) over the CW2 rewind bridge (IPC cowork-rewind).
  // mk's inputDisabled `a` is an archived or disconnected session here; Me (sessionCtx.retry) is the existing Try again.
  // w13-coworkfn-caps (cwf-17): a Cowork session on the connected core (sessionMetadata surface cowork) has the bridge too.
  const coworkBridge = isCoworkSession(current, sessionMetadata) ? coworkRewindBridge(call, { cowork: true }) : null;
  // R4i-cowork CW4 (X2 CW-5): the open inline edit (source-user-message-edit.jsx) of this Cowork session's last human message.
  const coworkEdit = useCoworkMessageEdit(current);
  // The host calls (send, afterRewind, retry, toast, the composer prefill) are cowork-session-actions.mjs coworkSessionHost.
  const coworkSessionId = current;
  const coworkHost = coworkBridge ? coworkSessionHost({
    sessionId: coworkSessionId, sendMessage,
    isRunning: () => !!latestState.current.active?.[coworkSessionId],
    readItems: () => latestState.current.items?.[coworkSessionId] || [],
    refresh: async (id) => {
      const baselineItems = latestState.current.items?.[id], baselineActiveVersion = latestState.current.activeVersions?.[id];
      const history = await readFullHistory(id);
      dispatch({ type: 'hydrate', id, thread: { ...history.thread, turns: history.turns }, replaceHistory: true, baselineItems, baselineActiveVersion });
      setLocalCommandRows(rows => ({ ...rows, [id]: [] }));
    },
    retryTurn: (turnId) => retryFailedTurn(turnId, { thread: true }),
    toast: (message) => { if (toasts) toasts.add(message, { variant: "danger" }); else setError(message); },
    setDraft, isCurrent: () => currentRef.current === coworkSessionId,
    focusComposer: () => restoredTextFocus({ composer: () => textarea.current, stillCurrent: () => currentRef.current === coworkSessionId }),
  }) : null;
  const coworkActions = coworkHost ? coworkSessionActions({
    ...coworkHost, bridge: coworkBridge,
    capabilities: coworkRewindCapabilities({ readOnly: !!session?.archived || !boot?.connected, bridge: coworkBridge,
      scheduledTaskId: session?.scheduledTaskId || sessionMetadata[current]?.scheduledTaskId || null }),
    openEditor: (uuid, options) => coworkMessageEdits.start(current, uuid, options),
  }) : null;
  const coworkLastHuman = coworkActions?.onEditMessage ? lastHumanMessage(state.items?.[current] || []) : undefined;
  const coworkPrefill = (text) => coworkHost?.prefill(text);
  const transcriptActions = {
    threadId: current,
    onSideChatContext: current && commandContext.sideQuestions && mode !== "chat" ? text => { sideChatStore.stageContext(current, text); setSideChat({ open: true, pending: null }); } : null,
    cwd: workdir || cwd,
    resolveMessage: (itemId) => messageItemText(shownUserItem(items.find((item) => item.id === itemId))),
    onAttachText: composerAttachable ? (text) => attachQuoteToDraft(text, "transcript") : null,
    onAttachFile: composerAttachable ? attachFilePath : null,
    onOpenFile: openFileRef,
    onRevealFile: current ? (absolute) => call("reveal-tool-file", { sessionId: current, path: absolute }).catch(actionFailed("reveal-file")) : null,
    // W14-code r8 R8T-01 (c856385e2 bn / wn / mn): a file link's Open in ▸ the installed editors, then Default app
    // (main open-tool-file, scoped to the session folder; failure: addError "Couldn’t open this file with the default app.").
    editors, onOpenInEditor: editors.length ? openInEditor : null,
    onOpenDefaultApp: current ? (absolute) => call("open-tool-file", { sessionId: current, path: absolute }).catch((reason) => {
      console.warn("openSessionFileInDefaultApp failed", reason);
      const message = t("Couldn’t open this file with the default app.");
      if (toasts) toasts.add(message, { variant: "danger" }); else setError(message);
    }) : null,
    onCopyPath: (text) => { if (text) copyWithToast(text, t("Copied to clipboard.")); },
    onOpenLink: (href) => { call("external", { url: href }).catch(actionFailed("open-link")); },
    // Open in Browser pane (a link to a page on this computer): this session's Preview pane opens on it.
    onOpenInPreview: previewAvailable && current ? (href) => { openPaneTile("preview", current); call("preview-navigate", { sessionId: current, url: href }).catch(actionFailed("open-link")); } : null,
    // Rewind to here / Fork from here (transcript-context-menu-model.mjs): only for a finished turn of an idle, live
    // session whose core serves the request.
    resolveTurn: (itemId) => {
      const row = items.find((item) => item.id === itemId);
      // An imported prefix row is a copy shown for context: nothing to rewind to or fork from.
      if (!row?.turnId || row.turnId === state.active[current] || row.importedPrefix || isImportedTurn(row.turnId)) return null;
      return { turnId: row.turnId, user: row.type === "userMessage" };
    },
    // onRewindToMessage (cc43287c9 :33905): the message's own rewind request, no picker.
    onRewindTo: current && !running && !session?.archived && boot?.connected && codeRewindServed(current, boot?.core?.capabilities, sessionMetadata)
      ? (turnId) => requestRewind(current, turnId, rewindChoices(shownTurns([{ id: turnId, items: items.filter((item) => item.turnId === turnId) }]))[0]?.text ?? "", items) : null,
    // capabilities.forkAtTurn false (MiniMax): the core forks only whole conversations, so no 'Fork from here'.
    onForkFrom: current && !running && !session?.archived && boot?.connected && codeForkServed(current, boot?.core?.capabilities, sessionMetadata)
      ? (turnId) => void sessionAction("fork", session ?? { id: current }, { lastTurnId: turnId }).catch(actionFailed("fork")) : null,
    // Pin as chapter / Unpin chapter (TI): an assistant message of an open session; the heading goes before it.
    resolvePin: (itemId) => {
      const row = current ? items.find((item) => item.id === itemId) : null;
      if (row?.type !== "agentMessage" && row?.type !== "plan") return null;
      return { pinned: chapterSession.userChapters.some((chapter) => chapter.afterId === itemId) };
    },
    onTogglePin: current ? (itemId, text) => toggleChapterPin(itemId, text) : null,
  };
  // w13-chatfn-history (H7, chat-incognito-model.mjs): ⌘K's "Incognito chat" (shared-1 incognito command, href
  // "/new?incognito=true") arms the New chat page it opens (the history entry `at`); a navigation that did not land there,
  // or leaving it, disarms it. The chat sent from it starts with codeDesktop.incognito, and once the window leaves that
  // chat it is deleted (a running one when its turn ends; main sweeps what a quit left, chat-history.mjs).
  const [incognitoArm, setIncognitoArm] = useState(null);
  useEffect(() => { if (incognitoArm && (historyAt !== incognitoArm.at || !isIncognitoSurface(mode) || section !== "new")) setIncognitoArm(null); }, [historyAt, mode, section, incognitoArm]);
  const incognitoDraft = isIncognitoSurface(mode) && !current && section === "new" && incognitoArm?.at === historyAt;
  // HomeSwitch: leaving the home (another section, incognito, the cloud view, split) drops the captured anchor. Declared
  // after incognitoDraft: its dependency list is read during render, before a later const would be initialised.
  useEffect(() => {
    if (!NO_SIDEBAR && !PANE_WINDOW && side === 0 && (section !== "new" || incognitoDraft || cloudViewActive || splitView.open)) {
      clearHomeSwitchAnchor();
    }
  }, [section, incognitoDraft, cloudViewActive, splitView.open]);
  // w13-close-chat-surface (E77): the incognito page / session (Chat & Cowork); in the main window (side 0, not a popout
  // or pane window) it gets the official incognito shell (source-incognito-shell.jsx: shared-78 vK unmounts the frame shell
  // and its sidebar, shared-23 VA's 48px Fy row, LA's vA() padding, shared-20 Jy / 19.9903.1 AGC's frame).
  const incognitoActive = isIncognitoSurface(mode) && (incognitoDraft || isIncognitoSession(current, sessionMetadata));
  const incognitoShell = incognitoActive && side === 0 && !NO_SIDEBAR;
  const startIncognito = () => { if (!isIncognitoSurface(mode)) return; if (section !== "new") setSection("new"); if (current) { navigate(null); setIncognitoArm({ at: historyAt + 1 }); } else setIncognitoArm({ at: historyAt }); };
  // ⇧⌘I (shared-1 `incognito` shortcut; shared-21 oO, a capture listener that is off on Code routes, sO): on the New
  // Chat/Cowork page or in an incognito session it toggles incognito, elsewhere in Chat/Cowork it opens an incognito New
  // page. Code keeps ⇧⌘I for Open model menu (c518a31cc He); the chin chord stands down in Chat & Cowork.
  const incognitoKey = useRef(null);
  incognitoKey.current = () => { if (!current && section === "new") setIncognitoArm(incognitoDraft ? null : { at: historyAt }); else if (isIncognitoSession(current, sessionMetadata)) navigate(null); else startIncognito(); };
  useEffect(() => {
    if (!isIncognitoSurface(mode)) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing || !e.metaKey || !e.shiftKey || e.altKey || e.ctrlKey || e.code !== "KeyI" || !splitActiveRef.current || settings) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) incognitoKey.current?.();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [mode, settings]);
  const incognitoOpen = useRef(null), incognitoLeaving = useRef(new Set());
  useEffect(() => {
    const shown = isIncognitoSurface(mode) ? current : null, left = incognitoLeft(incognitoOpen.current, shown, sessionMetadata);
    if (left) incognitoLeaving.current.add(left);
    incognitoOpen.current = isIncognitoSession(shown, sessionMetadata) ? shown : null;
    for (const id of [...incognitoLeaving.current]) {
      if (state.active?.[id]) continue;
      incognitoLeaving.current.delete(id);
      // w13-close-main-process: another split side still showing the chat keeps it; that side deletes it when it leaves.
      if (splitStore.getState().sides?.some((other, index) => index !== side && other?.current === id)) continue;
      void sessionAction("delete", sessions.find((thread) => thread.id === id) ?? { id }).catch(() => {});
    }
  }, [current, mode, sessionMetadata, state.active]);
  // w13-chatfn-branches: Chat versions (electron/chat-branches.mjs). Retry forks before the reply's turn where the core
  // forks at a turn, opens that version and sends the same prompt there; Previous / Next version open another version.
  const chatBranches = useChatBranches({ threadId: mode === "chat" ? current : null, call,
    canBranch: mode === "chat" && !!current && !running && !sending && !loading && !session?.archived && !!boot?.connected && codeForkServed(current, boot?.core?.capabilities, sessionMetadata),
    firstTurn: !!current && codeRewindServed(current, boot?.core?.capabilities, sessionMetadata),
    params: () => ({ permission: bypassMode.forSession(current, session?.cwd), afterPlan: afterPlan.current,
      expected: { connectionId: state.approvalConnectionId, connectionEpoch: state.approvalConnectionEpoch } }),
    onChange: ({ metadata, thread, show }) => {
      setSessionMetadata((value) => withChatBranchMetadata(value, metadata));
      if (thread?.id) setSessions((value) => [thread, ...value.filter((entry) => entry.id !== thread.id)]);
      if (show && show !== currentRef.current) navigate(show);
    },
    onError: actionFailed("fork") });
  useEffect(() => {
    const next = chatBranches.pendingFor(current);
    if (!next || loading || running || sending || !boot?.connected) return;
    chatBranches.clearPending();
    void sendMessage(next.text, next.attachments ?? [], [], { resend: true }); // w13-close-chat-messages: with the turn's files
  }, [chatBranches.pending, current, loading, running, sending, boot?.connected]);
  // Files pane tree-row and tab menus (file-context-menu-model.mjs, Mn): Attach as context through the same
  // path attachment as the Changes header and the transcript, Show in Finder through the session-scoped reveal IPC.
  const fileContextOwner=useMemo(()=>({}),[current]);
  // R4i-graph GR3: cc43287c9 `jn = A(e => oe.current?.dropFiles(e), [])`: the pane drop zone's onDropped reaches the Code
  // composer's intake (SourceComposer sets it).
  const paneDropRef = useRef(null);
  const filePaneActions = {
    onDragFiles: composerAttachable ? (event,paths,directories)=>startFileContextDrag(event,fileContextOwner,paths,()=>attachFilePaths(paths,directories)) : null,
    onAttachFiles: composerAttachable ? attachFilePaths : null,
    onAskAbout: current && commandContext.sideQuestions ? question => setSideChat({ open: true, pending: question }) : null,
    onSaveComment: composerAttachable ? (entry,{viaKeyboard,submit}) => {
      const text=serializeLineComment({...entry,text:entry.body});
      // w12c-wiring (w12b-changes-files cf-01; c0fbbe82d fs): the saved comment rides as its annotation (Comment tile).
      const snippet=makeSnippet(text,{key:entry.key,label:entry.start===entry.end?`${entry.path}:L${entry.start}`:`${entry.path}:L${entry.start}-L${entry.end}`,annotation:entry});
      setAttachments(entries=>addSnippet(entries,snippet));
      if(viaKeyboard)requestAnimationFrame(()=>{textarea.current?.focus();if(submit)requestComposerSubmit(textarea.current);});
    } : null,
    onDeleteComment: entry=>setAttachments(entries=>removeSnippetByKey(entries,entry.key)),
    onAttachSelection: composerAttachable ? (text, label) => {
      const snippet = makeSnippet(text, { label, sourceFile: label });
      if (!snippet) return;
      setAttachments(entries => addSnippet(entries, snippet));
      requestAnimationFrame(() => textarea.current?.focus());
    } : null,
    onAttachFile: transcriptActions.onAttachFile, onRevealFile: transcriptActions.onRevealFile,
    // B32 viewer cards (cd2efac6e Gl / tp / pp): Show in Finder for a session file, the outside-root folder offer and
    // its Add folder, which grants the folder to this session as /add-dir does (main 'folder' approves it).
    onShowSessionFile: current ? (filePath) => call("file:reveal-session", { sessionId: current, cwd: workdir || cwd, path: filePath }) : null,
    suggestFolder: current ? (filePath) => call("file:folder-offer", { sessionId: current, cwd: workdir || cwd, path: filePath }) : null,
    onAddFolder: current ? async (folder) => {
      const owner = current;
      const dir = await call("folder", { additional: true, path: folder, cwd: workdir || cwd });
      if (!dir || currentRef.current !== owner) return false;
      const next = [...new Set([...additionalFolders, dir])];
      setAdditionalFolders(next);
      // A refused grant takes the folder back (as addFolderPaths does); the card then toasts "Couldn’t add {folder}…".
      try { await updateSessionMetadata(owner, { additionalFolders: next }); }
      catch (error) { if (currentRef.current === owner && !additionalFolders.includes(dir)) setAdditionalFolders((list) => list.filter((entry) => entry !== dir)); throw error; }
      if (running && livePermissions && boot?.connected && resumed.current.has(owner) && currentRef.current === owner)
        rpc("codeDesktop/thread/permissions", { threadId: owner, ...turnPermissionParams({ permission: effectivePermission, mode, cwd: workdir || cwd, additionalFolders: next, ...permissionHints() }) }).catch((e) => setError(e.message));
      return true;
    } : null,
    editors, onOpenInEditor: editors.length ? openInEditor : null,
    // A folder row's "Open in terminal": a tab in this side's terminal pane, in that folder.
    onOpenInTerminal: terminalAvailable ? (dir) => void openTerminalIn(dir).catch((e) => setError(terminalError(e, t("Failed to open terminal tab")))) : null };
  // A run the model's Workflow call launched is that call's row (2.2553.1 J6); /workflow runs follow their anchor.
  // R4f-proposal P5 (tasks-proposal-group-card): the host's Lb (cf74bc599) for the open session — the card's data, one
  // spawner per parent, and a Start / Start all that opens the task as a background Code session (never navigates).
  const proposalRpc = useCallback((method, params = {}) => {
    if (method === "thread/start") {
      return rpc(method, params).then((r) => {
        if (r?.thread?.id) startingSessionsRef.current.add(r.thread.id);
        return r;
      });
    }
    if (method === "turn/start" && typeof params?.threadId === "string") {
      const tid = params.threadId;
      startingSessionsRef.current.add(tid);
      return rpc(method, params).then((r) => {
        if (latestState.current.active?.[tid]) startingSessionsRef.current.delete(tid);
        else setTimeout(() => { if (startingSessionsRef.current.delete(tid)) setSettledUnloadTick((n) => n + 1); }, 2000);
        return r;
      }, (err) => {
        if (startingSessionsRef.current.delete(tid)) setSettledUnloadTick((n) => n + 1);
        throw err;
      });
    }
    return rpc(method, params);
  }, []);
  const proposalCards = useProposalCards({ active: proposalGate, sessionId: current, items, sessions, sessionMetadata, fields: recentFolderFields,
    parent: { model, effort, permission: effectivePermission, cwd: workdir || cwd, originCwd: sessionMetadata[current]?.originCwd },
    connected: !!boot?.connected, archived: !!session?.archived, running, hereDisabled: !!misalignedTurn, runningTurns: state.active,
    needsInput: state.approvals.map(approvalOwner), models, call, rpc: proposalRpc, onEvent: api?.onEvent, initialOutcomes: boot?.config?.taskProposals,
    fallbackKey: `${transcriptView}\n${workdir}`,
    host: { serviceTier, permissionHints, withAgentChoice, customization: coreSupports(boot?.core, "customization"),
      toolsFor: (id) => toolSelection ? normalizeSelection(boot?.config?.threadTools?.[id]) : null,
      generatesTitles: coreSupports(boot?.core, "generatesTitles"), setSessions, setSessionMetadata, setBoot, setAgentChoices, resumed, discardFailedStart,
      ensureResumed, setTurnRequested, turnOptions, loadQueue, isBusy: () => loading || sending || actionPending || commitLock.current,
      notify: (message, { variant, error } = {}) => { const git = error?.message ? gitFailureFromMessage(error.message) : null; if (git) setGitDialog(git);
        if (toasts) toasts.add(message, { variant: variant ?? "danger" }); else setError(message); },
      captureGuardedSnapToBottom: () => { const transcript = transcriptRef.current, identity = transcript?.getIdentity(), key = `code:${current}`;
        return () => transcript?.jumpToLatest({ expectedSessionKey: key, expectedGeneration: identity?.generation }); },
      openSession: (id) => navigate(id),
      // Uz: a proposing call the card hands back is the transcript's own row for that item (row boundary included).
      renderToolFallback: (item) => <SourceTranscriptRowBoundary sessionId={current} item={item} isStreaming={isItemStreaming(state, current, item)}>
        <Message item={item} isInterrupting={stopping} agentContext={{state,onOpen:openAgent,onTask:openBackgroundTask,onTaskEvent:openTaskEvent}} sessionKey={current} isStreaming={isItemStreaming(state, current, item)}
        cwd={workdir} onOpenFileRef={openFileRef} transcriptView={transcriptView} pendingApprovalItemIds={pendingApprovalItems} /></SourceTranscriptRowBoundary>,
      renderMarkdown: (text) => <SourceMarkdown text={text} cwd={workdir} onOpenFileRef={openFileRef} /> } });
  // turn-plan: the ccd_turn calls draw no row where the turn box shows them (c06cf64bb), and each settled wrap-up's receipt
  // sits in front of the prompt that answered it (c96d752d0 settledTurnBox).
  const rawSettledTurnBoxes = useSettledWrapUps({ sessionId: current, items, activeTurnId: activeTurnForUi, activeTurnIds: pendingTurnIds.size ? pendingTurnIds : null, turnErrors: state.turnErrors?.[current] ?? null, enabled: mode === "code" });
  const settledTurnBoxesRef = useRef(rawSettledTurnBoxes);
  const settledTurnBoxes = (() => {
    const prev = settledTurnBoxesRef.current, next = rawSettledTurnBoxes;
    const same = Object.is(prev, next)
      || (prev instanceof Map && next instanceof Map && prev.size === next.size && [...next].every(([k, v]) => Object.is(prev.get(k), v)))
      || (Array.isArray(prev) && Array.isArray(next) && prev.length === next.length && next.every((v, i) => Object.is(prev[i], v)));
    if (!same) settledTurnBoxesRef.current = next;
    return settledTurnBoxesRef.current;
  })();
  const toolRuns = useMemo(
    () => withWorkflowToolRuns(mode === "code" ? withTurnBoxRows(proposalItems, settledTurnBoxes) : proposalItems, workflows),
    [mode, proposalItems, settledTurnBoxes, workflows],
  );
  // R4g-mcp MA-7: ui/message only fills the composer in the Code transcript (official H_), never sends.
  // W14-code composer-16 (cc43287c9 ti prefillComposer): a draft that is a command (c8f38bf1f: it starts with "/" or "!")
  // takes nothing in — addWarning (uniqueKey epitaxy-prefill-refused) with c227f4d5e TM's bashRefusal (uXFFUp1QI7) in
  // bash mode, else gUdQrbhOi8.
  const prefillRefused = () => {
    const lead = draft.replace(/^[\s\p{Cf}]+/u, "");
    if (!/^[/!]/.test(lead)) return false;
    const message = lead.startsWith("!") && shellModeKind(boot?.core, shellOptions)
      ? t("Bash mode is on, so nothing was added. Press Backspace in the empty message box to return to chat, then try again.")
      : t("A command is in the message box, so nothing was added. Send or clear it first, then try again.");
    if (toasts) toasts.add(message, { variant: "warning", key: "epitaxy-prefill-refused" }); else setError(message);
    return true;
  };
  const prefillComposerHandlerRef = useRef(null);
  prefillComposerHandlerRef.current = (text) => {
    if (!current || session?.archived || typeof text !== "string" || !text) return false;
    if (prefillRefused()) return false;
    setDraft((value) => (value.trim() ? `${value}\n\n${text}` : text));
    scheduleComposerFocus(textarea.current);
    return true;
  };
  const onMcpPrefillComposer = useCallback((text) => prefillComposerHandlerRef.current(text), []);
  const mcpAppRows = useMcpAppTranscript({ sessionId: current, onPrefillComposer: onMcpPrefillComposer });
  const currentLocalCommandRows = localCommandRows[current];
  const isBootConnected = !!boot?.connected;
  // w13-chatfn-artifacts: in a Chat an artifact call is its own chip, never a tool group member (chat-artifact-model withArtifactChips).
  const shownRows = useMemo(
    () =>
      mcpAppRows
        .group(
          groupFileTools,
          withLocalCommandRows(
            withModelWorkflowRows(withAgentSpawns(toolRuns.items, current), { connected: isBootConnected }),
            [...(currentLocalCommandRows || []), ...toolRuns.rows],
          ),
          transcriptView,
        )
        .flatMap((row) => (mode === "chat" ? withArtifactChips([row]) : [row])),
    [mcpAppRows, toolRuns, current, isBootConnected, currentLocalCommandRows, transcriptView, mode],
  );
  shownRowCount.current = { id: current, count: shownRows.length };
  // W14-code renderer-core (E86, 3413676205 code_unified_renderer): a Code session's transcript is the 3.6556.2
  // CodeTranscriptRenderer (source-code-transcript.jsx) — user messages, answers, thoughts and tool runs are its rows; the
  // host's own rows (workflow runs, the settled turn box, local commands, items it has no entry for) and what the host
  // draws after a row (chapters, auto reviews, the turn's edits, task events, the turn's error card, proposals) are the
  // row callback's, in place. A renderer failure falls back to the host rows for the session (c96d752d0 bat `le`).
  const codeRendererOn = mode === "code" && !!current && codeTranscriptRendererOn(current);
  // W14-code transcript-rest TA-3: a scheduled prompt's row is the renderer host's event row (source-code-transcript.jsx),
  // so the callback draws only what follows it.
  // W14-code r4 ct-feed R4T-08b (E95): a model-started workflow run (a turn's row) is the renderer's Workflow call (c96d752d0
  // F$ / N$); a /workflow run of the local runner (no turn) stays the host's row. Rollback: local_official_workflow_row.
  const codeOfficialWorkflow = (row) => !!row?.turnId && hostGrowthBookFlag("local_official_workflow_row");
  const officialWorkflowOn = hostGrowthBookFlag("local_official_workflow_row");
  const codeHostRow = useCallback((row) => !rendererDrawsRow(row, { officialWorkflow: !!row?.turnId && officialWorkflowOn }), [officialWorkflowOn]);
  const codeRendererDraws = (row) => mode === "code" && !!current && codeTranscriptRendererOn(current) && (rendererDrawsRow(row, { officialWorkflow: codeOfficialWorkflow(row) }) || !!scheduledPromptEvent(row));
  // W14-code r2 R2T-12: the failed turns the renderer draws as its turn_error item (c96d752d0 R3 → V2 / V1, recovery from
  // pg over c227f4d5e PZ); r4 R4T-08d (E95): every failed turn, the host card only in the renderer's fallback.
  const codeTurnErrors = codeRendererOn ? rendererTurnErrors(state.turnErrors?.[current], state.turnErrorAt?.[current]) : null;
  const codeTranscriptRows = (rows, render) => {
    if (!codeRendererOn) return mode === "chat" ? chatMessageRows(rows, render) /* chat-conversation r1-01: cc1aae219 JY's group/message-row */ : rows.map(render);
    const at = new Map(rows.map((row, index) => [row, index]));
    const draw = (row) => render(row, at.get(row) ?? rows.indexOf(row), rows);
    return <CodeTranscriptBoundary sessionId={current} fallback={() => rows.map(render)}>
      <SourceCodeTranscript sessionId={current} items={rows} responding={!!effectiveRunning} activeTurnId={activeTurnForUi} activeTurnIds={pendingTurnIds.size ? pendingTurnIds : null}
        streamingItemId={streamingAgentMessage(rows, (row) => isItemStreaming(state, current, row))?.id ?? null /* W14-code r7 复核 R7T-06: the live stream (code-stream-feed.mjs) */}
        isPanelActive={splitActive /* W14-code r8 gates-r8-01: dw's isPanelActive (the stream's reveal pace) */}
        promptBlocks={state.promptBlocks?.[current] ?? null /* W14-code transcript-rest TA-2 */}
        // W14-code r3 R3T-REG-04: the turn times as the entries' timestamps (u6e's MessageActions time, DI's row time);
        // R3T-NEW-02: the hooks that blocked or failed as the turn's hook_notice items.
        turnTimes={state.turnTimes?.[current] ?? null} hookRuns={state.hookRuns?.[current] ?? null}
        turnErrors={codeTurnErrors /* W14-code r2 R2T-12 */}
        // W14-code r2 R2T-11: the turns' settled background tasks are the reply's task_event items (R3 → J4e → fX).
        taskEvents={taskEventsByTurn}
        // W14-code r2 R2T-TM3: each Task call's sub-agent thread(s) (agentAggregateView) as BOe's background status and heartbeat.
        subagents={codeSubagents(rows.flatMap((row) => (Array.isArray(row.toolGroup) && row.toolGroup.length ? row.toolGroup : [row])), (item) => agentAggregateView(state, item))}
        // W14-code r2 R2T-07 / gates-r2-03: the optimistic sends (Sending… / a refused one's Not delivered + Retry / Discard)
        // and the steers not picked up yet are the renderer's user entries / DI rows (c96d752d0 bat), not host rows below.
        localSends={(pendingSends[current] || []).map((entry) => pendingUserRow(entry, { onRetry: () => { void retryPendingSend(current, entry.id); }, onDiscard: () => discardPendingSend(current, entry.id) }))}
        steers={pendingSteers[current] || null}
        asides={sessionAsides[current] || null}
        hostRow={codeHostRow} renderHostRow={draw} renderAfter={draw}
        officialWorkflow={hostGrowthBookFlag("local_official_workflow_row") /* W14-code r4 R4T-08b */}
        host={{ cwd: workdir, transcriptView, pendingApprovalItemIds: pendingApprovalItems, openFilePath: (path, { line, endLine } = {}) => openFileRef({ path, line, endLine }),
          // W14-code r3 R3T-REG-01 / REG-02: the window's state for the host's tool cards (answered questions, findings) and
          // files; the session's MCP App matcher (cef1e6037 dt → K1e's lY); R3T-NEW-03: bat's knownSlashCommands.
          agentState: state, isMcpAppTool: mcpAppRows.isMcpAppTool,
          knownSlashCommands: [...sessionCommands.flatMap((entry) => [entry.id, ...(entry.aliases || [])]), ...commandSkills.map((skill) => skill.name), ...customCommands.map((command) => command.name)],
          // W14-code r2 R2T-11: dX / onOpenTask (c227f4d5e mQ) → the Background tasks pane on that task (openTaskEvent).
          openTask: ({ taskId } = {}) => openTaskEvent(tasks.some((entry) => entry.id === taskId) ? { taskKey: taskId } : { taskId }),
          // W14-code r4 R4T-08b: F$ / N$'s compact card opens the run in the Tasks pane (as WorkflowRow's onOpen did).
          openWorkflow: (row) => { if (row?.workflowRun) openWorkflow(workflowKey({ ...row.workflowRun, itemId: row.id })); },
          // W14-code r2 R2T-TS7: set_session_title's rename card (cb6930dae bc) — Undo rename through the host's thread/name/set.
          renameSession: (id, title) => renameSession(id, title),
          // W14-code r2 R2T-12: cf74bc599's Xp (c227f4d5e PZ) — Try again on the latest failed turn's card (retryFailedTurn, R4f-error
          // E36's nudge) and Compact where the core serves thread/compact/start; read-only on an archived or offline session.
          recovery: { readOnly: !!session?.archived || !boot?.connected,
            onRetry: !loading && [...turnErrorView].some(([turnId, variant]) => variant === "card" && codeTurnErrors?.[turnId] && describeTurnError(state.turnErrors?.[current]?.[turnId]).retryHelps) ? () => {
              const failed = [...turnErrorView].find(([turnId, variant]) => variant === "card" && codeTurnErrors?.[turnId] && describeTurnError(state.turnErrors?.[current]?.[turnId]).retryHelps);
              if (failed) return retryFailedTurn(failed[0]);
            } : undefined,
            onCompact: !loading && !unsupportedMethods?.includes("thread/compact/start") ? () => performOperation("compact").catch((e) => compactCallFailed(e)) : undefined },
          // W14-code transcript-rest TM-1 / TM-12: i9's lead and fork rows (Cet "Forked from" / "Started by Claude from", Tet
          // "Forked here" / "{count} forks from here") over the window's sessions, and the partial-history note.
          lineage: { sessions, metadata: sessionMetadata, forkedFrom: session ? sessionParentId(session, sessionMetadata) : null, forkMarks, openSession: (id) => navigate(id),
            mcp: boot?.connected ? customizeSnapshot.mcp : null /* W14-code r5 R5T-01: Session info's MCP servers (MHe sdkMcpServers) */ },
          truncated: historyTruncated === current,
          // W14-code r4 shell fr4-08 (E95): the list's lead, the start line (cf74bc599 `lead: wo`, Mx over Vx's "start" setup).
          leadRows: <SessionRailStartLine key={`${current}:start-line`} sessionId={current} cwd={workdir} />,
          // W14-code r4 shell sleep-band-slot (E95): the transcript's session notice row (cf74bc599 `sessionNotice: yo`); r6 sleep
          // lane (R6T-03): the notice is what the sliced bands put on the scope store (c227f4d5e uY), drawn by GG.
          // c1c1ec7b9 XJ: the 'Rewound here' marker (Undo rewind) while main holds this session's last rewind (rewind-undo.cjs).
          transcriptNotices: (bandsInTranscript && tailNotice) || rewindHolds[current] ? <>
            {rewindHolds[current] ? <RewindMarker key={`${current}:rewind-marker`} at={rewindHolds[current].at}
              busyReason={running ? t("Rewind is unavailable while {name} is working", { name: coreName(boot?.core) }) : null} onUndo={() => undoRewind(current)} /> : null}
            {bandsInTranscript && tailNotice ? <SourceTailSessionNotice key={`${current}:session-notice`} notice={tailNotice} /> : null}</> : null,
          // TA-2: sX's Edit prompt (the composer's prefill, refused while the composer can't take it).
          prefill: (text) => { if (prefillRefused()) return false; setDraft(text); return true; },
          openDiff: canViewChanges ? (path) => { requestDiffReveal(path); setPanel("changes"); return true; } : null,
          // bat's message actions (source-code-transcript.jsx codeTranscriptActionHost): the user message's Rewind / Fork
          // (as userMessageActions), the reply's Fork, Good / Bad response (cf. N2e's "Thanks for the feedback.") and Pin as chapter.
          actions: { rewindServed: !!(!session?.archived && boot?.connected && codeRewindServed(current, boot?.core?.capabilities, sessionMetadata)),
            onRewindTo: transcriptActions.onRewindTo, onForkFrom: transcriptActions.onForkFrom, pins: true,
            // W14-code r2 R2T-10: bat's onAttachAsContext (EA / DA's Attach message / selection as context) → the composer's snippet.
            onAttachAsContext: transcriptActions.onAttachText,
            onOpenRewindPicker: transcriptActions.onRewindTo ? () => { void executeCommand("rewind", "", undefined); } : null,
            ratings: ratingsCore ? messageRatings[current] ?? null : null,
            onRate: ratingsCore ? (replyId, value) => rateReply(current, replyId, value).then(() => {
              if (messageRatings[current]?.[replyId]?.rating !== value) toasts?.add?.(t("Thanks for the feedback."), { variant: "neutral", key: "epitaxy-message-rating" });
            }, (e) => toasts?.add?.(e.message, { variant: "danger" })) : null } }} />
    </CodeTranscriptBoundary>;
  };
  // QL's turnSuggestions rows: after the last shown row of each proposing turn.
  const proposalAnchors = proposalCards.anchors(shownRows);
  // Iwe/Fwe: the Session chapters rail's list, kept while nothing moved.
  const chapterList = current ? reuseChapters(chapterListRef.current?.id === current ? chapterListRef.current.list : null,
    sessionChapters(shownRows, chapterSession, { sessionStartTitle: t("Session start"), chapterOf })) : null;
  chapterListRef.current = current ? { id: current, list: chapterList } : null;
  // H6e: a finished turn's footer pins its first shown assistant row (the footer's reply text seeds the title).
  const turnChapterPin = (turnId, text) => {
    // qL is view-independent (thinking counts): skip only rows no view shows, so toggling Thinking keeps the anchor.
    const anchor = current ? turnPinAnchor(shownRows, turnId, (row) => isHiddenTranscriptItem(row, "verbose")) : undefined;
    if (!anchor) return null;
    return { pinned: chapterSession.userChapters.some((chapter) => chapter.afterId === anchor),
      onToggle: () => toggleChapterPin(anchor, text || rowSeedText(shownRows.find((row) => row.id === anchor))) };
  };
  // approval-entry-current.js:4211-4233: xu (load failure) and Cl ("No messages
  // yet") replace the whole transcript scroller, so no status row is drawn with them.
  const emptyPane = current && !loading && shownRows.length === 0 && !pendingSends[current]?.length
    ? (loadError?.id === current ? "failure"
      // R3b-transcript cov2-05 (cf74bc599 Xx: `T?.transcriptUnavailable && t` → Wv): the core has no history for it.
      : historyUnavailable === current ? "unavailable"
      // Cl: not running, no failure (P: session error) and not starting
      // (T.starting; locally the first send in flight).
      : !running && !sending && turnRequested !== current && !state.errors[current] && approvals.length === 0 ? "empty" : null)
    : null;
  // R4g-turnbox TB-3 (transcript-turn-box, tasks-06a): the Code session turn box (2.42304.0 cc43287c9 Mte / cccc2cf0a CT
  // and hT; source-turn-box.jsx): a scope per session (Zn), where each plan update landed, and the box's host services.
  const turnBoxSession = useMemo(() => codeTurnBoxSession(current, mode), [current, mode]);
  const turnBoxScope = useTurnBoxScope(current);
  const turnBoxPlanMarks = useTurnBoxPlanMarks(state);
  const turnBoxHost = useCodeTurnBoxHost({ state, planMarks: turnBoxPlanMarks, requestOwner: approvalOwner, currentId: current, sessions,
    // W12c (w12b-turnbox-ls #27): Sg's sL reads pinned / keepAwake / side-session family (metadata as the sidebar shows it)
    // and the open session's background tasks; the family's loops / monitors come from the bridge (desktop: api).
    metadata: shownSessionMetadata, tasks, desktop: api, connected: boot?.connected !== false,
    onOpenSession: (id) => navigate(id), onNewSession: () => navigate(null),
    onArchiveSession: (id) => { const row = sessions.find((entry) => entry.id === id); if (row) void sessionAction("archive", row).catch(actionFailed("archive")); },
    onOpenTasksPane: session && section === "new" ? () => { if (!openPanes.has("tasks")) openPaneTile("tasks"); } : undefined,
    // turn-plan: a next-step reply (hT "flint") sends its message as the user's, as the box's other sends do.
    onSend: (text) => sendFixedTurn(text, [], { queueWhileRunning: true }) });
  const turnBoxComposer = useTurnBoxComposerHandle({ element: () => textarea.current, text: () => liveComposer.current?.text ?? draft, setText: setDraft,
    bashMode: () => shellModeActive(liveComposer.current?.text ?? draft, boot?.core, shellOptions) });
  const trafficLightSpacer = HOST_PLATFORM === "win32" ? 12 : trafficLightSpacerWidth(zoomFactor);
  // W14-code r4 r4pa-c03: cd377abb5 lr's popout props for a Tasks / Terminal / /btw / side chat pane window (macOS lights
  // shown); null in the main window, a session popout, full screen or with the rollback switch closed.
  const paneWindowPopout = PANE_WINDOW ? popoutFrameProps({ zoomFactor, trafficLights: isMacPlatform() && !fullScreen }) : null;
  // B4 (cc43287c9 :26515, H4 start): a suggested task read to the end of its preview starts as its own session while
  // the Home draft stays — send()'s 'Send and stay here' path with the task's prompt (stayOnDraft + besideDraft).
  // 'busy' while an earlier background start is in flight; 'blocked' when Home can't send now (the start card then puts
  // the prompt in the message box instead); otherwise 'asked', and onSent(sessionId) runs once the session started.
  const startBesideDraftRef = useRef(null);
  startBesideDraftRef.current = (prompt, onSent) => {
    if (backgroundSpawnsRef.current > 0) return "busy";
    if (current || mode !== "code" || !boot?.connected || loading || sending || actionPending || signInRequired || spawnPhase
      || (boot?.account?.deepseek && !boot.account.account)) return "blocked";
    void sendMessage(prompt, [], [], { priority: "stay", beside: { onStart: onSent } });
    return "asked";
  };
  const startBesideDraft = useCallback((prompt, onSent) => startBesideDraftRef.current(prompt, onSent), []);
  const takeStartTask = (prompt) => {
          const text = liveComposer.current?.text ?? draft;
          const next = insertTakenPrompt(text, prompt, { bashMode: shellModeActive(text, boot?.core, shellOptions) });
          if (!next) return false;
          setDraft(next.draft);
          requestAnimationFrame(() => { const node = textarea.current; node?.focus(); try { node?.setSelectionRange?.(next.caret, next.caret); } catch { /* not a text control */ } });
          return true;
  };
  // R4g-composer CP1 (X7-07): 2.42304.0 c11959232 wraps the Code pane in CdsRoot (density "compact", className
  // "contents") around div.epitaxy-root; the composer's CDS readers (the card focus shadow's colour-mode store, the
  // labels, owner window, image-tile and fizzy-lake contexts) need one. The host wraps only the composer: mode is left
  // to html[data-mode] (written by theme-command-model), density / font / platform repeat main.cds-root's so no token
  // changes, and no pageBackground is passed (R4g-composer-CP1.md §3). R4g-composer CP4 (X7-10): experimental is the Code
  // pane's (shared-18 Ub, `naturalImageTiles: "sized"`), which the composer's image tiles read.
  // host-wiring root: inside it the 4.16336.0 CdsRoot with the same props, so cds-core controls under the composer read the
  // same density / font / platform / experimental (4.16336.0 c11959232 j_ wraps the pane in Ef `{density:"compact",
  // fontMono, experimental, className:"contents"}`, experimental shared-18 BC = `{naturalImageTiles:"sized"}`, the value
  // codePaneExperimental carries). Its font is the 4.16336.0 token (cdsCoreFont). The old root stays for the 3.6556.2 regions.
  // The effort pick of the effort popover and of the environment bar's model menu (its Effort submenu).
  // W14-code composer-08 (c9543da06 Ls waSR82Iwd2): in Code a failed effort change is a danger toast.
  const effortChangeFailed = (e) => { if (mode === "code" && toasts) toasts.add(t("Effort change couldn’t be applied. You can try again."), { variant: "danger" }); else setError(e.message); };
  const pickEffort = value => { if (currentRef.current) { setEffort(value); Promise.resolve(chooseModel({ effort: value })).catch(effortChangeFailed); } else preference("effort", value); };
  // W14-code r4 shell css4-ssn-list-geometry: the session's notice stack. Code mounts it inside the composer column, right
  // before the composer (cc43287c9: `p(Bde, {})` then `p(nk, …)` in the column; Rde's div carries only shared-6 Jg);
  // Chat / Cowork keep it above the column (.ssn-list).
  // W14-code r6 sleep lane: the stack sits in cc43287c9 Ide's notice region (SourceCodeNoticeRegion: the slot table and the
  // region flag for this session) with the session's sleep and kept-awake bands (cf74bc599 vA wO / dO), which register
  // into the "sleep" / "keptAwake" slots; r6-composer-05: the workflow size warning and the usage limit take their
  // official slots ("workflow", "limit"), so the stack follows c227f4d5e rI (workflow → limit → sleep → keptAwake) and
  // the host's own notices follow the official slots.
  // r6 sleep review fix: all of the above is Code's (codeNoticeSlots). Chat / Cowork mount the same bands without the
  // region, so their k_ falls to the inline band and they stay two host entries (sleep, kept awake) after the workspace
  // headline and before the usage limit, as before this lane; no notice names a slot there, so the stack keeps its order.
  const renderSessionNotices = (inColumn = false) => {
    const bands = current && <SourceSessionBands key={`${current}:bands`} sessionId={current} scopeStore={bandsScope} inTranscript={bandsInTranscript} running={running}
      inputWaiting={queueBand.entries.length > 0} config={boot?.config ?? null} saveSettings={saveBandSettings} sendContinue={sendBandContinue}
      stopSession={stop} focusComposer={focusBandComposer} inlineSink={mode === "code" ? null : inlineBandSink} />;
    // W14-code r7 notices (E81): without the region (__gb__100087145 off) Code's workflow size and usage bands draw inline
    // as c227f4d5e oL in the column's order — cc43287c9 _6 (h6) → SD → vu (the sleep / kept-awake bands) — and the host's
    // own notices keep the stack at Bde's place before the composer.
    const codeInline = mode === "code" && !codeNoticeSlots;
    const inlineCards = codeInline && <>
      <SourceInlineWorkflowBand key="workflow-size" notice={workflowSizeNotice} />
      <SourceInlineUsageBand key="usage" notice={usageNotice} actions={usageNoticeActions} />
    </>;
    const stack = (
    <SourceSessionNotices inColumn={inColumn}
      notices={[...(workflowSizeNotice && !codeInline ? [codeNoticeSlots ? { ...workflowSizeNotice, slot: "workflow" } : workflowSizeNotice] : []), ...(hooksNotice ? [hooksNotice] : []), ...(bufferingNotice ? [bufferingNotice] : []), ...(upsellNotice ? [upsellNotice] : []), ...(upgradeNotice ? [upgradeNotice] : []), ...(headlineNotice ? [headlineNotice] : []),
        ...(mode === "code" ? [] : inlineBandNotices),
        ...(usageNotice && !codeInline ? [{ ...usageNotice, ...(codeNoticeSlots ? { slot: "limit" } : {}), actions: usageNoticeActions }] : []),
        ...sessionNotices({ notices: state.notices, warnings: (current && state.warnings[current]) || [], threadNotices: (current && (state.threadNotices?.[current] || []).filter((notice) => !(codeRendererOn && (notice.promptBlocked || notice.kind === "hookBlocked" || notice.kind === "hookFailed")) /* W14-code TA-2: the transcript's prompt_blocked item; r3 R3T-NEW-02: its hook_notice items (E93: the band stays for the other modes) */)) || [] })
          // A bridge core's 'ignores this folder's … until you trust the folder' (Gemini's folder trust): gone once
          // trusted here, and 'Trust workspace' (after the c165c93f1 trust dialog) writes the agent's own trust rule (codeDesktop/workspace/trust).
          .filter((notice) => !(notice.kind === "warning" && UNTRUSTED_FOLDER_NOTICE.test(notice.summary) && trustedFolders.has(workdir)))
          .map((notice) => notice.kind === "warning" && UNTRUSTED_FOLDER_NOTICE.test(notice.summary) && workdir && boot?.core?.capabilities?.workspaceTrust === true
            ? { ...notice, actions: [{ label: t("Trust workspace"), confirmTrust: workdir, run: () => trustBridgeFolder(workdir) }] } : notice)
          // A network access Codex's auto-review denied: 'Approve once' retries it (Codex's /auto-review).
          .map((notice) => notice.kind === "autoReviewDenied" && notice.reviewId && approveDeniedOnce && guardianDenialEvent(state.autoReviews?.[current]?.[notice.reviewId])
            ? { ...notice, actions: [{ label: t("Approve once"), run: () => setApproveOncePrompt({ review: state.autoReviews[current][notice.reviewId], pending: false }) }] }
            : notice)]}
      onReveal={(file) => call("reveal-config-file", { path: file }).catch((error) => setError(error.message))}
      onTrust={canTrustProject ? trustProject : undefined} trusting={trustingProject} workspace={workdir || null} />
    );
    const approveOnce = approveOncePrompt && <SourceConfirmationDialog key="approve-once" title={t("Let {core} retry this once?", { core: coreName(boot?.core) })}
      body={deniedActionSummary(approveOncePrompt.review.action)} confirmLabel={t("Approve once")} pending={approveOncePrompt.pending}
      onConfirm={confirmApproveOnce} onCancel={() => setApproveOncePrompt(null)} />;
    return codeNoticeSlots ? <SourceCodeNoticeRegion session={current || null}>{bands}{stack}{approveOnce}</SourceCodeNoticeRegion> : <>{inlineCards}{bands}{stack}{approveOnce}</>;
  };
  const cloudHomeSelected = antigravityCloudEnabled && mode === "code" && !current && !!selectedCloudEnvironment;
  const cloudHomePermissionPending = cloudHomeSelected && !(boot || initSettled) && !permissionLayers.hasExplicitChoice;
  const selectedCloudDetails = selectedCloudEnvironment ? cloudEnvironmentDetails(selectedCloudEnvironment) : null;
  const cloudEnvironmentLine = cloudHomeSelected && cloudStatus?.available === false
    ? { kind: "blocking", content: <CloudEnvironmentStatusLine kind="missing" onRefresh={() => void refreshCloudStatus()} /> }
    : cloudHomeSelected && cloudStatus?.available === true && cloudStatus?.signedIn === false
      ? { kind: "blocking", content: <CloudEnvironmentStatusLine kind="signed-out" onSignIn={hasSignInOptions(boot?.core) ? startCoreSignIn : null} onRefresh={() => void refreshCloudStatus()} /> }
      : null;
  const renderMainComposer = ({ notices = false } = {}) => (
    <CdsRoot density={windowDensity} font={cdsFont} platform="desktop" experimental={codePaneExperimental} className="contents">
    <CdsCoreRoot font={cdsCoreFont} platform="desktop" experimental={codePaneExperimental} className="contents">
    <SourceComposer
      afterComposer={!current && mode === "code" && hasPane ? <SourceTaskBacklog folder={workdir} call={call}
        onTake={takeStartTask} onFocusComposer={() => textarea.current?.focus()} onError={setError} /> : undefined}
      fastMode={fastEnabled}
      speedLabel={activeTier?.name ?? null}
      fastAvailable={!!fastTier}
      // Dynamic workflows (Claude Code's prompt input): the keyword's notice (alt+w ignores it for this prompt) and the
      // Ultracode switch (the model pill's `· Ultracode`); the keyword is highlighted while it counts.
      workflowKeyword={keywordMatches.length ? { ignored: keywordIgnored, onToggle: () => setKeywordIgnored((value) => !value) } : null}
      ultracode={ultracodeOn}
      commandContext={commandContext} onCommand={executeCommand} commandScope={current}
      // cc43287c9 :28625-28628 historyResetKey `${draftKey}:${sessionId}` only for an existing
      // session (the New draft has no history); getHumanPrompts = OE over the open thread.
      historyResetKey={current ? `${mode}:${current}` : projectDraftId ? homeDraftKey : undefined}
      getHumanPrompts={() => humanPrompts(shownUserItems(items)).map((text) => (text.includes("<!-- attach") ? withoutAttachMarkers(text) : text)) /* W14-code r4 R4T-08f */}
      // F12: no onDismiss in commit mode; the counts toggle Changes (git-status-card 5024-5045 Zn toggle:true);
      // a revisited session shows its held snapshot until its own status arrives.
      // '!' shell mode (shell-mode-model.mjs) is the composer's own bash mode (Claude's bashModeAvailable): the purple
      // 'bash' badge and ring, no note above the card.
      shellMode={mode === "code" ? shellModeKind(boot?.core, shellOptions) : null}
      // B08: an existing PR (bandPrView) sets view/merged/queued mode and shows only the PR (c96d752d0 Zje
      // `vt = !N&&V ? "commit" : hMe(N,…)`, W14-code r7 css7-git-band-prbarrow); the chips' menus are EL's (see below).
      beforeComposer={mode === 'chat' ? <ChatImageLimitNotice notice={chatImageNotice} conversationId={current || null} /> /* w13-close-chat-composer: shared-7 Cv band */ : mode === 'code' ? <>{notices && renderSessionNotices(true) /* W14-code r4 shell: cc43287c9 Bde, before the composer and its chin */}{current && !railHidesBand && (bandStatus ? <SessionBandChanges status={bandStatus}
        // W14-code r7 css7-git-band-prbarrow: the band is c96d752d0 Sje's band branch — the generated EL (PrBarRow) without
        // layout "rail", over the rail row's props (source-session-rail-changes-adapters.jsx bandPrRowProps): the branch's PR
        // (view / merged / queued; no Commit beside it, Zje `vt = hMe(N, …)`), Create PR, else Commit changes; Zje's
        // repoMenu (mke over railRepoMenuItems), branchMenuItems [Open in terminal], branchUrl and behind (JAe).
        pr={bandPrView} prAction={bandPr} verb={{ onClick: sendCommitTurn, disabled: commitDisabled, disabledReason: commitDisabledReason }}
        hint={bandPr?.hint ? { cause: bandPr.hint, onInstall: (url) => call("external", { url }).catch(actionFailed("open-link")),
          onRunInTerminal: terminalAvailable ? (command) => { runInTerminal(command, "sh").catch((e) => setError(e.message)); } : null } : null}
        warning={prStatusWarning(bandLookup)} onOpenPr={(url) => call("external", { url }).catch(actionFailed("open-link"))}
        behind={behindIndicator(bandStatus.comparison, bandStatus.detached ? null : bandStatus.branch)} branchUrl={bandBranchUrl}
        repoMenuItems={(intl) => railRepoMenuItems(intl, { cwd: bandStatus.cwd || workdir, localCwd: bandStatus.cwd || workdir, terminalCwd: workdir },
          { revealFolder: (cwd) => call("reveal-folder", { cwd }).catch(actionFailed("reveal")), copyText: (text, message) => copyWithToast(text, message),
            openTerminal: () => openTerminalIn(workdir).catch((e) => setError(terminalError(e, t("Failed to open terminal tab")))) })}
        branchMenuItems={[{ label: t("Open in terminal"), separatorBefore: true, onSelect: () => openTerminalIn(workdir).catch((e) => setError(terminalError(e, t("Failed to open terminal tab")))) }]}
        onOpenChanges={() => setPanel("changes")} onToggleChanges={() => togglePaneTile("changes")} onMeasured={rememberBandHeight} />
        // Sje's stale hold (gje / sAe): the revisited session's last row, held inert at its remembered height.
        : bandHold ? <SessionBandHold status={bandHold.status} heightPx={bandHold.heightPx} /> : null)}</> : false}
      // Quiet Start (2026-12-14 Claude Desktop): Code Home mounts Clawd on the 2-row composer card (quietStart).
      quietStart={quietStart && mode === "code" && !current && !cloudViewActive && section === "new"}
      showPet={false}
      // marlin-chin (U-MARLIN): ca2ef848d Zle's chin child, H9 `inline: !0` for the open Chat conversation.
      // cowork-r4-04: shared-36 PT isAnsweringQuestion (shared-9 gO `mo`): a question a message can answer is waiting.
      chatAnsweringQuestion={mode !== "code" && shownApprovals.some((request) => !!dismissQuestionPayload(request))}
      chatDisclaimer={(mode === "chat" || (mode === "cowork" && isIncognitoSession(current, sessionMetadata))) && current ? <SourceChatDisclaimer inline conversationUuid={current} onOpenLink={transcriptActions.onOpenLink} incognito={isIncognitoSession(current, sessionMetadata)} surface={mode} /> : null}
      showContext={mode === "code" && !current}
      // cc43287c9 :28686 placeholder Yn ? 'Type / for commands' : 'Describe a task or ask a question'
      // (Yn = Pn?.id ?? null, :27454) — composer-placeholder.mjs; chat mode keeps its own copy.
      placeholder={section === 'projects' ? t('What would you like to work on in this project?') : composerPlaceholder({ sessionId: current, mode, firstRun: composerFirstRun({ sessionsLoaded, sessionCount: sessions.length + (hiddenSessions?.otherEngine || 0) + (hiddenSessions?.missing || 0), stats: statsSnapshot }) })}
      suggestion={current && boot?.config?.promptSuggestions !== false ? promptSuggestions[current] ?? null : null}
      onAcceptSuggestion={() => setPromptSuggestions((all) => ({ ...all, [current]: null }))}
      draft={draft}
      setDraft={setDraft}
      textarea={textarea}
      attachments={attachments}
      // ca80fca8d pk: the draft's agent (an @ Agents pick or the Mode menu's agent) and GitHub issue pills.
      contextPills={current ? [] : [
        ...(primaryAgents && agentChoices[""] ? [{ kind: "agent", label: agentChoices[""], icon: "Agent",
          onRemove: () => setAgentChoices((choices) => { const { [""]: _dropped, ...rest } = choices; return rest; }) }] : []),
        ...(draftIssue ? [{ kind: "issue", label: draftIssue.label, icon: "Placeholder", loading: draftIssue.bodyStatus === "loading", content: true,
          onOpen: draftIssue.url ? () => call("external", { url: draftIssue.url }).catch(actionFailed("open-link")) : undefined,
          onRemove: () => setDraftIssue(null) }] : []),
      ]}
      onRemoveAttachment={removeComposerAttachment}
      // R06 pill click (c099c328d Gl :3542-3550, adapted): a file opens in the Files pane (F11 viewer), a directory is revealed.
      onOpenAttachmentFile={(entry, action) => action === "reveal" ? transcriptActions.onRevealFile?.(entry.path)
        : openFileRef({ path: pathChoices(entry.path, workdir)?.relative || entry.path })}
      // w12c-wiring (w12b-changes-files cf-01; cc43287c9 lg): a Comment tile reopens its Files line (source "file", UT at
      // `line:e.endLine`) or reveals its Changes diff at the annotation's anchor (IC + tI.scrollToAnnotation).
      onEditHeldText={(id, text) => setAttachments((entries) => editHeldText(entries, id, text))}
      onClickAnnotation={(annotation) => { const target = annotationClickTarget(annotation); if (!target) return;
        if (target.pane === "files") openFileRef({ path: target.path, line: target.line });
        else { requestDiffReveal(target.path, { anchor: target.anchor }); setPanel("changes"); } }}
      onStageFiles={(files, options) => void stageComposerIntake(files, options)}
      onAddFolders={addFolderFiles}
      fileContextOwner={fileContextOwner}
      dropRef={mode === "code" ? paneDropRef : undefined}
      searchFiles={searchMentionFiles}
      onMention={rememberMention}
      queueEnabled={!!current && running && !!boot?.connected && !session?.archived}
      onSubmit={(...args) => { if (section === 'projects') setSection('new'); return send(...args); }}
      // cc43287c9 :28620 stayOnDraftHint (cn === 'draft' && !Yn): ⌘⏎ on Home is 'Send and stay here'.
      stayOnDraft={!current}
      // ca80fca8d vP v enableForkSubmit: the Send tooltip's ⌘⌥⏎ 'Send in a forked session' row, where send(priority 'fork')
      // can run /fork with the draft (an open, live session whose core serves thread/fork).
      forkAvailable={mode === "code" && !!current && !session?.archived && !!boot?.connected && !unsupportedCommand("fork", commandContext)}
      running={running}
      sending={sending || actionPending}
      // w11-submit-queue-wiring (3.6556.2 c227f4d5e wF `Is=Zt||it` → KM submitQueued): a held submit (a Home start behind the
      // branch check, or a message behind the send in flight) keeps the Send busy; while a message send is in flight Enter
      // still reaches send(), which holds other text (hs) instead of dropping it.
      submitHeld={heldSubmitQueued(heldStart)}
      holdWhileSending={!!sendInFlight.current && !actionPending}
      stopping={stopping}
      // cc43287c9-BMbiZYzF.js:27612 Jr / :28636-28638: the editor stays typeable while the session loads or
      // the core is away (only an archived session locks it); sending waits for both (send() checks too).
      // Jr also holds `c > 0`: Home stays locked while a 'Send and stay here' spawn is in flight.
      editable={!session?.archived && !(backgroundSpawns > 0 && !current)}
      canSubmit={cloudHomeSelected ? !loading : (!!boot?.connected && !loading)}
      // Enter while sending is gated: say why under the composer (still starting, or a session loading).
      connectingHint={cloudHomeSelected ? undefined
        : !boot?.connected && (loading || !initSettled) ? t("Still connecting to DeepSeek. Try again in a moment.")
        : boot?.connected && loading ? t("Wait for the session to load") : undefined}
      // Escape belongs to the topmost local layer (the window handler above) before it stops a turn.
      // A pending approval, plan or question card claims it too: Esc answers the card (Deny, Revise…) through
      // its document hotkeys, and when the card does not take it (a draft here) it must not stop the turn.
      escapeClaimed={!!(settings || actionDialog || rename || whatsNew || workflowLaunch || bypassMode.confirming || confirmDelete || worktreeQueue.length || localEnvOpen || showSearch || environmentEditor || (effectiveCollapsed && peek.hovering)
        || (current && shownApprovals.length > 0 && !!boot?.connected && !loading))}
      // Esc Esc (code-workspace.js Gl → openRewindPicker): Rewind for an idle, live session whose core serves
      // thread/revert and that has a turn to go back to, as the message menu's 'Rewind to here'.
      onRewind={current && !running && !session?.archived && boot?.connected && codeRewindServed(current, boot?.core?.capabilities, sessionMetadata)
        && items.some((item) => item.type === "userMessage" && item.turnId && item.turnId !== state.active[current])
        ? () => { void executeCommand("rewind", "", undefined); } : null}
      // c099c328d :11162-11188 / cc43287c9 :28653 onEmptyArrowUp = handleDequeueLastQueued (:31152-31156).
      onEmptyArrowUp={() => {
        const last = queue.threadId === current ? lastDequeueable(queue) : null;
        if (!last) return false;
        queueEdit(last.id);
        return true;
      }}
      mentions={mentions}
      mentionActions={mentionActions}
      // A DeepSeek core without a key: the warning row stands in for the sign-in gate (send() refuses), and
      // its Add key opens the same key step as the home key card's.
      warning={!cloudHomeSelected && boot !== null && boot?.connected === false && !loading ? t("Connection to {core} lost.", { core: coreName(boot?.core ?? bootEngine(boot)) })
        : !cloudHomeSelected && boot?.connected && boot.account?.deepseek && !boot.account.account ? t("Add a DeepSeek API key to start a session.")
        : signInRequired && !cloudHomeSelected ? t("Sign in to {name} to start a session.", { name: signInPrompt.name }) : undefined}
      // A missing sign-in's action is the sign-in itself (send() starts it too); a missing DeepSeek key's is
      // Add key, setup's Connect a model step like the home key card's (it saves the key and restarts the
      // core); any other sign-in prompt re-reads account/read; a lost connection reconnects.
      onReconnect={signInRequired && !cloudHomeSelected ? startCoreSignIn : !cloudHomeSelected && boot?.connected && boot.account?.deepseek && !boot.account.account ? () => setOnboarding("connect")
        : boot?.connected && signInPrompt ? () => call("account-auth", { operation: "refresh" }).catch((e) => setError(e.message)) : reconnect}
      warningActions={HOST_PLATFORM === "win32" && mode === "code" && !current && !cloudHomeSelected && boot?.connected && boot.account?.deepseek && !boot.account.account && <>
        <button type="button" className="sc-warning-action" onClick={() => call("account-auth", { operation: "refresh" }).catch(e => setError(e.message))}>{t("Refresh")}</button>
        <button type="button" className="sc-warning-action" onClick={() => call("external", { url: DEEPSEEK_KEYS_URL }).catch(e => setError(e.message))}>{t("Get an API key")}</button>
      </>}
      reconnectLabel={signInRequired && !cloudHomeSelected ? t("Sign in") : !cloudHomeSelected && boot?.connected && boot.account?.deepseek && !boot.account.account ? t("Add key") : undefined}
      onStop={stop}
      workdir={workdir}
      environmentName={selectedCloudEnvironment?.name ?? selectedEnvironment?.name}
      environmentKind={selectedCloudEnvironment ? "cloud" : "local"}
      cloudRepos={selectedCloudDetails?.repos ?? []}
      cloudProject={selectedCloudDetails?.project ?? ""}
      onCloudRepoClick={selectedCloudDetails ? () => editSavedEnvironment(selectedCloudDetails.isDefault ? null : selectedCloudDetails.id) : null}
      onCloudBranchClick={selectedCloudDetails ? () => editSavedEnvironment(selectedCloudDetails.isDefault ? null : selectedCloudDetails.id) : null}
      environmentLine={environmentFolderGone && selectedEnvironment ? { kind: "blocking", content: <EnvironmentGoneLine name={selectedEnvironment.name} folder={selectedEnvironment.target.cwd} onEdit={() => editSavedEnvironment(selectedEnvironment.id)} /> } : cloudEnvironmentLine}
      environmentMenu={mode === 'code' && !current}
      gitRequired={mode === "code" && !current && worktree && !workspaceInfo?.isRepo && workspaceInfo?.gitUnavailable ? gitWarning(workspaceInfo.gitUnavailable) : undefined}
      onMenu={openMenu}
      model={chosen}
      effort={effort}
      // Before init() settles the saved mode is unknown: null makes the chip a neutral "Mode" placeholder.
      // Antigravity Cloud Home decouples from local ACP boot so it never shows an aria-busy skeleton pill.
      permission={cloudHomeSelected ? (cloudHomePermissionPending ? "default" : effectivePermission) : (boot || initSettled ? effectivePermission : null)}
      defaultPermission={permission}
      permissionChipLabel={cloudHomePermissionPending ? t("Permissions") : null}
      // fix4 permission-capsule: the Chat / Cowork new page's dl picker (shared-8 kJ → wq, its own CDS Dropdown) applies a pick here.
      onPermissionChange={(value) => bypassMode.select(value)}
      permissionOpen={menu?.kind === "permission"}
      modelOpen={menu?.kind === "model"}
      // chat-home r1-05: the Chat / Cowork card's model menu is shared-8 $H's own CDS Dropdown (Root / Trigger in
      // source-chat-composer.jsx); this is its Popup (KH, source-chat-model-menu.jsx), opened by the host menu state.
      chatModelMenu={mode !== "code" ? <SourceChatModelMenu models={models} selected={model} groupByProvider={modelMenuByProvider} defaultModel={boot?.config?.model || null} isNewConversation={!current}
        onSelect={m => { Promise.resolve(chooseModel({model:m.model, effort:m.defaultReasoningEffort})).catch(e=>setError(e.message)); }} effortOpen={!!menu?.data?.effortOpen}
        effort={efforts.length > 0 ? { levels: markDefaultEffort(efforts, chosen?.defaultReasoningEffort), value: effort, onPick: pickEffort } : null}
        thinking={chatThinking && { ...chatThinking, onToggle: toggleChatThinking }} /> : undefined}
      // r2 chat-home-r2-01 + composer-12: Chat / Cowork and Code "+" menus all render via their own CDS Dropdown.
      chatAddMenu={mode === "chat" || mode === "cowork" ? (menu?.kind === "add" ? menuContent() : null) : undefined}
      codeAddMenu={mode === "code" ? (menu?.kind === "add" ? menuContent() : null) : undefined}
      modelsLoading={cloudHomeSelected ? false : boot === null}
      menuKind={menu?.kind}
      usage={state.usage[current]} planUsage={planUsage}
      // c360a9e1c hd Y: with no session (sessionRef null) the trigger reads 'Context 0'.
      usageFresh={!current}
      mode={mode}
      onCodeMode={mode === "chat" ? () => switchMode("code") : undefined}
      surfaceFolder={current ? workdir : boot?.config?.surfaceFolders?.[mode]}
      incognito={incognitoDraft || (isIncognitoSurface(mode) && isIncognitoSession(current, sessionMetadata))} // w13-close-chat-composer: shared-9 wD Ae → vm variant "incognito"
      surfaceFolderLabel={boot?.config?.localProjects?.find(project => project.id === (current ? sessionMetadata[current]?.projectId : projectDraftId))?.name}
      // composer fix2 (新增第 2 / 8 题): the hub home chin's LY picker lists the local projects; a pick toggles the draft's
      // project (as the + menu's "Add to project" does for a draft).
      projectPicker={!current && (mode === "chat" || mode === "cowork") ? { projects: boot?.config?.localProjects ?? [], selectedId: projectDraftId, onPick: (id) => {
        const next = id === projectDraftRef.current ? null : id;
        forgetDraft(browserStorage(), draftKey(null, modeRef.current, projectDraftRef.current), { text: liveComposer.current?.text ?? "" });
        projectDraftRef.current = next;
        setProjectDraftId(next);
      } } : null}
      surfacePreviewPrompt={!current && mode === 'cowork' && section === 'new' ? homeIdeaPreview : undefined}
      onClearSurfacePreview={() => setHomeIdeaPreview(undefined)}
      onFolder={folder}
      folderMenu={!recentFolderList.browseDirectly}
      additionalFolders={additionalFolders}
      draftGroup={mode === "code" && !current && draftGroupId ? customGroups.find((group) => group.id === draftGroupId) ?? null : null}
      onClearDraftGroup={() => setDraftGroup(null)}
      spawnNotice={spawnNotice}
      onUseSuggestedCommand={(command) => { setDraft(`/${command} `); setSpawnNotice(null); textarea.current?.focus(); }}
    />
    </CdsCoreRoot>
    </CdsRoot>
  );
  const composerEscapeClaimed = !!(settings || actionDialog || rename || whatsNew || workflowLaunch || bypassMode.confirming || confirmDelete || worktreeQueue.length || localEnvOpen || showSearch || environmentEditor || (effectiveCollapsed && peek.hovering));
  const activeCloudUsage = activeCloudSession
    ? normalizeCloudContextUsage(
        telemetryToComposerUsage(
          activeCloudSnapshot?.telemetry ?? (activeCloudSession.contextWindow ? { context_window: activeCloudSession.contextWindow } : null),
        ),
        activeCloudSnapshot?.telemetry?.context_window ?? activeCloudSession.contextWindow ?? null,
      )
    : null;
  const activeCloudDraft = activeCloudSession ? (cloudDrafts[activeCloudSession.id] ?? "") : "";
  const setActiveCloudDraft = (next) => {
    if (!activeCloudSession) return;
    const id = activeCloudSession.id;
    setCloudDrafts((prev) => ({
      ...prev,
      [id]: typeof next === "function" ? next(prev[id] ?? "") : next,
    }));
  };
  const attachCloudQuoteToDraft = useCallback((text) => {
    if (!activeCloudSession) return;
    const quoted = quoteBlock(text);
    if (!quoted) return;
    setActiveCloudDraft((prev) => (prev && prev.trim() ? `${prev.replace(/\s+$/, "")}\n\n${quoted}\n` : `${quoted}\n`));
    requestAnimationFrame(() => cloudTextarea.current?.focus?.());
  }, [activeCloudSession?.id]);
  const openCloudFilePath = useCallback((filePath) => {
    const clean = typeof filePath === "string" ? filePath.trim() : "";
    if (!clean) return;
    if (workdir && (clean === workdir || clean.startsWith(`${workdir}/`))) {
      openFileRef({ path: clean });
      return;
    }
    navigator.clipboard?.writeText?.(clean).catch(() => {});
    toasts?.add?.(t("Copied path: {path}", { path: clean }), { variant: "neutral" });
  }, [workdir, openFileRef, toasts]);
  const cloudCodeBlockActions = useMemo(() => {
    if (!activeCloudSession || !cloudApi) return null;
    const id = activeCloudSession.id;
    return {
      sessionKey: `cloud:${id}`,
      powerShell: false,
      inlineRun: () => null,
      subscribeInline: () => () => {},
      runRecord: () => undefined,
      run: (_runId, command) => {
        if (!command) return;
        openCloudTerminalTile(id);
        void cloudApi.call("send", { id, text: `Run \`${command}\`` }).catch(() => {});
      },
      cancel: () => { void interruptAntigravityCloudSession(id); },
      openInTerminal: () => { openCloudTerminalTile(id); },
      bashTurn: null,
    };
  }, [activeCloudSession?.id, cloudApi, openCloudTerminalTile]);
  const renderCloudComposer = () => (
    <CdsRoot density={windowDensity} font={cdsFont} className="contents">
      <SourceAntigravityCloudComposer
        session={activeCloudSession}
        snapshot={activeCloudSnapshot}
        usage={activeCloudUsage}
        planUsage={planUsage}
        models={models}
        fallbackModel={chosen}
        fallbackEffort={effort}
        draft={activeCloudDraft}
        setDraft={setActiveCloudDraft}
        textarea={cloudTextarea}
        sending={cloudSending}
        stopping={!!cloudStopping[activeCloudSession?.id]}
        isPanelActive={splitActive}
        escapeClaimed={composerEscapeClaimed}
        menuKind={menu?.kind}
        windowDensity={windowDensity}
        cdsFont={cdsFont}
        cdsCoreFont={cdsCoreFont}
        codePaneExperimental={codePaneExperimental}
        onOpenMenu={openMenu}
        onCloseMenu={closeMenu}
        onSendPrompt={(id, text, opts) => void sendAntigravityCloudPrompt(id, text, opts)}
        onInterrupt={(id) => void interruptAntigravityCloudSession(id)}
        onSwitchTerminal={(id) => openCloudTerminalTile(id)}
      />
    </CdsRoot>
  );
  const activeCloudOrigin = cloudViewActive ? (() => {
    const isRunning = activeCloudSession.status === "running";
    const isAwaiting = isRunning && !!(activeCloudSnapshot?.pendingPrompt || activeCloudSession.toolConfirmationPending);
    const isWorking = isRunning && !isAwaiting && !!(activeCloudSnapshot?.responding ?? activeCloudSession.responding);
    const agentState = activeCloudSnapshot?.agentState ?? activeCloudSession.agentState ?? "initializing";
    const hasTurn = (activeCloudSnapshot?.items?.length ?? 0) > 0;
    const isConnecting = isRunning && !isAwaiting && !hasTurn && agentState === "initializing";
    const status = !isRunning ? "disconnected" : isAwaiting ? "waitingForYou" : isConnecting ? "connecting" : isWorking ? "working" : "connected";
    const statusLabel = status === "disconnected" ? t("Disconnected")
      : status === "waitingForYou" ? t("Needs input")
      : status === "connecting" ? t("Starting…")
      : status === "working" ? t("Working")
      : t("Connected");
    const repos = Array.isArray(activeCloudSession.repos)
      ? activeCloudSession.repos.filter((repo) => typeof repo?.key === "string" && repo.key.trim())
      : [];
    const primaryRepo = repos[0]?.key ?? null;
    const extraRepoCount = repos.length > 1 ? repos.length - 1 : 0;
    const branch = repos[0]?.branch || null;
    const project = !activeCloudSnapshot?.projectFallback && typeof activeCloudSession.project === "string"
      ? activeCloudSession.project.trim()
      : "";
    const environmentName = localizeCloudEnvironmentName(activeCloudSession.environmentName);
    const account = cloudStatus?.account || cloudStatus?.email || boot?.account?.account?.email || "";
    const planTier = cloudStatus?.planTier || cloudStatus?.plan || "";
    const isDefaultEnvironment = !activeCloudSession.environmentId || activeCloudSession.environmentId === ANTIGRAVITY_CLOUD_DEFAULT_ID;
    const pillParts = [];
    if (primaryRepo) pillParts.push(branch ? `${primaryRepo} (${branch})` : primaryRepo);
    else if (project) pillParts.push(project);
    if (environmentName) pillParts.push(environmentName);
    return {
      sessionId: activeCloudSession.id,
      status,
      statusLabel,
      environmentName,
      isDefaultEnvironment,
      environmentId: activeCloudSession.environmentId || null,
      primaryRepo,
      extraRepoCount,
      branch,
      project,
      account,
      planTier,
      pillTooltip: pillParts.join(" · ") || environmentName,
      restarting: !!cloudRestarting[activeCloudSession.id],
      onRestart: () => void restartAntigravityCloudSession(activeCloudSession.id),
      onEditEnvironment: () => editCloudSessionEnvironment(activeCloudSession),
    };
  })() : null;
  const titlebarSession = cloudViewActive
    ? {
        id: `cloud:${activeCloudSession.id}`,
        cloudId: activeCloudSession.id,
        cloud: true,
        isCloud: true,
        cloudSession: activeCloudSession,
        name: activeCloudTitle,
        preview: "",
        cwd: "",
        archived: false,
      }
    : session;
  const cloudRailData = cloudViewActive ? {
    environmentName: activeCloudOrigin.environmentName,
    status: activeCloudOrigin.status,
    account: activeCloudOrigin.account,
    planTier: activeCloudOrigin.planTier,
    project: activeCloudOrigin.project,
    repos: Array.isArray(activeCloudSession.repos)
      ? activeCloudSession.repos.filter((repo) => typeof repo?.key === "string" && repo.key.trim())
      : [],
    onEditEnvironment: () => editCloudSessionEnvironment(activeCloudSession),
    onOpenProjects: () => openCloudTerminalAndSend(activeCloudSession.id, "/projects"),
    onOpenResume: () => openCloudTerminalAndSend(activeCloudSession.id, "/resume"),
    onOpenExternal: (url) => call("external", { url }).catch(actionFailed("open-link")),
    copyText: (text, message) => copyWithToast(text, message),
    context: {
      usage: activeCloudUsage,
      core: boot?.core,
      modelId: activeCloudSession.model?.id || model || null,
      running: activeCloudSession.status === "running" && (activeCloudSnapshot?.responding ?? activeCloudSession.responding ?? false),
      connected: activeCloudSession.status === "running",
      compacting: false,
      fresh: !activeCloudUsage,
      onCompact: undefined,
    },
  } : null;
  // R4f-rail SR-7: the chat tile's data for the session rail (source-session-rail.jsx SessionRailRow and fO's host stand-in):
  // the session record comes from main (session-rail-meta), the rest is what this tile already shows — the folder's git
  // status and the band's Commit, the transcript's output files, the Preview pane's servers, the Background tasks pane's
  // tasks and stops, and the Finder / clipboard / terminal actions of the band's folder menu.
  const sessionRailHost = {
    call, desktop: api, cwd: workdir, items: state.items[current], transcriptRef, coreName: coreName(boot?.core), recordKey: `${session?.archived === true}`, mountKey: current ?? (cloudViewActive ? `cloud:${activeCloudSession.id}` : "draft"),
    // W14-code r4 shell fr4-12a: the rail's Goal card (railGoal over the core's goal) and its Edit goal.
    goal: current ? state.goals?.[current] ?? null : null, editGoal: session?.archived ? undefined : editGoal,
    readOnly: !!session?.archived, isPanelActive: splitActive, onRequestComposerFocus: () => (cloudViewActiveRef.current ? cloudTextarea.current : textarea.current)?.focus(),
    environmentId: current ? sessionMetadata[current]?.environmentId : undefined, savedEnvironments: savedEnvironments.environments,
    // R4i-rail RL1: the Connectors card (the session's connector list from the Customize store, its opener Customize ›
    // Connectors while the core is connected) and the rail's Save environment (the saved environment dialog's save).
    connectors: boot?.connected ? { mcp: customizeSnapshot.mcp, load: () => customizeStore.loadMcp({ cwd: workdir || cwd, threadId: current ?? null }) } : undefined,
    openSessionMcpDialog: boot?.connected ? (id) => setSettings(sessionMcpSettingsPage(id)) : null,
    // w10-ccres-rail-openers: cf74bc599 TN `openSkills: Je ? Ye : null` (Je = shared-78 tQ, the skills feature; Ye opens
    // the skills page): the Context card's Skills row opens Customize › Skills while the core is connected.
    openSkills: boot?.connected ? () => setSettings("customize-skills") : null,
    // R4i-rail RL3: the Context card's source (source-session-rail-context-adapters.jsx), the composer usage popover's own:
    // the thread tokenUsage report, the core's auto-compact limit, and its Compact session (executeCommand("compact")).
    context: current ? { usage: state.usage[current] ?? null, core: boot?.core, modelId: model || null,
      contextUsageId: current, readContextUsage: (id) => call("context-usage", { threadId: id, cwd: workdir }),
      running: running || (actionPending && operation?.operation !== "compact"), connected: !!boot?.connected,
      compacting: operation?.operation === "compact" && actionPending, fresh: !state.usage[current] && !(state.items[current]?.length > 0),
      onCompact: !session?.archived && !unsupportedMethods?.includes("thread/compact/start") ? () => executeCommand("compact") : undefined } : undefined,
    recentFolders: recentFolderList.rows, openLocalEnvironment: () => setLocalEnvOpen(true),
    saveEnvironment: async (value) => { const result = await savedEnvironments.run({ op: 'save', value }); await selectSavedEnvironment(result.environment.id); return result.environment; },
    gitStatus: bandStatus, gitError: !!gitStatusError,
    changes: { diffOpenable: canViewChanges, onOpen: () => setPanel("changes"), onToggle: () => togglePaneTile("changes"), hasChord: !openPanes.has("changes"),
      verb: { onClick: sendCommitTurn, disabled: commitDisabled, disabledReason: commitDisabledReason },
      warning: prStatusWarning(bandLookup),
      // R4i-rail RL2: the PR rows reuse the band's data (no new lookup): the branch's PR and its Create PR action.
      pr: bandPrView, prAction: bandPr, onOpenPr: (url) => call("external", { url }).catch(actionFailed("open-link")),
      // R4i-rail fix: the band's GitHub CLI hint (gh missing / signed out) on the rail's PR row, with the band's handlers.
      hint: bandPr?.hint ? { cause: bandPr.hint, onInstall: (url) => call("external", { url }).catch(actionFailed("open-link")),
        onRunInTerminal: terminalAvailable ? (command) => { runInTerminal(command, "sh").catch((e) => setError(e.message)); } : null } : null },
    preview: { snapshot: previewSnapshot, available: previewAvailable },
    openPanes, openPane: openPaneTile,
    tasks, stopTask: stopBackgroundTask, taskStatusFlags,
    // w10-ccres-rail-openers: c227f4d5e mQ `l === void 0 ? s === void 0 ? n("tasks") : r(s) : i("tasks", {kind: "subagent",
    // ...l}, {fromRoot: !0})`: a sub-agent row (agent { toolUseId, description }) pushes that agent's view from the root.
    openTasks: (request) => openRailTask(request, { tasks, changeTileView, openAgent, setTaskFocus, openPane: openPaneTile }),
    openFile: (path, line, endLine) => openFileRef({ path: pathChoices(path, workdir)?.relative || path, line, endLine }),
    revealFolder: (dir) => { call("reveal-folder", { cwd: dir }).catch(actionFailed("reveal")); },
    copyText: (text, message) => copyWithToast(text, message),
    openTerminal: terminalAvailable ? (dir) => { openTerminalIn(dir).catch((e) => setError(terminalError(e, t("Failed to open terminal tab")))); } : undefined,
    // w10-ccres-rail-env-edit: the rail's Edit environment (c73f45bc3 pu onUpdate, `lu(r, t, {source: "session_rail", touch:
    // !1})`) writes the saved environment in place without selecting it; Delete environment as main's environment editor.
    updateEnvironment: (id, value) => savedEnvironments.run({ op: 'save', id, value }),
    deleteEnvironment: (id) => savedEnvironments.run({ op: 'delete', id }),
    askDeleteEnvironment,
    cloud: cloudViewActive ? cloudRailData : null,
  };
  // W14-code r4 sidebar-new fr4-06: the Routines section's open handlers (shared-21 y3 `b(t, e)` / `x(f, e)`) and X4's
  // leave-after-delete, over the Routines page selection and the session navigation the rest of the app uses.
  const openSidebarRoutine = (id) => { setRoutineSelection(id); setSection('routines'); };
  const openSidebarRoutineRun = (id) => navigate(id);
  const leaveDeletedRoutine = (id) => { setRoutineSelection((selected) => (selected === id ? null : selected)); };
  // frame-sidebar-nav 4.16336.0 (relink-prep/plan.json mainJsxMinimalChange): the official nav body's host value. Its
  // LocalSessions bridge lists the Code sessions in the official record shape; the official pathnames it navigates to come
  // back as host routes (frame-sidebar-nav-host.jsx officialPathToHostRoute); Search opens the host palette.
  const sidebarNavRoutes = {
    openSurface: (target, id) => {
      if (!id && navRemovalKeepsPage.current) { navRemovalKeepsPage.current = false; return; } // bugcheck-1206 #24 (keepPageAfterNavRemoval)
      if (!id && target !== mode) { void switchMode(target); return; } openInFocusedSide(id);
    },
    openRoutines: (id) => { closePeek(); setMenu(null); setRoutineSelection(id); setSection("routines"); },
    openSection: (key) => { closePeek(); setMenu(null); setRoutineSelection(null); setSection(key); },
    openSettings: (tab) => { setMenu(null); setSettings(tab); },
    showSessionsPage: () => showSessionsPage(mode),
  };
  // Group by › Model (frame-sidebar-nav-groups.jsx): the Code list's sessions by provider, offered on OpenCode while its
  // catalog spans providers (Claude, GPT, Zen, the user's own); a provider heading's "New session in" opens the New session
  // page on that provider's model (its most recent session's, else its default), the saved default model left as it is.
  const modelGroups = {
    offered: mode === "code" && modelMenuByProvider && modelProviderGroups(models, model) !== null,
    models,
    start: (provider, recent) => {
      const pick = providerStartModel(models, provider, recent);
      if (!pick) return;
      navigate(null);
      if (currentRef.current !== null) return; // held (unsaved file edits): the open session keeps its model
      setModel(pick.model);
      setEffort((value) => pick.supportedReasoningEfforts?.some((level) => level.reasoningEffort === value) ? value : pick.defaultReasoningEffort || value);
      setTimeout(() => textarea.current?.focus(), 0);
    },
  };
  // Group by › Core (frame-sidebar-nav-groups.jsx): offered while the Code list spans more than one core.
  const coreGroups = { offered: mode === "code" && navCores.length > 1, cores: navCores, coreOf: navCoreOfSession, start: (core) => void startInCore(core), warm: warmCore };
  // Multi-core sidebar toggle (CodeHeaderFilterControl): offered while another core exists or is hidden, so the user can
  // hide other cores' chats in one click and always restore them from the same header slot.
  const otherCoresToggle = { offered: mode === "code" && (allNavCores.length > 1 || hideOtherCores), hidden: hideOtherCores, onToggle: () => updateHideOtherCores((value) => !value) };
  const sidebarNavValue = {
    mode, section, modelGroups, coreGroups, otherCoresToggle, current: splitView.open ? splitView.sides[splitView.active].current : (current ?? (cloudViewActive ? `cloud:${activeCloudSession.id}` : null)), routineId: routineSelection, cloudSessionId: cloudViewActive ? activeCloudSession.id : null,
    localSessions: navLocalSessions, agentSessions: navAgentSessions,
    cloudLocalSessions: cloudNavRecords,
    // The manager's load state (getSessionList waits for "loaded"; "failed" is the settled init without a list, as the
    // SourceSidebar loading / loadFailed props below read it).
    localSessionsState: sessionsLoaded ? "loaded" : initSettled && !loading ? "failed" : "loading",
    // sidebar-titlebar r1-01: + archive / delete / rename, the LocalAgentModeSessions bridge's CoworkSessionRow actions.
    sessionAction: (action, id, payload) => ["fork", "archive", "delete", "rename"].includes(action)
      ? (typeof id === "string" && id.startsWith("cloud:")
        ? (action === "rename" ? renameSession(id, payload?.name ?? "")
          : action === "delete" ? closeAntigravityCloudSession(id.slice(6))
          : Promise.reject(new Error(t("This action is not available in OpenClaude Desktop."))))
        : keepPageAfterNavRemoval(action, id, sessionAction(action, sessions.find((session) => session.id === id) ?? { id }, payload)))
      : Promise.reject(new Error(t("This action is not available in OpenClaude Desktop."))),
    // sidebar-titlebar r2-01: the entry the official CommandPaletteToggle value carries ("default" / "search"); the Search row
    // opens "search" (closing the row menu as ⇧⌘K does).
    searchOpen: !!showSearch, searchEntry: showSearch || null,
    setSearchOpen: (open) => { if (open) setMenu(null); setShowSearch(open ? (open === "default" ? "default" : "search") : false); },
    navigateOfficial: (pathname) => { const routed = officialPathToHostRoute(pathname, sidebarNavRoutes, { mode }); if (!routed) console.warn(`frame-sidebar-nav: no host route for ${pathname}`); return routed; },
    openSplit: (id) => splitStore.open(id),
    openSurface: sidebarNavRoutes.openSurface,
    travel, account: { display_name: accountButton.name, full_name: accountButton.avatarName },
    markUnread: (id) => updateSessionMetadata(id, { unread: true }),
    // Multi-core sidebar: the official row's vmMark (generated shared-57 rC, frame-sidebar-nav host sessionVmMark): the row's
    // core logo while the Code list holds several cores' sessions, else nothing (the official row).
    sessionCoreMark: (id) => navCoreMarks.get(id),
    // The official unread store (cds-core shared-8 Y_) mirrors this metadata and writes its own changes back (syncUnread).
    sessionMetadata, updateSessionMetadata,
    // U-NAV-MENU: the official session row's right-click / ⋯ menu (frame-sidebar-nav-session-actions.jsx; c39a247c4 / ce4f4374c
    // are not shipped) opens the host's own session menu, SourceSidebarSessionMenu over sessionAction, as the classic sidebar did.
    openSessionMenu: (id, { anchor = null, point, starred } = {}) => {
      if (typeof id === "string" && id.startsWith("cloud:")) {
        const cloudId = id.slice(6);
        const cs = cloudSessions.find((entry) => entry.id === cloudId);
        if (!cs) return false;
        const target = {
          id,
          cloudId: cs.id,
          isCloud: true,
          cloudSession: cs,
          name: cloudSessionTitle(cs, cloudTitles),
          preview: "",
        };
        openMenu("session", anchor, target, undefined, point);
        return true;
      }
      const session = sessions.find((entry) => entry.id === id);
      if (!session) return false;
      if (starred !== undefined && starred !== !!sessionMetadata[id]?.pinned) updateSessionMetadata(id, { pinned: starred });
      openMenu("session", anchor, session, undefined, point);
      // sidebar-1: this row's Move to group lists and files into the nav's own sections (menu.nav), not config.customGroups.
      setMenu((m) => m?.kind === "session" && m.data === session ? { ...m, nav: true } : m);
      return true;
    },
    // AppFeatures.getSupportedFeatures (shared-25 Vi): the 4.16336.0 main-process answers this host has a backend for.
    supportedFeatures: hostSupportedFeaturesV4(boot?.core || engine),
    // U-NAV-IMPORT: the Code nav's Import history row (frame-sidebar-nav-import-row.jsx) opens the Import history dialog
    // (source-import-history.jsx): other agents' conversations on this Mac, picked one by one, into the running core.
    openImport: mode === "code" && boot?.connected
      ? () => { closePeek(); setMenu(null); setActionDialog({ kind: "import-history" }); }
      : undefined,
    // Multi-core sidebar: Import Core (source-import-core.jsx) puts another agent core in the sidebar.
    openImportCore: mode === "code" ? () => { closePeek(); setMenu(null); setActionDialog({ kind: "import-core" }); } : undefined,
    // U-01: the awaiting row's hover card body (frame-sidebar-nav-awaiting-body.jsx, the host answer for ca0409d7c) under
    // SidebarHoverCardHost: the session's pending approvals (state.approvals it owns, oldest first), runtime and answer.
    hoverCard: {
      requestsFor: (id) => (state.approvals || []).filter((approval) => approval?.params?.threadId && ownerThreadId(state, approval.params.threadId) === id),
      runtime: approvalRuntime.current, respond: respondApproval,
    },
  };
  // W14-code r4 sidebar-new fr4-06: the Code sidebar's Routines section host (source-sidebar-routines.jsx): the scheduler's
  // Code tasks at app level, the routine runs, the unread store and the delete confirmation. frame-sidebar-nav 4.16336.0: it
  // wraps the official KR's SidebarNavBody slot (shared-22 PI, sliced: HostSidebarNavBody with KR's props); SourceSidebar
  // draws only its host overlays there (slot "overlays": the ⌘K palette and its confirm dialog), none of the body column.
  const sidebarNavBody = (navProps) => (
      <SidebarRoutinesHost call={call} onEvent={api?.onEvent} sessions={sessions} metadata={sessionMetadata} state={state}
        updateSessionMetadata={updateSessionMetadata}
        pathname={routinesPathname({ mode, section, routineId: routineSelection, sessionId: current })}
        onOpenTask={openSidebarRoutine} onOpenSession={openSidebarRoutineRun} onTaskDeleted={leaveDeletedRoutine}>
      <HostSidebarNavBody value={sidebarNavValue} {...navProps} />
      <SourceSidebar
        onWarmCore={warmCore}
        homeMode={homeModeFor({ coworkEnabled: boot?.coworkEnabled === true })}
        localProjects={boot?.config?.localProjects}
        onViewProject={(project) => openLocalProject(project).catch((reason) => setError(reason.message))} // w13-close-cowork-sidebar: Bw View project
        windowActions={windowActions}
        paletteCommands={paletteCommands}
        models={models}
        repoIdentities={repoIdentities}
        // W14-code r4 sidebar-new fr4-07: the hover card host's approval runtime and answer (source-sidebar-hover-card.jsx
        // SidebarHoverCardHost runtime / respond; the rows' requests are state.approvals by owner thread).
        approvalRuntime={approvalRuntime.current}
        onRespondApproval={respondApproval}
        editors={editors}
        shareable={sessionsShareable}
        onStartSession={startSessionFromSearch}
        projectOrder={projectOrder}
        peekOpen={effectiveCollapsed && peek.hovering}
        onPeekEnter={peekEnter}
        onPeekLeave={peekLeave}
        // shared-22 GI: collapsed, the aside renders Sy (shared-21 CI) where its titlebar was.
        collapsedChrome={effectiveCollapsed ? <SourceCollapsedChrome onExpand={expandSidebar} peekOpen={peek.hovering} onPeekEnter={peekEnter} onPeekLeave={peekLeave}
          historyAt={historyAt} historyLength={history.length} travel={travel} trafficLightSpacer={fullScreen ? 0 : trafficLightSpacer} /> : null}
        sessions={sidebarSessions}
        onViewAllSessions={mode === "code" || mode === "chat" || mode === "cowork" ? showSessionsPage : undefined /* w13-close-chat-surface (E74): shared-21 nX, off Code View all is /chats on the Cowork rail too */}
        sidebarPreferences={sidebarPreferences}
        onSidebarPreferencesChange={updateSidebarPreferences}
        sessionMetadata={shownSessionMetadata}
        customGroups={customGroups}
        sidebarSections={sidebarSections}
        // w4-sidebar-filter (E17): Sessions' Group by › Environment buckets by these (sidebar-model.js environment branch).
        savedEnvironments={savedEnvironments.environments}
        pinnedOrder={pinnedOrder}
        knownFolders={groups.map(([dir]) => dir)}
        fallbackCwd={cwd}
        // shared-21 BQ/VQ/HQ: the skeleton while the first list read is pending (init, or a reconnect/Try again);
        // once init settled without a list (core not connected, or the read failed) "Couldn’t load your sessions"
        // with Try again: read the list again on a live core, else reconnect (which reads it).
        loading={!sessionsLoaded && (!initSettled || loading)}
        loadFailed={!sessionsLoaded && initSettled}
        onRetryLoad={() => boot?.connected ? loadSessions(boot).catch((error) => setError(error.message)) : reconnect()}
        unarchiving={unarchiving}
        onSessionAction={sessionAction} onConfirmDelete={(target) => void requestSessionDelete(target)}
        engine={boot?.core || engine}
        hiddenSessions={hiddenSessions}
        // 'N sessions could not be loaded': read them again, or drop the ones that still fail from the list.
        onRetryHidden={boot?.connected ? () => loadSessions(boot).catch((error) => setError(error.message)) : undefined}
        onForgetHidden={boot?.connected ? async () => {
          try {
            const { removed = [] } = await call("forget-sessions", { threadIds: hiddenSessions?.missingIds ?? [] }) ?? {};
            if (removed.length) setHiddenSessions((value) => value ? { ...value, missing: Math.max(0, value.missing - removed.length), missingIds: (value.missingIds ?? []).filter((id) => !removed.includes(id)) } : value);
            setBoot((value) => value?.config ? { ...value, config: { ...value.config, threadIds: (value.config.threadIds || []).filter((id) => !removed.includes(id)) } } : value);
          } catch (error) { setError(error.message); }
        } : undefined}
        forkUnavailable={unsupportedCommand("fork", commandContext) || undefined}
        onCreateGroup={createGroup}
        onCreateEnvironment={() => editSavedEnvironment()}
        // 3.6556.2 shared-22 IE / shared-20 Px (SB-06): a folder bucket's "Save as environment" opens the saved-environment
        // editor with that folder filled in (official Yv(void 0, place); host editor, E17).
        onSaveAsEnvironment={(target) => { closeMenu(); setEnvironmentEditor({ initialTarget: { ...target, additionalFolders: [] }, initialSettings: {} }); }}
        // w10-shell-sidebar-preset-menu (3.6556.2 shared-22 IE, W = "preset"): a saved-environment bucket's New session is
        // official `v(U, void 0, N.id)` (a new draft in that environment: the start card's selectSavedEnvironment), its Edit
        // environment `Yv(N.id)` (requestEnvironmentDialog({ editId })): the host editor on that environment (E17).
        onNewSessionInEnvironment={(id) => { navigate(null); selectSavedEnvironment(id); }}
        onEditEnvironment={(id) => editSavedEnvironment(id)}
        onGroupAction={groupAction}
        onSectionAction={sectionAction}
        collapsed={effectiveCollapsed}
        onCollapse={() => setSidebarCollapsed(!collapsedRef.current)}
        onCollapsedChange={setSidebarCollapsed}
        historyAt={historyAt}
        historyLength={history.length}
        travel={travel}
        mode={mode}
        onMode={switchMode}
        onNew={() => openInFocusedSide(null)}
        groups={groups}
        current={splitView.open ? splitView.sides[splitView.active].current : (current ?? (cloudViewActive ? `cloud:${activeCloudSession.id}` : null))}
        state={state}
        onOpen={openInFocusedSide}
        onProject={(dir) => pickRecentFolder(dir, { open: true })}
        onMenu={openMenu}
        onAccount={(e, entry) => openMenu("account", e.currentTarget, undefined, entry)}
        accountMenuOpen={menu?.kind === "account"}
        displayName={accountButton.name}
        accountLabel={accountButton.plan}
        avatarName={accountButton.avatarName}
        search={search}
        setSearch={setSearch}
        searchMatches={searchMatches?.query === search.trim() ? searchMatches.ids : null}
        showSearch={showSearch}
        setShowSearch={setShowSearch}
        deepSearch={!!boot?.connected && (coreSupports(boot?.core, "threadSearch") || mode === "chat" || mode === "cowork")}
        onOpenSettings={(section) => { setMenu(null); setSettings(section); }}
        onFolder={folder}
        sidebarWidth={sidebarWidth}
        setSidebarWidth={saveWidth}
        sidebarFloor={sidebarFloor}
        onSidebarFloor={setSidebarFloor}
        fullScreen={fullScreen}
        trafficLightSpacer={trafficLightSpacer}
        cdsFont={cdsFont}
        section={section}
        // Customize opens its real pages (Settings › Customize: Skills, Connectors, Plugins), not an empty surface.
        setSection={(key) => { if (key === "customize") { setMenu(null); setSettings("customize-skills"); } else { setRoutineSelection(null); setSection(key); } }}
        // frame-sidebar 4.16336.0: the official KR (generated/frame-sidebar) draws the aside, titlebar, tray and resize handle;
        // frame-sidebar-nav 4.16336.0: the official PI draws the body column (HostSidebarNavBody above).
        slot="overlays"
      /></SidebarRoutinesHost>
  );
  // frame-sidebar 4.16336.0 (src/frame-sidebar-host.jsx, productionPlan step 4): the main window's frame root is the official
  // DesktopFrame (shared-22 vB, `div.dframe-root.draggable-none` with data-sidebar-density / data-variant / data-collapsed /
  // data-fullscreen and the five root variables of its own) and its DesktopSidebar (KR, the aside). main.jsx answers vB/KR's
  // frame store (the sidebar model below under official field names), WindowState (fullScreen / zoomFactor) and slots
  // (sidebar body, account row, app switch, history nav, resize handle, announcer). The host-only root marks (desktop-app,
  // data-frame-mode) are written onto vB's root by the host's FrameSidebarDock slot. Session popouts, pane windows and the
  // secondary split side have no sidebar and keep the legacy root (`legacy` below) until vB's sidebarless path is verified.
  const frameHost = side === 0 && !NO_SIDEBAR ? {
    // integration-3 (frame-sidebar review P2): vB's CdsRoot takes the 4.16336.0 font token (shared-92 Ox: "anthropic" | "system"),
    // not the 3.6556.2 "sans" the legacy roots keep.
    mode, cdsFont: cdsCoreFont, platform: isMacPlatform() ? "mac" : /^Win/.test(globalThis.navigator?.platform ?? "") ? "windows" : "linux",
    sidebarless: !frameShellMounted({ isIncognito: incognitoShell }),
    // SB-0: the frame store is the official Y (driven above); the frame's host answers read only these.
    toggleSidebar: () => toggleSidebarRef.current?.(), peekEnter, peekLeave,
    fullScreen, zoomFactor, trafficLightSpacer: fullScreen ? 0 : trafficLightSpacer,
    ...hostRouteGutter({ mode, section }),
    history: { at: historyAt, length: history.length, travel },
    navBody: sidebarNavBody,
    // sidebar-body (surfaces-prod-2): the account tray (shared-22 QL / shared-19 QF), the mode switch (shared-21 x_) and the
    // resize handle (ZA) are sliced; the host answers them with its account, menu, switchMode, settings and sidebar model.
    account: { name: accountButton.name, plan: accountButton.plan, avatarName: accountButton.avatarName, menuOpen: menu?.kind === "account",
      openMenu: (e, entry) => openMenu("account", e.currentTarget, undefined, entry),
      // r2-03: the CDS Dropdown's controlled open state and its items (menuContent's account case, CdsDropdown parts).
      setMenuOpen: (open) => setMenu((m) => open ? (m?.kind === "account" ? m : { kind: "account", token: ++menuToken.current }) : (m?.kind === "account" ? null : m)),
      menuItems: menu?.kind === "account" ? menuContent() : null },
    homeMode: homeModeFor({ coworkEnabled: boot?.coworkEnabled === true }), switchMode,
    openSettings: (tab) => { setMenu(null); setSettings(tab); },
    announcer: <SourceLiveAnnouncer />,
    // shell-07 (6 index#DGt/#IWt): unread non-archived sessions surface the collapsed trigger attention dot & aria-label.
    sidebarAttention: (sessions ?? []).some((s) => !sessionArchived(s, sessionMetadata) && sessionMetadata[s.id]?.unread) ? "newItems" : undefined,
    rootAttributes: { "data-frame-mode": mode },
  } : null;
  return (
    <HostFrameRoot value={frameHost} legacy={{
      className: (
        // 3.6556.2 shared-22 oR: className "dframe-root draggable-none" (c6a992d55 .draggable-none{app-region:no-drag};
        // the titlebars' own drag regions sit inside and still win).
        "desktop-app dframe-root draggable-none" + (side > 0 ? " split-secondary" : "")
      ),
      // R01 / oR `"data-collapsed": F` (F = i && !0 || void 0): collapsed by the stored preference or the narrow viewport
      // (sidebar-main.js:15367-15372). The loaded shared-styles lay the collapsed frame out from it: the aside is the
      // trigger pill (SourceCollapsedChrome, passed below), its body the full-height drawer of width --df-peek-width.
      // A session popout / pane window has no sidebar, so no collapsed frame either.
      "data-collapsed": effectiveCollapsed && !NO_SIDEBAR && frameShellMounted({ isIncognito: incognitoShell }) || undefined,
      // oR `"data-sidebar-density": m` (m = Ha(), the density the aside also writes: source-sidebar.jsx data-density).
      "data-sidebar-density": "compact",
      "data-variant": "web",
      "data-frame-mode": mode,
      "data-session-popout": SESSION_POPOUT || undefined,
      "data-pane-window": PANE_WINDOW?.pane,
      // W14-code r4 r4pa-c03 (E90 / E95, GUI check): a pane window is c3af3d0ed S's `div.dframe-root` with cd377abb5 lr's
      // containerProps, `data-popout="traffic-lights"` (macOS, lights shown) and the --df-popout-zoom-out style below.
      "data-popout": paneWindowPopout?.["data-popout"],
      "data-fullscreen": fullScreen || undefined,
      // sidebar-main.js:15304-15320 dR mirrors the peek store onto the root (F08).
      "data-hovering": effectiveCollapsed && peek.hovering || undefined,
      "data-peeked": effectiveCollapsed && peek.peeked || undefined,
      // 3.6556.2 shared-22-Bwn3sJTG.js oR: --df-sidebar-width = shared-52 x_ max(sidebarWidth, sidebarFloor),
      // --df-sidebar-floor = lR sidebarFloor, the spacer = shared-10 Gn trafficLightSpacerWidth (0 in full screen) in
      // the app-top-offset formula, --df-window-border = XL({ macAppInWindow: !fullscreen, zoomFactor }) and
      // --df-drag-ghost-z = Wi (shared-46 kj = shared-frame au 9e3 + 1). Exactly oR's five; the drawer is placed by the
      // [data-collapsed] rules (no host --df-peek-top/-left any more).
      style: { "--df-sidebar-width": effectiveSidebarWidth(sidebarWidth, sidebarFloor) + "px", "--df-sidebar-floor": sidebarFloor + "px",
        "--df-traffic-light-spacer": `max(0px, calc(${fullScreen ? 0 : trafficLightSpacer}px - 1000 * max(0px, var(--app-top-offset, 0px) - 48px)))`,
        "--df-window-border": fullScreen ? "0px" : `${1 / zoomFactor}px`, "--df-drag-ghost-z": 9001, ...paneWindowPopout?.style },
    }}>
      {/* W14-code fr2-04: shared-5 Bw, the polite announcer zw (JD's sidebar announcements) speaks through; one per window. */}
      {side === 0 && !frameHost && <SourceLiveAnnouncer />}
      {/* shared-21 lK / shared-22 15368-15373: a sidebar render error shows "Sidebar failed to load." with Try again
          (remount) instead of taking the window down. */}
      {/* w13-close-chat-surface (E77): shared-78 vK — no frame shell, so no sidebar, while the window is incognito. */}
      {/* frame-sidebar 4.16336.0: the sidebar is the official KR inside HostFrameRoot (main window); its body is
          sidebarNavBody above. Windows without a sidebar (popouts, pane windows, the secondary split side) never drew one. */}
      {/* w13-close-chat-surface (E77): shared-23 VA/LA + shared-20 Fy/Jy while incognito; display: contents otherwise. */}
      <SourceIncognitoShell active={incognitoShell} onExit={() => incognitoKey.current?.()} pathname={incognitoDraft ? "/new" : `/chat/${current}`}>
      <SourceSplitHost side={side}>
      <main
        ref={mainRef}
        // r4pa-c03: c5638815a Ct / cccc2cf0a kT, the pane window's root is the epitaxy-pane-window.
        className={"workspace epitaxy-root cds-root" + (paneWindowPopout ? " epitaxy-pane-window" : "")}
        data-density={windowDensity /* U-1: c11959232 j_'s root as xo resolves it (Ja), see above */}
        data-font={cdsFont}
        data-platform="desktop"
      >
        {/* c11959232 Ed: the split-view tip is a fixed 420px neutral Banner (shared-frame wC, icon null, role none) at the
            window's bottom right, above the session (z-index uc 9000), with Open in split view (sm Button) and the
            Banner's ghost X (Dismiss). */}
        {side === 0 && !SESSION_POPOUT && current && splitTip && !splitView.open && splitTip.partner !== current && sessions.some((thread) => thread.id === splitTip.partner) && (
          <div className="draggable-none fixed bottom-[calc(var(--dev-dashboard-height,0px)_+_var(--session-expiry-banner-height,0px)_+_1rem)] w-[420px] max-w-[calc(100vw-2rem)] right-[calc(var(--launch-drawer-width,0px)_+_1rem)]"
            style={{ zIndex: 9000 }} data-testid="epitaxy-split-suggestion">
            <div data-cds="Banner" data-icon-layout="first-line" data-cta-layout="inline" data-action-align="first-line"
              className="flex items-start gap-xs py-md font-sans text-body font-normal px-lg rounded-card bg-surface-1 text-primary shadow-card-ring [--cds-prose-code-color:var(--cds-text-danger)] [--cds-prose-marker-color:var(--cds-text-secondary)]">
              <div className="flex min-w-0 flex-wrap items-start gap-y-sm gap-x-md flex-1">
                <div className="max-w-full min-w-0 flex-auto">
                  <div className="flex flex-col items-start gap-2">
                    {t("See multiple sessions side by side in split view.")}
                    <CdsButton size="sm" onClick={() => { const partner = splitTip.partner; closeSplitTip("accepted"); splitStore.open(partner); }}>{t("Open in split view")}</CdsButton>
                  </div>
                </div>
              </div>
              <span data-size="sm" className="-me-[calc(var(--cds-pad-md)-2px)] flex h-[1lh] shrink-0 items-center">
                <CdsButton variant="ghost" iconOnly icon="X" aria-label={t("Dismiss")} tooltip={false} onClick={() => closeSplitTip("dismissed")} />
              </span>
            </div>
          </div>
        )}
        <WebLinkContext.Provider value={openWebLink}>
        <SourcePreviewLinkChooser isOpen={!!pendingPreviewLink} armKey={pendingPreviewLink?.url}
          onConfirmed={() => linkRouter.confirm()} onClose={() => { void Promise.resolve(linkRouter.close()).catch(actionFailed('open-link')); }} />
        {/* B27 side chat window (cd377abb5 _i → c5638815a ut → cccc2cf0a kT onReattach): the session's side chat fills
            the window; its X closes the side chat with the window, Open in main window docks it back. */}
        {PANE_WINDOW?.pane === "side-chat" ? (
          <SourceSideChat windowed threadId={PANE_WINDOW.sessionId} open={paneWindowSeed !== undefined} rpc={rpc}
            assistantName={coreName(boot?.core)} searchFiles={searchSideMentionFiles} mentionActions={mentionActions} cwd={workdir} onOpenFileRef={openFileRef}
            onClose={() => dockPaneWindow({ close: true })}
            windowControls={{ onDock: () => dockPaneWindow(), alwaysOnTop: popoutPinned, onTogglePin: togglePaneWindowPin }} />
        ) : (
        <PaneWindowContext.Provider value={!!paneWindowPopout}>
        <SourceTileLayout layout={displayLayout} onLayoutChange={PANE_WINDOW ? () => {} : changeTileLayout} tiles={tileDefs} hasPane={hasPane} onTileTearOff={PANE_WINDOW ? () => false : tearOffTile} restoreKey={tileOwner} onRestoreLayout={restoreTileLayout} tileHosts={tileStore}
          config={paneWindowPopout ? PANE_WINDOW_TILE_CONFIG : undefined}
          renderTile={(tileId, tileApi) => tileId === "session" ? (
            // TR3: a /btw popout shows its parent's child only (as the Terminal and Tasks pane windows do).
            PANE_WINDOW && current !== PANE_WINDOW.sessionId ? null :
            btwSessionId && <SourceBtwPane key={current} density={themeDensity(boot?.config)} sessionId={btwSessionId} meta={sessionMetadata[btwSessionId]}
              thread={sessions.find(thread => thread.id === btwSessionId) ?? state.threads[btwSessionId]} tabs={btwTabs} state={state}
              connected={!!boot?.connected && boot?.core?.capabilities?.btwChildSessions === true} pending={btwPane.pending} stopping={btwPane.stopping}
              queueEnabled={btwPane.queueEnabled} queueState={btwPane.queueState[btwSessionId]} queueEpoch={btwPane.queueEpoch} queues={btwPane.queues}
              planAnswered={btwPane.planAnswered[btwSessionId]} planBusy={!!btwPane.planBusy[btwSessionId]} tabPending={btwPane.tabPending}
              onImplementPlan={btwPane.implementPlan} onStayPlan={btwPane.stayPlan} permissionHints={boot?.core?.capabilities?.permissionHints === true}
              onLoad={btwPane.load} onSend={btwPane.send} onStop={btwPane.stop} onSelect={id => btwPane.select(current, id)}
              onCloseTab={closeBtwTab} headerCenter={tileApi.dragHandle} approvalRuntime={approvalRuntime.current}
              tabMenu={btwTabMenu} onUnpinTab={id => updateSessionMetadata(id, { pinned: false }).catch(actionFailed("unpin"))} onDetachTab={btwPane.detach} onYieldTab={yieldBtwTab}
              onCreateTab={btwPane.createTab(current, sideChat.open && sideChat.legacy === true)} createBusy={!!btwPane.opening[current]}
              respond={(_request, payload) => call('respond', payload)} onOpenFile={openFileRef} onError={setError}
              // r4 复核 (turn-cards): the child's session notice is c3e34355f Hn, whose category fix needs these.
              onSignIn={hasSignInOptions(boot?.core) ? startCoreSignIn : undefined}
              onViewUsage={!coreSupports(boot?.core, "perTokenBilling") ? () => setSettings("usage") : undefined}
              onOpenLink={(url) => call("external", { url }).catch(actionFailed("open-link"))}
              // 3.6556.2 cccc2cf0a kA: "/btw …" in the child asks the parent's side chat (main's /btw), "alone" in a pane window.
              onSideChat={commandContext.sideQuestions ? question => { if (PANE_WINDOW) return "alone"; setSideChat({ open: true, pending: question || null }); return "started"; } : undefined}
              controls={PANE_WINDOW ? <SourcePopoutControls paneName={PANE_NAMES.session} onDock={() => dockPaneWindow()} alwaysOnTop={popoutPinned} onToggleAlwaysOnTop={togglePaneWindowPin} />
                : <SourcePaneControls tileId="session" paneName={PANE_NAMES.session} layout={baseTileLayout(tileEntry)} expanded={expandedTile === 'session'}
                onMoveToEdge={edge => moveTileEdge('session', edge)} onToggleExpand={() => toggleExpandTile('session')}
                onPopOut={api && current && btwView ? () => popoutTile("session") : undefined} onClose={() => closePaneTile('session')}/>} />
          ) : tileId === "preview" ? (
            previewOwner ? <SourcePreviewPane key={previewOwner} sessionId={previewOwner} desktop={api} headerCenter={tileApi.dragHandle} onError={setError} onClose={() => closePaneTile("preview")}
              onAttachScreenshot={(file) => stageComposerFiles([file], { imagesOnly: true })}
              onAttachElement={current ? stageSelectedElement : undefined}
              // Settings › Code › Preview › 'Let {assistant} use the preview' off: the agent has no preview tools, so the pane
              // neither promises them nor asks the agent to call them.
              agentUsesPreview={boot?.config?.agentPreview !== false}
              onTurnOnAgentPreview={() => { call("settings", { agentPreview: true }).catch(actionFailed("save-preference")); }}
              // W14-code pa2-09 (E93): 3.6556.2 cf580efe9 vi `o.getState().submitToChat(rn(d.error))` — c03935b01 submitToChat
              // hands the text to the session's composer (pendingChatSubmit), which queues it while a turn runs; here
              // sendFixedTurn's queueWhileRunning (thread/queue/add) does the same, so the start failure always reaches the agent.
              onAskAgent={current && boot?.connected && !session?.archived && boot?.config?.agentPreview !== false ? (text) => sendFixedTurn(text, [], { queueWhileRunning: true }) : null}
              // cf580efe9 wr: the running tool the "Setting up preview" state names while the agent starts a server.
              runningToolLabel={running ? previewRunningToolLabel(items) : null}
              controls={<SourcePaneControls tileId="preview" paneName={PANE_NAMES.preview} layout={baseTileLayout(tileEntry)} expanded={expandedTile === "preview"}
                onMoveToEdge={edge => moveTileEdge("preview", edge)} onToggleExpand={() => toggleExpandTile("preview")} onClose={() => closePaneTile("preview")} />} /> : null
          ) : tileId === "terminal" ? (
            // A pane window (B27) shows its session's terminal once that session is open, never the Home folder's.
            PANE_WINDOW && current !== PANE_WINDOW.sessionId ? null :
            cloudViewActive ? (
              <CloudTerminalPane
                key={activeCloudSession.id}
                sessionId={activeCloudSession.id}
                cloudApi={cloudApi}
                pickerHint={activeCloudPickerHint}
                onDismissPickerHint={() => setCloudPickerHints((prev) => {
                  if (!Object.prototype.hasOwnProperty.call(prev, activeCloudSession.id)) return prev;
                  const next = { ...prev };
                  delete next[activeCloudSession.id];
                  return next;
                })}
                error={error}
                onDismissError={() => setError("")}
                onOpenExternal={(url) => call("external", { url }).catch(actionFailed("open-link"))}
                onError={(msg) => setError(msg ? t(msg) : "")}
                focusRequest={terminalFocus || null}
                headerCenter={tileApi.dragHandle}
                controls={<SourcePaneControls tileId="terminal" paneName={PANE_NAMES.terminal} layout={baseTileLayout(tileEntry)} expanded={expandedTile === "terminal"}
                  onMoveToEdge={(edge) => moveTileEdge("terminal", edge)} onToggleExpand={() => toggleExpandTile("terminal")}
                  onClose={() => closePaneTile("terminal")} />}
                onBackToChat={() => closePaneTile("terminal")}
              />
            ) :
            <SourceTerminalPane sessionId={current ?? null} homeWorkspace={current ? null : workdir} cwd={workdir} focusRequest={terminalFocus || null}
              headerCenter={tileApi.dragHandle} onOpenFile={openFileRef} onOpenExternal={PANE_WINDOW ? (url) => { call("external", { url }).catch(() => {}); } : openWebLink}
              onClosePane={() => closePaneTile("terminal", current ?? HOME_TILE_KEY)}
              // A popped-out Terminal pane (B27) has no composer: a selection goes to the window showing the session.
              // R4e-small terminal-05: 2.42304.0 canAttach (cd2efac6e Bo → c5da7eb42 Df isArchived!==true) — an archived
              // session's terminal gets no attach sink (Home, with no session, keeps it); the terminal itself stays usable.
              onAttachSelection={session?.archived ? undefined : PANE_WINDOW ? (text, meta) => { call("popout-add-to-prompt", { text, label: meta?.label, terminalTabId: meta?.terminalTabId }).catch((reason) => setError(reason.message)); } : attachTerminalOutput} fileDragOwner={fileContextOwner}
              // panes-07 (6.28899.6 c6bf19e8f "This terminal is open in another window" + Show here): a primary popout-dock.
              elsewhere={!PANE_WINDOW && !!current && popoutKeys.has(`${current}:terminal`)} onShowHere={() => { call("popout-dock", { sessionId: current, pane: "terminal" }).catch((reason) => setError(reason.message)); }}
              controls={PANE_WINDOW ? <SourcePopoutControls paneName={PANE_NAMES.terminal} onDock={() => dockPaneWindow()} alwaysOnTop={popoutPinned} onToggleAlwaysOnTop={togglePaneWindowPin} />
                : <SourcePaneControls tileId="terminal" paneName={PANE_NAMES.terminal} layout={baseTileLayout(tileEntry)} expanded={expandedTile === "terminal"}
                onMoveToEdge={edge => moveTileEdge("terminal", edge)} onToggleExpand={() => toggleExpandTile("terminal")}
                onPopOut={api && current && !popoutKeys.has(`${current}:terminal`) ? () => popoutTile("terminal") : undefined} onClose={() => closePaneTile("terminal")} />} />
          ) : tileId === "runs" ? (
            // W14-code cccc-20 (cccc2cf0a Xk → oA): a run row opens its session with this pane (?pane=runs); Details opens
            // the task on the Code Routines page.
            PANE_WINDOW ? null :
            <SourceRunsPane sessionId={current ?? null} call={call} sessions={sessions} metadata={sessionMetadata} state={state} paneIndex={side}
              onOpenRun={(id, event) => {
                // W14-code pa2-05: 3.6556.2 cccc2cf0a mA — ⌘/Ctrl-click opens the run in a new window (`c = s && v`), ⌥-click
                // in split view (`l = e.altKey && !s && _ && !g`), through y = _p() like the sidebar row's windowActions;
                // a session popout has neither (!g).
                const command = !!(event?.metaKey || event?.ctrlKey);
                if (command && windowActions.onOpenWindow) { windowActions.onOpenWindow({ id }); return; }
                if (event?.altKey && !command && windowActions.onOpenSplit) { windowActions.onOpenSplit({ id }); return; }
                navigate(id); openPaneTile("runs", id);
              }} onOpenTask={id => { setRoutineSelection(id); setSection('routines'); }}
              onClose={() => closePaneTile("runs")} headerCenter={tileApi.dragHandle}
              controls={<SourcePaneControls tileId="runs" paneName={PANE_NAMES.runs} layout={baseTileLayout(tileEntry)} expanded={expandedTile === "runs"}
                onMoveToEdge={edge => moveTileEdge("runs", edge)} onToggleExpand={() => toggleExpandTile("runs")} onClose={() => closePaneTile("runs")} />} />
          ) : tileId === "tasks" ? (
            PANE_WINDOW && current !== PANE_WINDOW.sessionId ? null :
            <SourceTasksPane transcriptView={transcriptView} state={state} sessionId={current} views={tileEntry?.taskViews || []} background={<SourceBackgroundTasks key={current} tasks={tasks} sessionId={current} renderWorkflow={task=><SourceWorkflowTask task={task} sessionId={current} onStop={()=>stopBackgroundTask(task)}/> /* W14-code r4 ct-feed R4T-08b (E95): c96d752d0 N$ detailed */} onOpen={openAgent} onStop={stopBackgroundTask} focusTask={taskFocus} onFocusDone={()=>setTaskFocus(null)} error={session?.archived || state.background?.[current]?.connectionId !== state.approvalConnectionId ? null : state.background?.[current]?.error} finishedExpanded={tileEntry?.finishedExpanded} onFinishedExpanded={value=>changeTileView({finishedExpanded:value})} connected={taskStatusFlags.connected} workflowsLoaded={taskStatusFlags.workflowsLoaded} backgroundFresh={taskStatusFlags.backgroundFresh} backgroundSettled={taskStatusFlags.backgroundSettled} sessionLoaded={taskStatusFlags.sessionLoaded} backgroundSnapshot={taskStatusFlags.backgroundSnapshot} backgroundStarts={taskStatusFlags.backgroundStarts} sharedTerminals={taskStatusFlags.sharedTerminals}/>} onOpen={openAgent} onLoad={loadAgent}
              onBack={() => changeTileView({taskViews:(tileEntry?.taskViews || []).slice(0,-1)})} onClose={() => closePaneTile("tasks")}
              headerCenter={tileApi.dragHandle} controls={PANE_WINDOW ? <SourcePopoutControls paneName={PANE_NAMES.tasks} onDock={() => dockPaneWindow()} alwaysOnTop={popoutPinned} onToggleAlwaysOnTop={togglePaneWindowPin} />
                : <SourcePaneControls tileId="tasks" paneName={PANE_NAMES.tasks} layout={baseTileLayout(tileEntry)} expanded={expandedTile === "tasks"}
                onMoveToEdge={edge => moveTileEdge("tasks",edge)} onToggleExpand={() => toggleExpandTile("tasks")}
                onPopOut={api && current && !popoutKeys.has(`${current}:tasks`) ? () => popoutTile("tasks") : undefined} onClose={() => closePaneTile("tasks")} />}
              renderItem={(childItem,childId,placement) => <Message item={childItem} agentNested agentContext={{state,onOpen:openAgent}} sessionKey={childId} reasoningPlacement={placement}
                isStreaming={isItemStreaming(state,childId,childItem)} cwd={state.threads[childId]?.cwd || workdir}
                onOpenFileRef={openFileRef} transcriptView={transcriptView} pendingApprovalItemIds={pendingApprovalItems} />}
              // W14-code r2 gates-r2-06: in Code the sub-agent's rows are the transcript renderer's (cccc2cf0a PP with smartQuotes
              // __gb__2215170874, isOwnedSession / isStreaming false); a row it does not draw, and its failure fallback, are the Message rows.
              renderRows={mode === "code" && current && codeTranscriptRendererOn(current) ? (childRows, childId) => {
                const childRow = (childItem) => <Message key={childItem.id} item={childItem} agentNested agentContext={{state,onOpen:openAgent}} sessionKey={childId}
                  isStreaming={isItemStreaming(state,childId,childItem)} cwd={state.threads[childId]?.cwd || workdir}
                  onOpenFileRef={openFileRef} transcriptView={transcriptView} pendingApprovalItemIds={pendingApprovalItems} />;
                return <CodeTranscriptBoundary sessionId={childId} fallback={() => childRows.map(childRow)}>
                  <SourceCodeTranscript sessionId={childId} items={childRows} ownedSession={false} hostRow={(row) => !rendererDrawsRow(row)} renderHostRow={childRow}
                    turnErrors={rendererTurnErrors(state.turnErrors?.[childId], state.turnErrorAt?.[childId])}
                    turnTimes={state.turnTimes?.[childId] ?? null}
                    host={{ cwd: state.threads[childId]?.cwd || workdir, transcriptView, pendingApprovalItemIds: pendingApprovalItems, agentState: state /* W14-code r3 R3T-REG-01 */,
                      openFilePath: (path, { line, endLine } = {}) => openFileRef({ path, line, endLine }) }} />
                </CodeTranscriptBoundary>;
              } : null} />
          ) : tileId !== CHAT_TILE_ID ? (
            <FilePanel
              cwd={workdir}
              sessionId={current ?? null}
              searchPane="main"
              tab={tileId}
              // w12c-wiring (w12b-changes-files cf-02; cb61be3a2 ut `noRepo:On`): Changes' empty state for a non-git folder.
              diffNoRepo={!!current && gitStatus?.isRepo === false}
              // R3-files FT-14 (files-10, cccc2cf0a zx): the folder a worktree session was started from.
              worktreeOrigin={tileId === "files" && current ? sessionMetadata[current]?.originCwd ?? null : null}
              nuxAllowed={nuxAllowed}
              plan={panePlanOf(state, current)}
              planDocument={state.planDocs?.[current] ?? null}
              planCommentsEnabled={tileId === "plan" && planCommentsOpen(current)}
              planHistory={tileId === "plan" && current ? { loading, failed: loadError?.id === current, onRetry: () => openSession(current, { retry: true }) } : null}
              diff={gitStatus?.isRepo ? shownGitDiff.diff : sessionDiff}
              diffScope={diffScope.param}
              diffScopeControl={tileId === "changes" ? diffScope.control : null}
              diffStale={tileId === "changes" && gitStatus?.isRepo && shownGitDiff.carriedOver ? { scope: shownGitDiff.scope } : null}
              diffCommits={tileId === "changes" ? diffScope.commits : null}
              diffRetrying={diffRetrying}
              loading={tileId === "changes" && !!current && !gitStatusError && (gitStatus === null || gitStatus.isRepo && shownGitDiff.diff === null)}
              diffError={gitStatusError || gitDiffError}
              onClose={() => closePaneTile(tileId)}
              onRefresh={refreshChanges}
              openRequest={tileId === "files" ? fileRequest : null}
              onOpenRequestHandled={consumeFileRequest}
              filesInvalidate={tileId === "files" ? filesInvalidate : null}
              // B14: Changes line comments are saved like Files comments (a keyed composer snippet; delete detaches it).
              // B16: the Changes header / Changed files row menus' Open in ▸ editors and Show in Finder (renderFileMenuItems),
              // folder attach and row drag reuse the Files pane's targets (reveal is scoped to the session folder).
              diffFileActions={tileId === "changes" ? { ...diffFileActions, onSaveComment: filePaneActions.onSaveComment, onDeleteComment: filePaneActions.onDeleteComment,
                editors: filePaneActions.editors, onOpenInEditor: filePaneActions.onOpenInEditor, onRevealFile: filePaneActions.onRevealFile, revealRoot: workdir || cwd,
                onAttachFiles: filePaneActions.onAttachFiles, onDragFiles: filePaneActions.onDragFiles } : null}
              review={tileId === "changes" && current ? { items: state.items[current], active: !!running, onSend: boot?.connected && !session?.archived ? (text) => sendFixedTurn(text) : null, onRerun: () => { void executeCommand("review"); } } : null}
              fileActions={tileId === "files" ? filePaneActions : null}
              treeToggleRef={tileId === "files" ? fileTreeToggleRef : tileId === "changes" ? diffTreeToggleRef : null}
              diffTree={tileId === "changes" ? tileState : null}
              onDiffTreeChange={tileId === "changes" ? tileStore.setGlobal : null}
              view={tileEntry ?? EMPTY_TILE_ENTRY}
              onViewChange={changeTileView}
              onMoveToEdge={tileId === "files" ? (edge) => moveTileEdge(tileId, edge) : null}
              onPopOut={tileId === "files" && api && !popoutKeys.has(`${current}:${tileId}`) ? () => popoutTile(tileId) : null}
              unifiedTabBar={tileId === "files" && !PANE_WINDOW ? {
                openPanes,
                customOrder: tileEntry?.unifiedTabOrder ?? [],
                onOrderChange: (unifiedTabOrder) => changeTileView({ unifiedTabOrder }),
                onSelectPane: (kind) => openPaneTile(kind),
                onClosePane: (kind) => closePaneTile(kind),
                onCreateTab: (kind) => openPaneTile(kind),
                onPopOutPane: (kind) => { if (kind && api && !popoutKeys.has(`${current}:${kind}`)) popoutTile(kind); },
                expanded: expandedTile === tileId,
                onToggleExpand: () => toggleExpandTile(tileId),
                createOptions: { canOpenPlan: !!(state.plans[current]?.length || state.planDocs?.[current]) },
              } : null}
              headerCenter={tileApi.dragHandle}
              paneControls={({ menuSections, leading }) => <SourcePaneControls tileId={tileId} paneName={PANE_NAMES[tileId]} layout={baseTileLayout(tileEntry)} expanded={expandedTile === tileId}
                menuSections={menuSections} leading={leading} onMoveToEdge={(edge) => moveTileEdge(tileId, edge)} onToggleExpand={() => toggleExpandTile(tileId)}
                onPopOut={api && !popoutKeys.has(`${current}:${tileId}`) ? () => popoutTile(tileId) : undefined}
                onClose={() => closePaneTile(tileId)} />}
            />
          ) : (
          // R4i-graph GR3: the session pane's root is YI (`p(YI, {onDropped: jn, appDrag: Mn, disabled: me || !Bt, …})`):
          // a drop anywhere over the Code pane goes to the composer; inert (filesElsewhere) on Chat / Cowork.
          <SourcePaneDropZone dropRef={paneDropRef} owner={fileContextOwner} filesElsewhere={mode !== "code"} disabled={!composerAttachable || cloudViewActive}>
          <div className="source-chat-tile-content" data-surface={mode} data-section={section} data-home={(!current && !cloudViewActive && section === "new") || undefined} data-incognito-home={(incognitoDraft && !cloudViewActive) || undefined} data-quiet-start={(quietStart && mode === "code" && !current && !cloudViewActive && section === "new") || undefined} data-cloud-active={cloudViewActive ? "true" : undefined}>
            {!artifactPreviewOpen && !(incognitoShell && !current) && <SourceTitlebar surface={mode} activityOpen={activityShown}
              onToggleActivity={toggleActivity} activityShortcut={activityKeyBound} onExitIncognito={incognitoActive && !incognitoShell ? () => incognitoKey.current?.() : undefined /* w13-close-chat-surface (E77): in the shell, Iy sits in the Fy row */} onStartIncognito={isIncognitoSurface(mode) && !current && section === "new" && !incognitoActive && !cloudViewActive ? startIncognito : undefined} collapsed={effectiveCollapsed && !SESSION_POPOUT} onExpand={expandSidebar} section={section}
              topLeft={side === 0 && !SESSION_POPOUT}
              sectionLabel={mode !== 'code' && section === 'routines' ? t('Scheduled')
                // shell-37: the Chat / Cowork tasks page names itself in the top bar as its page title does (6.28899.6
                // c623cddd3-De50QDOu.js ln "Tasks"; chats only: shared-33 conversationsTab kind "chats"), not "Sessions".
                : mode !== 'code' && section === 'sessions' ? (coworkSurfaceListed() ? t('Tasks') : t('Chats'))
                : undefined}
              session={titlebarSession} cloudOrigin={activeCloudOrigin} panes={openPanes} onTogglePane={(kind) => (kind === "terminal" ? toggleTerminalPane() : togglePaneTile(kind))} onMenu={openMenu} menuKind={menu?.kind} menuAtPointer={!!menu?.point}
              titleMenu={(mode === "chat" || mode === "cowork") && session ? { items: menu?.kind === "session-title" ? menuContent() : null /* sidebar-titlebar r4-03: ca2ef848d eae's CDS Dropdown / ContextMenu */,
                setOpen: (open, point) => setMenu((m) => open ? { kind: "session-title", data: session, point, token: ++menuToken.current } : (m?.kind === "session-title" ? null : m)) } : undefined} loading={cloudViewActive ? false : loading}
              terminalAvailable={effectiveTerminalAvailable} terminalBusy={cloudViewActive ? false : terminalBusy} spawning={!current && !!spawnPhase}
              spawn={!current ? titlebarSpawnSource({ spawnPhase, cwd }) : null}
              sessionNotFound={!!current && historyUnavailable === current} starting={!current && !!spawnPhase}
              previewAvailable={previewAvailable} previewRunning={previewRunning} filesAvailable={filesAvailable} onFoldChange={setTitlebarHidden}
              railToggle={sessionRailToggle} onRailToggleFoldChange={setTitlebarRailFolded} railToggleRef={sessionRail.railToggleRef}
              railMode={sessionRail.railMode}
              onRename={renameSession} renameRequest={titleRenameRequest} onWhatsNew={() => setWhatsNew(true)}
              showWhatsNew={mode === "code" && side === 0 && whatsNewVisible({ version: clientVersion, hasNotes: whatsNewHasNotes, seen: whatsNewSeen, open: whatsNew })}
              historyAt={historyAt} historyLength={history.length} travel={travel}
              changesDirty={!!(gitStatus?.isRepo && gitStatus.hasChanges)}
              onCloseSplit={side !== 0 && splitView.open ? () => void closeSplitSide(side, splitStore.close) : undefined}
              popoutWindow={SESSION_POPOUT ? { alwaysOnTop: popoutPinned, onDock: dockSessionPopout, onTogglePin: toggleSessionPopoutPin } : null} />}
            <div ref={sessionBody.ref} className="source-chat-body" data-panel-narrow={(mode !== 'code' && sessionBody.narrow) || undefined}>
            {/* R4f-rail SR-7 (cc43287c9 jre): the body row (geometry, the rail's providers), the conversation as its inner box
                (Ey band padding while docked) and, last, the docked column (bH). */}
            <SessionRailRow rail={sessionRail} host={sessionRailHost}>
          {/* chat-home r1-06: shared-23 TT's frame and scroll column on the new page (source-chat-home.jsx SourceNewPageFrame);
              cowork-r4-09: Chat and Cowork are the same new page (TT / shared-19 ED), so Cowork takes them too. */}
          <SourceNewPageFrame home={!current && mode !== 'code' && section === 'new'}>
          <div ref={bandEnterRef} {...(!current && mode !== 'code' && section === 'new' ? { [NEW_PAGE_SCROLL_COLUMN]: "" } : {})} className={`conversation ${!current && mode !== 'code' && section === 'new' ? homeScrollClass : codeLanding ? LANDING_SCROLL_CLASS : ''} ${sessionRail.bandClassName}`}>
            {section === "new" ? (
              cloudViewActive ? (
                <SourceAntigravityCloudView
                  session={activeCloudSession}
                  snapshot={activeCloudSnapshot}
                  transcriptView={transcriptView}
                  composer={renderCloudComposer()}
                  findBarRef={findBarRef}
                  transcriptRef={transcriptRef}
                  isPanelActive={splitActive}
                  escapeBlocked={composerEscapeClaimed || !!menu}
                  pane={SESSION_POPOUT ? "popout" : side !== 0 ? "secondary" : undefined}
                  restarting={!!cloudRestarting[activeCloudSession.id]}
                  stopping={!!cloudStopping[activeCloudSession.id]}
                  error={error}
                  onDismissError={() => setError("")}
                  onFocusComposer={() => cloudTextarea.current?.focus()}
                  onAttachText={attachCloudQuoteToDraft}
                  onOpenFilePath={openCloudFilePath}
                  codeBlockActions={cloudCodeBlockActions}
                  onRespondPrompt={(id, opts) => void respondAntigravityCloudPrompt(id, opts)}
                  onOpenTerminal={() => openCloudTerminalTile(activeCloudSession.id)}
                  onRestart={(id, opts) => void restartAntigravityCloudSession(id, opts)}
                  onStartNew={() => void startAntigravityCloudSession({ environment: selectedCloudEnvironment })}
                  onOpenExternal={(url) => call("external", { url }).catch(actionFailed("open-link"))}
                />
              ) : (
              <SourceSurfaceHome active={!current && mode !== 'code'}>
                {/* R4f-error E36: the chat panel's load error boundary (c11959232 Nm / Pm, c5638815a lt: RenderErrorBoundary with
                    cc43287c9 fV), one fixed place for a session and the draft alike (source-session-error-boundary.jsx). */}
                <SourceSessionErrorBoundary sessionId={current} mountKey={current ?? "draft"} pane={SESSION_POPOUT ? "popout" : side !== 0 ? "secondary" : undefined}>
                {/* sidebar-main.js:20491: ZB is app-level, outside the per-session
                    transcript, so a session switch keeps the bar and its query and
                    recounts against the new transcript (scope and reveal are read
                    through transcriptRef at call time). */}
                {!current && mode === 'chat' && <SourceChatGreeting name={displayName || accountButton.name} core={boot?.core || boot?.config?.core} incognito={incognitoDraft || undefined} />}{/* w13-chatfn-history: shared-23 Dy "You’re incognito" */}
                {!current && mode === 'cowork' && <SourceSurfaceGreeting name={displayName || accountButton.name} core={boot?.core || boot?.config?.core} incognito={incognitoDraft || undefined} />}
                <SourceFindBar ref={findBarRef} shortcuts={splitActive} sessionKey={current ?? "draft"}
                  getScope={() => { if (findBarOpen()) transcriptRef.current?.holdAllRows?.(); else transcriptRef.current?.releaseRows?.(); /* W14-code r4 ct-feed R4T-09: the find bar searches every row; r5 R5T-REG-03: closed, the hold ends */ return transcriptRef.current?.getContent?.(); }}
                  scroll={{ reveal: (rect) => transcriptRef.current?.reveal?.(rect) ?? false }} />
                {/* Computer use: the official docked strip (c21f11e6d :19536 nh → c5f921d63 W), first in the conversation column,
                    above the transcript, while this session is using the computer (the same signal as the screen glow).
                    W14-code r4-shared-10 (E95): Chat/Cowork only — c5f921d63's strip is imported by c21f11e6d / c10f0af0c
                    alone, no Code chunk (cc32965c2, c96d752d0, cc43287c9, c227f4d5e) mounts it; Code keeps the composer's Stop. */}
                {current && mode !== "code" && computerUseSessions.includes(current) && <SourceComputerUseBanner
                  coreName={coreName(boot?.core)} onStop={() => void stop()} stopping={stopping} />}
                {/* R4f-rail SR-7: jre's chat panel body (tz) around the transcript, with DH, the raised overlay (jH) and wH. */}
                <SessionRailChatBody>
                <SourceTranscript
                  key={current ?? "draft"}
                  ref={transcriptRef}
                  findBarRef={findBarRef}
                  sessionKey={current ? `code:${current}` : null}
                  ready={!loading}
                  pendingInput={approvals.length > 0}
                  interactionHandlers={turnInteraction.handlers}
                  messageActions={mode === "chat" ? { ...transcriptActions, surface: "chat", incognito: isIncognitoSession(current, sessionMetadata) /* w13-close-chat-messages */ } : mode === "cowork" ? { ...transcriptActions, incognito: isIncognitoSession(current, sessionMetadata) } : transcriptActions /* w13-chatui-message-actions */}
                  responding={running}
                  landsFocus={mode === "code" /* W14-code r2 DC-07: c96d752d0's onFocus f6 */}
                  statusRows={mode === "code" /* W14-code r4 gates-r4-11: cf74bc599 Gn (rendererChrome), not a served gate */}
                  // W14-code r6 review fix R6T-01 = gates-r6-01: a Code session with the renderer's feed list scrolls in Aat's ooe
                  // (c4a9ee384 Hp); rollback local_feed_ooe_scroller (host-growthbook.mjs; r7 R7DC-07: source-code-feed.jsx officialFeedScrollerOn).
                  officialScroller={mode === "code" && !!current && codeTranscriptRendererOn(current) && officialFeedScrollerOn()}
                  turnScope={current ? { codex: coreForEngine(boot?.core?.engine).id === "codex", turnId: state.active[current], turnStats: state.turnStats?.[current], items: state.items[current], itemPhases: state.itemPhases?.[current] } : null}
                  onFeedEscape={() => textarea.current?.focus()}
                  chapters={chapterList}
                  chapterSessionId={current}
                >
                  {!current && mode === "code" && (
                    <div className="welcome">
                      {quietStart ? <SourceCodeQuietGreeting name={displayName || accountButton.name} /> :
                        <SourceCodeStart ready={startReady} folders={recentFolderList.rows} folder={workdir}
                          savedEnvironments={savedEnvironments.environments} onSelectEnvironment={selectSavedEnvironment}
                          selectedEnvironmentId={selectedCloudEnvironment && !isDefaultCloudSelected ? selectedCloudEnvironment.id : selectedEnvironment?.id}
                          cloudSelected={!!selectedCloudEnvironment}
                          onSelect={pickRecentFolder} onChoose={anchor => openMenu("home-environment", anchor)} chooseOpen={menu?.kind === "home-environment"}
                          call={call} onError={setError} sessions={startCardSessions} onOpenSession={navigate}
                          workspace={workspaceInfo} worktree={worktree} onSetWorktree={setWorktree} starting={!!spawnPhase}
                          onStartBesideDraft={startBesideDraft} showTasks={!hasPane}
                          onTake={takeStartTask} onFocusComposer={() => textarea.current?.focus()} />}
                      {/* W14-code r3 r3-shared-02: h2 xi, the picker's sr-only "{name} selected" status after a chord pick. */}
                      <EnvironmentChordStatus picked={environmentChords.chordPicked} />
                      {/* Zk (cc43287c9-BMbiZYzF.js:5104-5180) has no connection card: nothing shows
                          while the core starts, and a lost connection is the composer's warning
                          row (data-cds-composer-warning + Retry). The key card is the local stand-in
                          for the sign-in gate, once account/read has answered without a key. Both cards
                          speak the Lw outline language (code-home.js:13752-13754: .sh-card.is-outline) with
                          a Jw text-body title (:13895-13924), a text-secondary body and CDS Buttons. */}
                      {HOST_PLATFORM !== "win32" && boot?.connected && boot.account?.deepseek && !boot.account.account && (
                        <div className="sh-card is-outline connection-card" data-testid="deepseek-key-card">
                          <div className="connection-card-copy">
                            <span className="connection-card-title">{t("Add your DeepSeek API key")}</span>
                            <span className="connection-card-body">{t("Choose Add key and paste your key to start. A key saved in DeepSeek Harness or set as DEEPSEEK_API_KEY also works; refresh after adding one there.")}</span>
                          </div>
                          {/* Add key reopens setup's Connect a model step (it saves the key and restarts the core), which
                              'Set up later' otherwise leaves unreachable. */}
                          <div className="connection-card-actions">
                            <CdsButton size="sm" onClick={() => call("account-auth", { operation: "refresh" }).catch((e) => setError(e.message))}>{t("Refresh")}</CdsButton>
                            <CdsButton size="sm" onClick={() => call("external", { url: DEEPSEEK_KEYS_URL }).catch((e) => setError(e.message))}>{t("Get an API key")}</CdsButton>
                            <CdsButton size="sm" variant="primary" onClick={() => setOnboarding("connect")}>{t("Add key")}</CdsButton>
                          </div>
                        </div>
                      )}
                      {/* The running core's sign-in (account-label-model coreSignInPrompt): Codex's ChatGPT sign-in starts
                          here; a bridge core's sign-ins and keys are in Settings › Account. The DeepSeek core never asks. */}
                      {signInPrompt && !(antigravityCloudEnabled && selectedCloudEnvironment) && (
                          <div className="sh-card is-outline connection-card" data-testid="core-sign-in-card" data-core-sign-in={signInPrompt.action}>
                            <div className="connection-card-copy">
                              <span className="connection-card-title">{t("Sign in to {name}", { name: signInPrompt.name })}</span>
                              <span className="connection-card-body">{signInPrompt.action === "login" ? (signInPending ? pendingSignIn(boot.auth.login, signInPrompt.name).text : signInBrowser?.label ? t(signInBrowser.label) : t("Sign in in your browser to continue.")) : t("Sign in or add an API key in Settings › Account so {name} can answer.", { name: signInPrompt.name })}</span>
                              {signInPrompt.action === "login" && signInPending && boot.auth.login?.userCode && <code className="ss-account-code" aria-label={t("Sign-in code")}>{boot.auth.login.userCode}</code>}
                            </div>
                            <div className="connection-card-actions">
                              {/* A sign-in under way (started here, from the composer or in Settings): its page again, or Cancel. */}
                              {signInPrompt.action === "login" && signInPending
                                ? <>
                                  {pendingSignIn(boot.auth.login, signInPrompt.name).reopen && <CdsButton size="sm" disabled={boot.auth.phase !== "waiting" || !boot.auth.login?.url} onClick={() => call("account-auth", { operation: "open" }).catch((e) => setError(e.message))}>{pendingSignIn(boot.auth.login, signInPrompt.name).reopen}</CdsButton>}
                                  <CdsButton size="sm" disabled={boot.auth.phase !== "waiting"} onClick={() => call("account-auth", { operation: "cancel" }).catch((e) => setError(e.message))}>{t("Cancel sign-in")}</CdsButton>
                                </>
                                : signInPrompt.action === "login"
                                ? <CdsButton size="sm" variant="primary" onClick={startCoreSignIn}>{t("Sign in")}</CdsButton>
                                : <>
                                  <CdsButton size="sm" onClick={() => call("account-auth", { operation: "refresh" }).catch((e) => setError(e.message))}>{t("Refresh")}</CdsButton>
                                  <CdsButton size="sm" variant="primary" onClick={() => setSettings("account#account")}>{t("Open Settings")}</CdsButton>
                                </>}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                  {/* transcriptLinks (scroll-messages-current.js:56305-56309) with the session repo slug En()
                      for the GitHub reference chips (source-forge-ref.jsx). */}
                  <AsyncQuestionsContext.Provider value={asyncQuestions}>
                  <CodeBlockActionsContext.Provider value={codeBlockActions}>
                  <SourceForgeRepoContext.Provider value={forgeRepoSlug(repoIdentities[workdir])}>
                  {/* R4e-findings / R4h-findings: the ReportFindings card's host (source-review-findings-adapters.jsx FindingsCardHost). */}
                  <FindingsCardHost.Provider value={FindingsCardHost.value({ current, running, canViewChanges, fileInChanges: turnFileInChanges,
                    connected: !!boot?.connected, archived: !!session?.archived, openChanges: () => setPanel("changes"),
                    sendFixedTurn, rerun: () => { void executeCommand("review"); }, prefill: (text) => { if (prefillRefused()) return false; setDraft(text); return true; } })}>
                  {/* w10-trans-proposal-inline: the session pane's PZ (cf74bc599 uo) around the rows — a tool group of proposing calls draws them inline (mQ). */}
                  <ProposalTranscriptScope cards={proposalCards}>
                  {/* A fork names the session it came from and links back (official 'Forked from {title}'). */}
                  {/* A Chat version (Retry / Edit, chat-branches.mjs: `chatBranchOf: root`) is the same conversation, not a
                      fork: its core thread's forkedFromId names a sibling version, so the line follows the root's lineage. */}
                  {current && (() => {
                    const branchRoot = typeof sessionMetadata[current]?.chatBranchOf === "string" && sessionMetadata[current].chatBranchOf || null;
                    const lineageOf = branchRoot ? sessions.find((row) => row.id === branchRoot) ?? { id: branchRoot } : session;
                    const forked = typeof lineageOf?.forkedFromId === "string" && lineageOf.forkedFromId || sessionMetadata[lineageOf?.id]?.forkedFrom;
                    const parentId = forked ? sessionParentId(lineageOf, sessionMetadata) : null;
                    if (!parentId || codeRendererOn /* W14-code TM-1: the renderer's Cet */) return null;
                    const parent = sessions.find((row) => row.id === parentId);
                    return <SourceForkLineage parentTitle={parent ? parent.name || parent.preview || null : null} onOpen={parent ? () => navigate(parentId) : null} />;
                  })()}
                  {!emptyPane && codeTranscriptRows(shownRows, (item, index, displayedItems) => { // W14-code renderer-core (E86): see codeTranscriptRows
                    // A /workflow run's local row; a model-started run (model-workflow-model.mjs) is a turn row below.
                    if(item.workflowRun&&!item.turnId)return <SourceTranscriptRowBoundary key={item.id} sessionId={current} item={item}><WorkflowRow run={item.workflowRun} warningLimits={workflowWarningLimits} onOpen={()=>openWorkflow(workflowKey({...item.workflowRun,itemId:item.id}))}/></SourceTranscriptRowBoundary>;
                    // R4i-transcript TR2 (D34): the host-only rows below each sit in their own row boundary (source-r3b-transcript.jsx).
                    // W14-code r7 R7T-04: under the renderer the row sits in c96d752d0 i9's `n9(Et, n)` = e9 `{card: !0}` (TranscriptInsetRow).
                    if(item.settledTurnBox){const box=<SourceSettledTurnBox {...item.settledTurnBox}/>;return <SourceTranscriptRowBoundary key={item.id} sessionId={current} item={item} kind="row">{codeRendererOn ? <TranscriptInsetRow card>{box}</TranscriptInsetRow> : box}</SourceTranscriptRowBoundary>;} // turn-plan
                    if(item.localCommand)return <SourceTranscriptRowBoundary key={item.id} sessionId={current} item={item} kind="row"><div data-local-command="status"><div className="source-user-bubble"><SourceUserText text="/status" nonInteractive/></div><SessionStatusDialog {...item} inline readStatus={readSessionStatus} onClose={()=>setLocalCommandRows(rows=>({...rows,[current]:(rows[current]||[]).filter(row=>row.id!==item.id)}))}/></div></SourceTranscriptRowBoundary>;
                    const footer = turnFooters.get(item.toolGroup?.at(-1)?.id || item.id);
                    const artifactChip = mode === "chat" && current ? artifactToolCall(item) : null; // w13-chatfn-artifacts (A3)
                    return <React.Fragment key={`${current}:${item.id}`}>
                      {/* Pinned chapters (KL/CX) head the row they were pinned at. */}
                      {/* W14-code r2 R2T-08: a row the renderer draws gets its pinned chapters from the renderer (userChaptersByAfterId). */}
                      {(codeRendererDraws(item) ? [] : pinnedChaptersForRow(chapterSession, item)).map((chapter) => <SourceTranscriptRowBoundary key={`chapter:${chapter.id}`} sessionId={current} item={item} kind="row"><SourceChapterHeading
                        id={chapter.id} title={chapter.title} sessionId={current} source="user" /></SourceTranscriptRowBoundary>)}
                      {item.workflowRun ? codeRendererDraws(item) ? null /* W14-code r4 R4T-08b: the renderer's F$ */ : <SourceTranscriptRowBoundary sessionId={current} item={item} isStreaming={isItemStreaming(state, current, item)}><WorkflowRow run={item.workflowRun} warningLimits={workflowWarningLimits} onOpen={()=>openWorkflow(workflowKey({...item.workflowRun,itemId:item.id}))}/></SourceTranscriptRowBoundary> :
                      artifactChip && !artifactChip.failed ? <SourceTranscriptRowBoundary sessionId={current} item={item} kind="row"><div className="source-message" data-transcript-item-id={item.id}>
                        <SourceChatArtifactCard rows={displayedItems} index={index} threadId={current} isStreaming={isItemStreaming(state, current, item)}
                          selected={chatArtifact?.threadId === current ? chatArtifact : null} onOpen={({ id, toolUseId, version }) => setChatArtifact({ threadId: current, id, toolUseId, version })}
                          onClose={() => setChatArtifact(null)} /></div></SourceTranscriptRowBoundary> :
                      <SourceTranscriptRowBoundary sessionId={current} item={item} isStreaming={isItemStreaming(state, current, item)}>{coworkEdit && (coworkActions?.onEditMessage || mode === "chat") && item.type === "userMessage" && coworkEdit.uuid === item.id
                        ? <SourceUserMessageEdit key={`edit:${item.id}`} originalText={lastHumanMessage([item])?.text ?? ""} request={coworkEdit} isStreaming={running} isCoworkSession={mode !== "chat"}
                          /* w13-close-chat-messages (chatfn-branches-03): a Chat prompt's edit is a new version of it (chat-branches kind "edit"). */
                          onSave={(text) => void (mode === "chat" ? chatBranches.edit(item.turnId, text, turnAttachments(items, item.turnId)) : coworkActions.onEditMessage({ uuid: item.id }, text))} onClose={() => coworkMessageEdits.clear(current)} />
                        /* ce21b32e2: a rewindable Code prompt's in-place edit (withCodeRewindEdit); Save asks 'Rewind and send this edit?'. */
                        : coworkEdit?.entryPoint === CODE_REWIND_EDIT && mode === "code" && item.type === "userMessage" && coworkEdit.uuid === item.id
                        ? <SourceUserMessageEdit key={`edit:${item.id}`} originalText={lastHumanMessage([item])?.text ?? ""} request={coworkEdit} isStreaming={running} isCoworkSession={true}
                          onSave={(text) => requestEditResend(current, item.turnId, text, items)} onClose={() => coworkMessageEdits.clear(current)} />
                        : codeRendererDraws(item) ? (item.type === "agentMessage" || item.type === "plan" ? <SourceAgentMessageExtras item={item} isStreaming={isItemStreaming(state, current, item)} /> : null) /* W14-code E86: the renderer's row; r2 R2T-06: the host's Used memory / async questions after it */ : <Message item={item} isInterrupting={stopping} agentContext={{state,onOpen:openAgent,onTask:openBackgroundTask,onTaskEvent:openTaskEvent}} sessionKey={current} isStreaming={isItemStreaming(state, current, item)} turnStart={!!item.turnId && item.turnId !== displayedItems[index - 1]?.turnId}
                        cwd={workdir} onOpenFileRef={openFileRef} onOpenChanges={() => { if (!canViewChanges) return false; setPanel("changes"); return true; }} transcriptView={transcriptView} pendingApprovalItemIds={pendingApprovalItems}
                        turnStartedAtMs={item.type === "userMessage" ? turnSecondsToMs(state.turnTimes?.[current]?.[item.turnId]?.startedAt) : null}
                        reasoningPlacement={item.type === "reasoning" ? reasoningPlacement(displayedItems, index, transcriptView) : undefined}
                        liveTail={toolRunLiveTail(displayedItems, index, running ? state.active[current] ?? null : null, transcriptView)}
                        /* w13-close-chat-messages (chatfn-branches-03): a Chat prompt's actions are cc1aae219 s4's — Edit (a new version)
                           and lI with sender "human" — not the Code Rewind / Fork (s4 shows rewind only in agent mode). */
                        // An imported prefix message (import-history-display.mjs) gets no rewind, fork or edit (Copy stays).
                        userActions={item.type === "userMessage" && !item.importedPrefix && !isImportedTurn(item.turnId) ? mode === "chat" ? { rewind: null, fork: null, chat: chatBranches.forUserTurn(items, item.turnId, () => coworkMessageEdits.start(current, item.id), (row) => messageItemText(shownUserItem(row)), turnAttachments) } : withCodeRewindEdit(userMessageActions({ turnId: item.turnId, itemId: item.id, activeTurnId: state.active[current], running,
                          onRestartFrom: coworkActions?.onRestartFromHere ? (uuid) => void coworkActions.onRestartFromHere({ uuid }) : null,
                          onEditFrom: coworkActions?.onEditMessage ? (uuid) => coworkMessageEdits.start(current, uuid) : null, isLastHuman: !!coworkLastHuman && coworkLastHuman.uuid === item.id,
                          rewindServed: !!(current && !session?.archived && boot?.connected && codeRewindServed(current, boot?.core?.capabilities, sessionMetadata)),
                          busyReason: t("Rewind is unavailable while {name} is working", { name: coreName(boot?.core) }),
                          onRewindTo: transcriptActions.onRewindTo, onForkFrom: transcriptActions.onForkFrom }), item) : null} />}</SourceTranscriptRowBoundary>}
                      {(() => {
                        const reviews = autoReviewsFor(state.autoReviews?.[current], item);
                        return reviews?.length ? <SourceTranscriptRowBoundary sessionId={current} item={item}>
                          <SourceAutoReviews reviews={reviews} onApproveOnce={approveDeniedOnce ?? undefined} /></SourceTranscriptRowBoundary> : null;
                      })()}
                      {footer && !(mode === "code" && !!current && codeTranscriptRendererOn(current)) /* W14-code E86 / r2 R2T-03: the renderer's MessageActions are the turn's one toolbar (a footer turn always has a reply the renderer draws) */ && (() => {
                        // w13-chatui-message-actions: Chat draws cc1aae219 r1's toolbar (Copy, Good / Bad response, Retry on the latest reply).
                        if (mode === "chat" && current) {
                          const chatReplyId = items.findLast((row) => row.turnId === footer.turnId && row.type === "agentMessage")?.id ?? null;
                          const chatPrompt = footer.turnId === latestTurnId ? retryPrompt(items, footer.turnId, (row) => messageItemText(shownUserItem(row))) : null;
                          const chatBranch = chatBranches.forTurn(items, footer.turnId, (row) => messageItemText(shownUserItem(row)), turnAttachments); // w13-chatfn-branches; w13-close-chat-messages: + the turn's files
                          // w13-chatfn-tools (review 补做, C9): cc1aae219 fP → rP → tP → eP before the toolbar — a reply with a web link
                          // while this conversation doesn't search (and the core can) shows the "Turn on web search…" banner.
                          const chatNudgeInput = { settings: chatSettingsFor(boot?.config?.chatTools, current), selection: sessionTools, globalMode: boot?.config?.codexWebSearch ?? null,
                            support: searchSupport({ codexNative: coreForEngine(boot?.core?.engine).id === "codex" && !coreSupports(boot?.core, "permissionHints"), toolSelection, catalog: toolsCatalog }) };
                          const chatNudge = webSearchNudge({ text: footer.text, ...chatNudgeInput });
                          // claude-6.28899.6-1to1 chat-03: c15d0fe8c kT — toggleConversationSetting("enabled_web_search", true), onSaved
                          // addSuccess "Web search turned on" (h2O/ozC7jl; 6 shared-107 addSuccess === addInfo -> toastType "info" -> CDS variant "neutral");
                          // lc(o) returns focus to the composer textarea when the focused/activated button unmounts.
                          // fix2: c15d0fe8c OT's guards that have a host counterpart — not while the conversation streams (Xa) or is archived.
                          const onTurnOnWebSearch = session?.archived || running || sending ? null : () => {
                            const result = toggleWebSearch({ ...chatNudgeInput, on: true });
                            if (result.selection !== undefined) setSessionTools(result.selection);
                            call("chat-tools", { op: "set", threadId: current, settings: result.settings })
                              .then((store) => { setBoot((value) => (value?.config ? { ...value, config: { ...value.config, chatTools: store } } : value)); toasts?.add(t("Web search turned on"), { variant: "neutral" }); }, (e) => setError(e.message));
                          };
                          return <SourceTranscriptRowBoundary sessionId={current} item={item} kind="reply"><SourceChatMessageActions conversationUuid={current}
                            webSearchNudge={chatNudge} onTurnOnWebSearch={onTurnOnWebSearch} onReturnFocus={() => textarea.current?.focus()}
                            itemId={chatReplyId ?? footer.turnId} text={footer.text} feedback={chatFeedback.feedback} onFeedback={chatReplyId ? chatFeedback.rate : null}
                            onRetry={chatBranch.onRetry ?? (chatPrompt ? () => void sendMessage(chatPrompt, turnAttachments(items, footer.turnId), [], { resend: true }) : null)}
                            versions={chatBranch.versions} onVersion={chatBranches.select /* w13-chatfn-branches: a version where the core forks at a turn */}
                            retryBlocked={running || sending || !boot?.connected || !!session?.archived}
                            createdAt={turnSecondsToMs(state.turnTimes?.[current]?.[footer.turnId]?.completedAt) /* w13-close-chat-messages: r1 Ic.Timestamp */}
                            last={footer.turnId === latestTurnId /* chat-conversation r1-01: JY Pt (isLastMessage) */} /></SourceTranscriptRowBoundary>;
                        }
                        // The reply the rating belongs to: the turn's last agent message.
                        // An imported prefix turn has no rating and no fork (import-history-display.mjs).
                        const importedTurn = isImportedTurn(footer.turnId);
                        const replyId = ratingsCore && !importedTurn ? items.findLast((row) => row.turnId === footer.turnId && row.type === "agentMessage")?.id : null;
                        return <SourceTranscriptRowBoundary sessionId={current} item={item} kind="reply"><SourceTurnFooter sessionKey={current} turnId={footer.turnId}
                          text={footer.text} completedAtMs={turnSecondsToMs(state.turnTimes?.[current]?.[footer.turnId]?.completedAt)} {...turnInteraction.forTurn(footer.turnId)}
                          onFork={transcriptActions.onForkFrom && !importedTurn ? () => transcriptActions.onForkFrom(footer.turnId) : null}
                          pin={turnChapterPin(footer.turnId, footer.text)}
                          rating={replyId ? { value: messageRatings[current]?.[replyId]?.rating ?? null, onRate: (value) => rateReply(current, replyId, value).catch((e) => toasts?.add?.(e.message, { variant: "danger" })) } : null} /></SourceTranscriptRowBoundary>;
                      })()}
                      {item.turnId && editsByTurn.has(item.turnId) && displayedItems.findLastIndex(row => row.turnId === item.turnId) === index && (() => {
                        const edits = editsByTurn.get(item.turnId);
                        const canUndo = item.turnId === latestTurnId && !effectiveRunning && !loading && !sending && !!boot?.connected && !session?.archived && !misalignedTurn;
                        return <SourceTurnEdits edits={edits} turnId={item.turnId} sessionKey={current}
                          onUndo={canUndo ? () => void sendUndoTurn(edits.files) : undefined}
                          // R3b-transcript (2.42304.0 c96d752d0 M2e / F2e / S0 over the c856385e2 session file contexts): the
                          // Changes diff opener with the Yg probe (the title / See all reveal the first listed file, a row
                          // its own), the Changes pane, and the Files opener ($g) for a row the diff does not list.
                          canViewChanges={canViewChanges} fileInChanges={turnFileInChanges}
                          onRevealInChanges={(path) => { requestDiffReveal(path); setPanel("changes"); }} onOpenChanges={() => setPanel("changes")}
                          // Diff overview (source-diff-overview.jsx): the turn's own diff, built only when it is explained.
                          overview={current && !isImportedTurn(item.turnId) ? { sessionId: current, latest: item.turnId === latestTurnId,
                            patch: () => fileChangesDiff(completedOwnFileChanges.filter((change) => change.turnId === item.turnId), { cwd: workdir }) } : null}
                          onOpenFile={current ? (path) => openFileRef({ path: pathChoices(path, workdir)?.relative || path }) : undefined} />;
                      })()}
                      {/* R4f-proposal P5: the turn's proposal group card (QL turnSuggestions → R$ → B$), after its tail. */}
                      {proposalAnchors.has(index) && <ProposalTurnCard cards={proposalCards} row={proposalAnchors.get(index)} />}
                      {!(codeRendererOn && codeTranscriptRendererOn(current)) /* W14-code r2 R2T-11: the renderer's task_event item (live: its fallback draws them) */ && item.turnId && taskEventsByTurn.has(item.turnId) && displayedItems.findLastIndex(row => row.turnId === item.turnId) === index
                        && <SourceTranscriptRowBoundary sessionId={current} item={item} kind="reply"><SourceTaskEvent events={taskEventsByTurn.get(item.turnId)} itemId={`task-events:${item.turnId}`} onOpen={openTaskEvent} /></SourceTranscriptRowBoundary>}
                      {(() => {
                        // Inside the failed turn, after its last displayed row (scroll-messages error item).
                        const variant = item.turnId && turnErrorView.get(item.turnId);
                        if (!variant || displayedItems.findLastIndex(row => row.turnId === item.turnId) !== index) return null;
                        if (codeRendererOn && codeTranscriptRendererOn(current) && codeTurnErrors?.[item.turnId]) return null; // W14-code r2 R2T-12: the renderer's turn_error item (live: its fallback draws the host card)
                        // R4f-error E36: the nudge needs none of the failed turn's input, so an input with images also gets Try again.
                        const canRetry = variant === "card" && !running && !loading && !!boot?.connected && !session?.archived;
                        // CS onCompact (scroll-messages-current.js:56347-56383 onCompactLastTurn): the newest card of
                        // the last turn, on a live session whose core serves thread/compact/start.
                        const canCompact = variant === "card" && !running && !loading && !!boot?.connected && !session?.archived
                          && !unsupportedMethods?.includes("thread/compact/start");
                        return <SourceTranscriptRowBoundary key={`${current}:${item.turnId}:${variant}`} sessionId={current} item={item} kind="reply"><SourceTurnError key={`${current}:${item.turnId}:${variant}`} error={state.turnErrors[current][item.turnId]} turnId={item.turnId} variant={variant}
                          official={mode !== "chat" /* W14-code transcript-rest TR-H1: cb1a6e506 j; r4 cowork-error-card (E95): Cowork too (c10f0af0c → c3e34355f Hn) */} composer={!session?.archived}
                          onRetry={canRetry ? () => retryFailedTurn(item.turnId) : undefined}
                          onCompact={canCompact ? () => performOperation("compact").catch((e) => compactCallFailed(e)) : undefined}
                          onViewUsage={variant === "card" && !coreSupports(boot?.core, "perTokenBilling") ? () => setSettings("usage") : undefined}
                          onNewSession={variant === "card" ? () => navigate(null) : undefined}
                          onOpenSettings={variant === "card" ? (page) => setSettings(page) : undefined}
                          onOpenLink={variant === "card" ? (url) => call("external", { url }).catch(actionFailed("open-link")) : undefined}
                          onEditConfig={variant === "card" && !!boot?.connected ? () => call("desktop-edit-config").catch(actionFailed("open-config")) : undefined}
                          model={model}
                          onContinue={variant === "card" && !running && !loading && !!boot?.connected && !session?.archived ? (message) => continueMisalignment(message) : undefined}
                          // Recovery beyond Try again: rewind to before the failed turn (thread/revert), pick another model
                          // in the composer's menu, or the core's own sign-in (Settings › Account) after an auth failure;
                          // a sign-in that succeeded after the failure settles the card ('Signed in again').
                          onRewind={variant === "card" && transcriptActions.onRewindTo ? () => transcriptActions.onRewindTo(item.turnId) : undefined}
                          onGoBack={variant === "card" && coworkActions?.onSessionRewind ? coworkActions.onSessionRewind : undefined} onPrefill={coworkPrefill}
                          onSwitchModel={variant === "card" && !running && !!boot?.connected ? () => { const trigger = scope().querySelector(".sc-model-trigger"); if (trigger && !trigger.disabled) openMenu("model", trigger); } : undefined}
                          onSignIn={variant === "card" && hasSignInOptions(boot?.core) ? startCoreSignIn : undefined}
                          signInLabel={t("Sign in to {core}", { core: coreName(boot?.core) })}
                          signedInAgain={Number.isFinite(boot?.auth?.signedInAt) && boot.auth.signedInAt > (state.turnErrorAt?.[current]?.[item.turnId] ?? 0)}
                          limitReset={variant === "card" && planLimits && !coreSupports(boot?.core, "perTokenBilling") ? usageLimitReset(planLimits, { locale: getLocale() }) : null}
                          autoContinue={variant === "card" && canRetry ? { armed: autoResume?.threadId === current && autoResume?.turnId === item.turnId,
                            onChange: (on) => setAutoResume(on ? { threadId: current, turnId: item.turnId, at: usageLimitReset(planLimits, { locale: getLocale() })?.resetsAtMs ?? null } : null) } : null} /></SourceTranscriptRowBoundary>;
                      })()}
                      {/* After the last row of a turn a fork was made at: 'Forked here: {title}', opening the fork. */}
                      {!codeRendererOn /* W14-code TM-1: the renderer's Tet */ && item.turnId && forkMarks.has(item.turnId) && displayedItems.findLastIndex(row => row.turnId === item.turnId) === index
                        && <SourceForkMarker forks={forkMarks.get(item.turnId)} onOpen={(id) => navigate(id)} />}
                    </React.Fragment>;
                  })}
                  {/* R4f-proposal P5: the feed's end — QL's unplacedSuggestions row (z$) and Lb's "Sent to this session" (q1e). */}
                  <ProposalFeedEnd cards={proposalCards} />
                  {/* The optimistic user message (pending-send-model.mjs): 'Sending…' until the core echoes it, or
                      'Not delivered' with Retry / Discard after a refused turn/start. */}
                  {current && !codeRendererOn /* W14-code r2 R2T-07: the renderer's entries (SourceCodeTranscript localSends) */ && (pendingSends[current] || []).map((entry) => {
                    const row = pendingUserRow(entry, { onRetry: () => { void retryPendingSend(current, entry.id); }, onDiscard: () => discardPendingSend(current, entry.id) });
                    return <SourceTranscriptRowBoundary key={`${current}:${row.id}`} sessionId={current} item={row}><Message item={row} sessionKey={current} isStreaming={false} turnStart={true} cwd={workdir} onOpenFileRef={openFileRef} transcriptView={transcriptView} /></SourceTranscriptRowBoundary>;
                  })}
                  </ProposalTranscriptScope>
                  </FindingsCardHost.Provider>
                  </SourceForgeRepoContext.Provider>
                  </CodeBlockActionsContext.Provider>
                  </AsyncQuestionsContext.Provider>
                  {/* _d (approval-entry-current.js:1141-1190) pending phase. With
                      cached rows only the sr-only announcement remains. */}
                  {loading && current && (shownRows.length === 0
                    ? <div className="loading-state source-transcript-pending" role="status"><span className="sr-only">{t("Loading session")}</span><SourceTranscriptSkeleton holdReason={mode === "code" && sessionNavigation.current.navigated ? "delayed" : "handoff"} /></div>
                    : <div className="loading-state" role="status"><span className="sr-only">{t("Loading session")}</span></div>)}
                  {emptyPane === "failure" && <SourceTranscriptLoadFailure onRetry={() => openSession(current, { retry: true })} />}
                  {emptyPane === "unavailable" && <SourceTranscriptUnavailable sessionId={current} title={session?.name ?? null} isArchived={session?.archived === true}
                    archive={session ? () => sessionAction("archive", session) : undefined} requestDelete={session ? () => void requestSessionDelete(session) : undefined}
                    onError={(e) => toasts?.add?.(e?.message || String(e), { variant: "danger" })} />}
                  {emptyPane === "empty" && <SourceTranscriptEmpty onUndoClear={clearedFrom[current] ? () => void undoClearSession(current) : undefined} undoingClear={undoingClearId === current} />}
                  {/* R4g-btw BT4 (X7-16): one card slot for the area (c96d752d0 $j's qj, shared with the /btw pane): a card that
                      leaves after a keyboard decision with focus inside lands it on the next card, else hands it to the
                      composer (cc43287c9 Mte `no`: focusPreservingSelection() + ignoreStrayEnter()), and the Gj window guard follows. */}
                  <SourceBtwApprovalSlot runtime={approvalRuntime.current} requests={approvals}
                    extraCard={handoff && shownApprovals.length === 0 ? handoff.turnId : null}
                    hasDraft={approvalLanding.hasDraft} toComposer={approvalLanding.toComposer}
                    // W14-code r2 R2T-TA6: the Code requests waiting behind the card (c96d752d0 tke "Also waiting", iL pendingCollapsed).
                    renderQueued={mode === "code" ? (queued) => <SourceApprovalQueue tools={queued.map((a) => approvalQueueTool(approvalItem(a, items)))} /> : null}
                    renderRequest={(a) => (<CardComposerContext.Provider key={a.bridgeApproval.instanceId} value={cardComposer}>
                    {/* w13-coworkui-approval (cwui-27): a Cowork session's tool request on the 3.6556.2 tool card (c96142a4d Je + c14f706e5 wt). */}
                    {mode === "cowork" && coworkApprovalApplies(a, approvalItem(a, items)) ? <SourceCoworkToolApproval runtime={approvalRuntime.current} request={a}
                      item={approvalItem(a, items)} call={call} respond={payload => respondApproval(a, payload)} isActive={!!boot?.connected && !loading && current === approvalOwner(a)}
                      onError={({ message }) => toasts?.add?.(message, { variant: "danger" })}
                      getVisibleThreadId={() => (currentRef.current && approvalOwner(a) === currentRef.current ? a.params?.threadId : currentRef.current)} /> :
                    <Approval
                      runtime={approvalRuntime.current}
                      request={a}
                      item={approvalItem(a, items)}
                      // The file request's in-card diff header opens its path (ToolPath).
                      sessionKey={current} cwd={workdir} onOpenFileRef={openFileRef}
                      // approval-draft-model.submit refuses a response unless the
                      // thread the approval belongs to is the visible one. A
                      // sub-agent thread is never itself visible, so the session
                      // that owns it stands in for it; without this its card
                      // would render but every button would stay inert.
                      getVisibleThreadId={() => (currentRef.current && approvalOwner(a) === currentRef.current ? a.params?.threadId : currentRef.current)}
                      respond={payload => respondApproval(a, payload)}
                      isActive={!!boot?.connected && !loading && current === approvalOwner(a)}
                      // c9ed5627b dt T (isFocusedPane): only the focused split side's question card takes digits / ⌘↵.
                      isFocusedPane={splitActive}
                      // W14-code r3 R2T-TS6: cc32965c2 `We ? ho : xo` — the Code transcript's inline card is c2f6611a3 En.
                      presentation={mode === "code" ? "card" : undefined}
                      menuOpen={!!menu || settings || showSearch || !!rename || whatsNew || !!actionDialog || (effectiveCollapsed && peek.hovering)}
                      // R07 plan card: the primary's target (Mk) and the 'Open plan' link.
                      planTarget={afterPlanPermission(afterPlan.current, { bypass: bypassMode.available })}
                      bypassAvailable={bypassMode.available}
                      onOpenPlan={openPlanPane}
                      // V3-W14-approvals: a workflow card's "tasks pane" link (cc32965c2 Z_ Te: the side pane set to tasks).
                      onOpenTasks={() => { if (!openPanes.has("tasks")) openPaneTile("tasks"); }}
                      autoSwitch={current === approvalOwner(a) ? autoSwitch : null}
                    />}
                    </CardComposerContext.Provider>)}>
                  {handoff && shownApprovals.length === 0 && <SourcePlanHandoffCard key={`${current}:${handoff.turnId}`} handoffKey={`${current}:${handoff.turnId}`}
                    target={afterPlanPermission(afterPlan.current, { bypass: bypassMode.available })} bypassAvailable={bypassMode.available} busy={planHandoffBusy}
                    isActive={!!boot?.connected && !loading} menuOpen={!!menu || settings || showSearch || !!rename || whatsNew || !!actionDialog || (effectiveCollapsed && peek.hovering)}
                    onImplement={implementPlan} onStay={() => answerPlanHandoff(current, handoff.turnId)}
                    onOpenPlan={openPlanPane} />}
                  </SourceBtwApprovalSlot>
                  {state.errors[current] && (() => {
                    // A failure without a turn identity is still a source error item (scroll-messages-current.js:56486-56500
                    // ehe card), at the transcript tail. Try again (R4f-error E36, b_ / lz): the nudge when the error cut a
                    // running turn short (state.errorKilledTurn), otherwise the composer takes focus.
                    const lastTurnId = items.findLast((item) => item?.type === "userMessage" && item.turnId)?.turnId;
                    const canRetry = !running && !loading && !!boot?.connected && !session?.archived && !!lastTurnId;
                    return <SourceTurnError key={`${current}:thread`} error={state.errors[current]} turnId="thread" variant="card"
                      official={mode !== "chat" /* W14-code transcript-rest TR-H1: cb1a6e506 j; r4 cowork-error-card (E95): Cowork too (c10f0af0c → c3e34355f Hn) */} composer={!session?.archived}
                      // r4 复核 (turn-cards): Code's thread error is a session error item (c96d752d0 G2e → pK), Cowork's tail
                      // error c3e34355f Hn; both offer their category fix (Sign in again here is pK's / Hn's reauth).
                      officialSurface={mode === "code" ? "item" : "session"}
                      onSignIn={hasSignInOptions(boot?.core) ? startCoreSignIn : undefined}
                      onRetry={canRetry ? () => retryFailedTurn(lastTurnId, { thread: true }) : undefined}
                      onViewUsage={!coreSupports(boot?.core, "perTokenBilling") ? () => setSettings("usage") : undefined}
                      onOpenSettings={(page) => setSettings(page)} onOpenLink={(url) => call("external", { url }).catch(actionFailed("open-link"))}
                      onNewSession={() => navigate(null)} model={model}
                      onGoBack={coworkActions?.onSessionRewind ?? undefined} onPrefill={coworkPrefill}
                      onEditConfig={boot?.connected ? () => call("desktop-edit-config").catch(actionFailed("open-config")) : undefined} />;
                  })()}
                  {/* R4g-turnbox TB-3: cf74bc599's transcript tail slot (tailSlot, c12c146ad D) the turn box portals into. */}
                  {turnBoxSession && <SourceTurnBoxSlot key={`${current}:turn-box-slot`} scope={turnBoxScope} />}
                  {recap && <SourceRecapCard recap={recap} sessionKey={current} onDismiss={dismissRecap} />}
                  {!emptyPane && <SourceTranscriptStatus sessionKey={current} ready={!loading}
                    turnId={state.active[current]} turnStats={state.turnStats?.[current]}
                    items={state.items[current]} itemPhases={state.itemPhases?.[current]}
                    connected={!!boot?.connected} running={running} stopping={stopping} retrying={retryStatus} sending={sending && !running}
                    spawnLabel={!current && spawnPhase ? spawnPhaseLabel(spawnPhase.phase) : null}
                    waiting={approvals.length > 0} approvalVisible={approvals.length > 0}
                    /* Xhe :58739-58800: runningTaskCount (Gb) and the tasks-pane toggle only when side
                       panes exist (open session in the chat section); running tasks are never dismissed. */
                    runningTaskCount={runningTaskCount} tasksPaneOpen={openPanes.has('tasks')}
                    onToggleTasksPane={session && section === "new" ? () => togglePaneTile('tasks') : null}
                    /* W14-code r4-composer-03: 3.6556.2's working line has no thinking toggle and no retry link (no
                       onToggleThinking / thinking_toggle in any chunk; its two view-switch toasts are 2.2553.1
                       only), so none is passed; the view changes through the view menu and ctrl+o. */ />}
                </SourceTranscript>
                </SessionRailChatBody>
                {/* W14-code r5 review r5-composer-02: cc43287c9 registers the whole dock column (`v("div",{ref:at,…,
                    children:[Zr,ei]})`, `Ds(e,{nearWindowBottomOnly:!0})`) — the error card, the queued band, the turn box
                    region and the composer — as one near-bottom toast safe region, so OP's 200px test reads the column's
                    bottom. Code wraps them in that column (a flex column of c6a992d55 utilities, the old .conversation flow);
                    Chat / Cowork keep the same element as display:contents (no layout change, no remount on a mode switch). */}
                <div ref={landingColumnRef} className={mode === "code" ? "code-dock-column flex min-w-0 shrink-0 flex-col" : "contents"}
                  data-toast-safe-region={mode === "code" ? "near-bottom" : undefined}>
                {/* F09 review: no Home connection card shows the reason any more, so a failed start,
                    initialize or reconnect shows here on Home too, above the composer's warning row. */}
                {/* W14-code r2-composer-01: cc43287c9 Nu → gpe → c3e34355f Hn's literal card (cb1a6e506 t), its Dismiss
                    the card's own ghost X; the host wrapper only gives it the transcript column's width. Code only, as the
                    Code composer's (cc43287c9): Chat/Cowork keep their own banner (r2 review); the transcript's card is official off Chat (r4). */}
                {error && (mode === "code"
                  ? <div className="composer-error"><SourceComposerError message={error} onDismiss={() => setError("")} /></div>
                  : <div role="alert" className="inline-error composer-error">
                    <span>{error}</span>
                    <ToolButton label={t("Dismiss error")} icon="X" tooltip onClick={() => setError("")} />
                  </div>)}
                {/* W14-code r4 shell: Code's notice stack is in the composer column (renderMainComposer / the archived zone). */}
                {mode !== "code" && renderSessionNotices(false)}
                {/* W14-code r2 css2-archived-note: Code draws c9543da06 yu in the composer's place (below); only Chat keeps this line. */}
                {mode === 'chat' && session?.archived && <div className="archive-notice">{t("This session is archived.")}<button onClick={() => sessionAction("unarchive", session).catch(actionFailed("unarchive"))}>{t("Restore session")}</button></div>}
                {/* W14-code r3 css3-operation-status-band: Code has no session-action strip (working line, review turn,
                    forkingToast, and a toast for a failure: session-operation-toast.mjs); Chat/Cowork keep it. */}
                {mode !== "code" && operation && <div className="session-operation-status" role="status" data-operation={operation.operation} data-phase={operation.phase}>
                  <span>{operation.phase === "failed" ? operation.error || t("Session action failed.")
                    : operation.phase === "unknown" ? operation.error
                    : operation.phase === "completed" ? ({compact:t("Conversation compacted"), review:t("Review complete"), fork:t("Session forked")}[operation.operation])
                    : ({compact:t("Compacting conversation…"), review:t("Reviewing code…"), fork:t("Forking session…")}[operation.operation])}</span>
                  {!actionPending && <button aria-label={t("Dismiss session action")} onClick={() => dispatch({type:"dismiss-operation", id:current})}><Icon name="X" size={12}/></button>}
                </div>}
                {current && !codeRendererOn /* W14-code r2 gates-r2-03: Code draws steers in the transcript (DI waitingLane "steer") */ && pendingSteers[current]?.length > 0 && <div className={`sqm-band ${BAND_ENTER_CLASS}`} data-pending-steers="" data-count={pendingSteers[current].length} role="status">
                  {/* W14-code r7 r7c-01: the row is cf74bc599 WE's (source-queued-messages.jsx QUEUED_*_CLASS). */}
                  <div className={QUEUED_ROW_CLASS}>
                    <span className={QUEUED_COUNT_CLASS}>{tn(pendingSteers[current].length, "Sending after the next step", "{count} messages sending after the next step", { count: pendingSteers[current].length })}</span>
                    <span className={QUEUED_PREVIEW_CLASS}>{pendingSteers[current].map((entry) => entry.preview).join(" · ")}</span>
                  </div>
                </div>}
                {current && queueBand.entries.length > 0 && (
                  <SourceQueuedMessages key={`${current}:queued`} entries={queueBand.entries} exiting={queueBand.exiting} onExited={queueBand.onExited} lockedIds={queue.lockedIds}
                    steeringId={queueSteering} onSteer={running && steerSupported ? queueSteer : undefined}
                    sendNow={(id) => canSendNow(queue, id, { turnId: state.active[current], connected: !!boot?.connected, archived: !!session?.archived, steeringId: queueSteering, steerable: steerSupported })}
                    onCancel={queueCancel} onEdit={queueEdit} onReorder={queueReorder} />
                )}
                {/* w13-coworkui-session-states (c21f11e6d endedNotice → ca2ef848d `hn===void 0 ? composer : stand-in`): an
                    archived / ended Cowork task shows the official ended notice in place of the composer slot; otherwise
                    (and in Code / Chat) the children render unchanged. */}
                <SourceCoworkSessionStates session={mode === 'cowork' ? session : undefined} status={current ? state.threadStatus?.[current] : undefined}
                  askOpen={shownApprovals.some((request) => !!dismissQuestionPayload(request))}
                  onUnarchive={(row) => sessionAction("unarchive", row)} onNewTask={() => navigate(null)}>
                {/* R4f-error E36: cc43287c9's sr-only status just before the composer (N_'s 'Limits reset — resuming session'). */}
                <SourceAutoResumeStatus announcement={resumeAnnouncement?.threadId === current ? resumeAnnouncement : null} />
                {/* R4g-turnbox TB-3: cc43287c9 Mte's probe and turn box (inline here until the tail slot exists). Mte's da
                    (shared-19 MM) and tn: a pending plan review is the host's ExitPlanMode approval. */}
                {turnBoxSession && <SourceTurnBoxRegion key={`${current}:turn-box`} host={turnBoxHost} scope={turnBoxScope} sessionRef={turnBoxSession}
                  {...codeTurnBoxRegionProps({ items, running, shownApprovals, isPlanReview: isPlanReviewRequest, archived: session?.archived })} connected={boot?.connected !== false} composerRef={turnBoxComposer}
                  hasComposerDraft={() => cardComposerDraft.current} composerHasAttachments={attachments.length > 0}
                  onSessionRemoved={() => navigate(null)} />}
                {/* W14-code r2 css2-archived-note (cc43287c9 `… : p(Mu, {sessionRef: Hn}, `${t}:archived`)`): an archived Code
                    session's composer slot is c9543da06 yu, inside the composer column. r5-composer-02: the column is a
                    nearWindowBottomOnly safe region (cc43287c9 `Ds(e, { nearWindowBottomOnly: !0 })`). W14-code r8 r8c-05:
                    that branch draws Mu alone — no vie, so no _6 / SD / vu / Bde (no notices or bands). */}
                {mode === "code" && current && session?.archived
                  ? <div className="composer-zone sc-zone" data-epitaxy-chat-column data-toast-safe-region="near-bottom"><SourceArchivedBanner key={`${current}:archived`}
                      onUnarchive={() => sessionAction("unarchive", session).catch(actionFailed("unarchive"))}
                      // W14-code r6 git css6-archived-discard: yu's kept worktree (worktree-status) and Discard changes (shared-46 Mo:
                      // the worktree queue's "discard" confirm, then worktree-remove; failures are toasts).
                      sessionId={current} call={call} confirmDiscard={worktreeGateHost.enqueue}
                      onDiscardError={(message) => { if (toasts) toasts.add(message, { variant: "danger" }); else setError(message); }} /></div>
                  : !current && mode !== 'code' ? <SourceNewPageCardSlot>{renderMainComposer({ notices: true })}</SourceNewPageCardSlot> /* r2 chat-home-r2-05: shared-19 ED's card column; cowork-r4-09: Cowork's new page too (its task list stays ED's sibling `ac`, W) */
                  : renderMainComposer({ notices: true })}
                {!current && isIncognitoSurface(mode) && incognitoDraft && (
                  <SourceIncognitoLandingNotice surface={mode} onOpenLink={(url) => call("external", { url }).catch(actionFailed("open-link"))} />
                )}
                {!current && mode === 'cowork' && !incognitoDraft && <SourceCoworkHome call={call} sessions={sessions} metadata={sessionMetadata} state={state} ready={sessionsLoaded}
                  sidebarCollapsed={NO_SIDEBAR || collapsed || narrowViewport}
                  onOpenRoutine={id => { setRoutineSelection(id); setSection('routines'); }}
                  onOpen={navigate} onClearActive={rows => Promise.all(rows.map(row => updateSessionMetadata(row.sessionId, { unread: false })))}
                  /* home-chat-cowork v4: the rows' open / Mark as read / Mark as unread (shared-2 RH / WH), the sidebar's read-state action */
                  onMarkRead={id => updateSessionMetadata(id, { unread: false })} onMarkUnread={id => updateSessionMetadata(id, { unread: true })}
                  onPrompt={setDraft} onPreviewPrompt={setHomeIdeaPreview} onFocusInput={() => requestAnimationFrame(() => textarea.current?.focus())}
                  onError={error => setError(error.message)} />}
                </SourceCoworkSessionStates>
                </div>
                {quietStart && !current && mode === "code" && (
                  <div className="oc-quiet-foot" data-quiet-foot="">
                    <div className="oc-quiet-foot-column">
                      <SourceCodeQuietRows
                        ready={startReady}
                        folder={workdir}
                        cloudSelected={!!selectedCloudEnvironment}
                        call={call}
                        onError={setError}
                        sessions={startCardSessions}
                        onOpenSession={navigate}
                        workspace={workspaceInfo}
                        worktree={worktree}
                        onSetWorktree={setWorktree}
                        starting={!!spawnPhase}
                        onChoose={anchor => openMenu("home-environment", anchor)}
                        onStartBesideDraft={startBesideDraft}
                        showTasks={!hasPane}
                        onTake={takeStartTask}
                        onFocusComposer={() => textarea.current?.focus()}
                        hasText={!!draft.trim()}
                      />
                    </div>
                  </div>
                )}
                </SourceSessionErrorBoundary>
              </SourceSurfaceHome>
              )
            ) : section === 'sessions' && (mode === 'chat' || mode === 'cowork') ? <SourceChatsPage key={`chats:${historyAt}`} sessions={sidebarSessions} metadata={shownSessionMetadata}
              loading={!sessionsLoaded && (!initSettled || loading)} menuSessionId={menu?.kind === "session" ? menu.data?.id : undefined}
              /* w13-close-chat-surface (E74): with Cowork listed (shared-78 mY folds "chat" into "cowork") /chats is c623cddd3 H,
                 one Tasks list of Chat and Cowork sessions: New task starts a Cowork task, Archive / Move to project act on them. */
              merged={coworkSurfaceListed()} projects={boot?.config?.localProjects ?? []}
              pendingPermissionsOf={id => (state.approvals || []).filter(approval => approval.params?.threadId && ownerThreadId(state, approval.params.threadId) === id).length}
              onOpen={id=>navigate(id)} onNew={() => (coworkSurfaceListed() && mode !== 'cowork' ? switchMode('cowork') : navigate(null))}
              onDelete={session => sessionAction("delete", session)} onArchive={session => sessionAction("archive", session)}
              onMoveToProject={(id, projectId) => sessionAction("move-to-project", { id }, { projectId })} onSessionMenu={(session,anchor,entry)=>openMenu("session",anchor,session,entry)}
            /> : section === 'sessions' && mode === 'code' ? <SourceSessionsPage key={`${coreEngine(boot?.core)}:${historyAt}`} scopeKey={coreEngine(boot?.core)} historyKey={history[historyAt]?.key}
              sessions={sidebarSessions} state={state} metadata={shownSessionMetadata} repoIdentities={repoIdentities} engine={boot?.core}
              initialSurface={sessionsPageSurface} onSurfaceChange={surface=>{setSessionsPageSurface(surface);setHistory(entries=>replaceSessionsPageSurface(entries,historyAt,surface));}} loading={!sessionsLoaded && (!initSettled || loading)} loadFailed={!sessionsLoaded && initSettled}
              menuSessionId={menu?.kind === "session" ? menu.data?.id : undefined}
              onOpen={id=>navigate(id)} onNew={()=>navigate(null)} onSessionMenu={(session,anchor,entry)=>openMenu("session",anchor,session,entry)}
            /> : section === 'routines' && mode === 'code' ? <SourceCodeRoutines call={call} selectedId={routineSelection} onSelect={setRoutineSelection} onSession={navigate}
              models={models} bypassEnabled={bypassMode.available} executionProfile={{ model, permission: effectivePermission }} sessions={sessions} sessionMetadata={sessionMetadata} state={state} sessionsReady={sessionsLoaded} />
            : section === 'routines' && mode !== 'code' ? <SourceRoutines call={call} onSession={navigate} selectedId={routineSelection} onSelect={setRoutineSelection}
              onBack={() => setRoutineSelection(null)}
              // w13-coworkui-scheduled-page cwui-33: Create with Claude opens the Cowork home with the official prompt as its draft (after the home restored its own draft, as startSessionFromSearch does) and focuses the composer.
              // w13-close-cowork-misc (E77, coworkui-placeholder-02 third site): with Cowork off (CODE_DESKTOP_COWORK=0) the page offers neither entry (ccd3f68fe Zu `onCreateWithClaude: tn ? mr : void 0`, Vu offered), and neither handler opens the Cowork surface.
              coworkStartable={coworkSurfaceListed()}
              onCreateWithClaude={async prompt => { if (!coworkSurfaceListed()) return; await switchMode('cowork'); navigate(null, { surface: 'cowork' }); setTimeout(() => { setDraft(prompt); textarea.current?.focus(); }, 0); }}
              // w13-close-cowork-ui scheduled-03 (ccd3f68fe nu): a starter template's prompt is sent as a new Cowork task from the Cowork home, titled with the template's title.
              onStartTemplate={async (prompt, { title } = {}) => { if (!coworkSurfaceListed()) return; await switchMode('cowork'); startSessionFromSearch(prompt, 'cowork', { title }); }}
              models={models} bypassEnabled={bypassMode.available} executionProfile={{ model, permission: effectivePermission }} sessions={sessions} sessionMetadata={sessionMetadata} state={state} /> : section === 'artifacts' && mode !== 'code' ? <SourceArtifactLibrary call={call} onSession={navigate} onPreviewChange={setArtifactPreviewOpen}
              // w11-frame-root-cont: the collapsed chrome lives in the aside (shared-22 GI Sy); the viewer header shows none.
              viewerNavigation={null}
              viewerWindowActions={splitView.open ? <ToolButton icon="X" label={t("Close split view")} onClick={() => splitStore.close(side)} /> : null} onCreate={async () => { if (!coworkSurfaceListed()) return; await switchMode('cowork'); navigate(null, { surface: 'cowork' }); textarea.current?.focus(); }} /> : section === 'projects' ? <SourceProjects call={call} onOpen={openLocalProject} composer={renderMainComposer()} composerProjectId={current ? null : projectDraftId} composerMode={mode} coworkBlocked={!coworkSurfaceListed()} onComposerMode={(project, next) => void setProjectComposerMode(project, next).catch(error => setError(error.message))} sessions={sessions} sessionMetadata={sessionMetadata} onSession={navigate} onBack={() => { navigate(null, { surface: mode }); setSection('projects'); }} onUpdated={project => setBoot(value => ({ ...value, config: { ...value.config, localProjects: value.config.localProjects.map(entry => entry.id === project.id ? project : entry) } }))} onCreated={project => setBoot(value => ({ ...value, config: { ...value.config, localProjects: [...(value.config.localProjects ?? []).filter(entry => entry.id !== project.id), project] } }))} onRemoved={(id, cleared) => { setBoot(value => ({ ...value, config: { ...value.config, localProjects: (value.config.localProjects ?? []).filter(entry => entry.id !== id) } })); if (cleared?.length) setSessionMetadata(value => { const next = { ...value }; for (const threadId of cleared) if (next[threadId]) { const { projectId: _gone, ...rest } = next[threadId]; next[threadId] = rest; } return next; }); }} onRestored={project => setBoot(value => ({ ...value, config: { ...value.config, localProjects: [...(value.config.localProjects ?? []).filter(entry => entry.id !== project.id), project] } }))} onSessionAction={sessionAction} onOpenSettings={(page) => setSettings(page)} projectTools={projectTools} /> : (
              <div className="section-surface">
                <header>
                  <h1>{t(section[0].toUpperCase() + section.slice(1))}</h1>
                  <button
                    className="secondary-button"
                    onClick={() =>
                      section === "artifacts"
                        ? setPanel("files")
                        : setSettings(true)
                    }
                  >
                    <Icon
                      name={section === "artifacts" ? "Folder" : "Settings"}
                    />
                    {section === "artifacts" ? t("Browse project") : t("Settings")}
                  </button>
                </header>
                <p>
                  {section === "artifacts"
                    ? t("Files created in your workspace are available in the project browser.")
                    : t("Configure your local DeepSeek environment and workspace.")}
                </p>
                {section === "artifacts" && (
                  <FilePanel
                    cwd={workdir}
                    sessionId={current ?? null}
                    searchPane="artifacts"
                    tab="files"
                    diffNoRepo={!!current && gitStatus?.isRepo === false}
                    nuxAllowed={nuxAllowed}
                    onClose={() => setSection("new")}
                  />
                )}
              </div>
            )}
          </div>
          </SourceNewPageFrame>
              {mode === 'cowork' && current && section === 'new' && <SourceCoworkProgress key={current} sessionId={current} plan={state.plans[current]} items={items} cwd={workdir} gates={COWORK_PANEL_GATES}
                overlay={sessionBody.narrow} shown={activityShown} onCloseOverlay={() => sessionBody.setOverlayOpen(false)}
                filesOpen={openPanes.has("files")} onCloseFile={() => closePaneTile("files")}
                running={running} onOpenFile={openFileRef} call={call} sessions={sessions} metadata={sessionMetadata} state={state}
                onOpenSession={navigate} onOpenRoutine={id => { setRoutineSelection(id); setSection('routines'); }}
                canRevealStep={id => !!coworkStepRow(scope(), id)} onRevealStep={id => { transcriptRef.current?.release?.(); revealCoworkStep(scope(), id); }}
                isTranscriptLoading={loading}
                filesPath={openPanes.has("files") ? tileEntry?.activePath ?? null : null} />}{/* w13-close-cowork-ui panel-04: AT onRevealStep / canRevealStep */}
              {/* w13-chatfn-artifacts (A4): the open Chat artifact beside the conversation; a later write of it reloads the panel. */}
              {mode === 'chat' && current && section === 'new' && chatArtifact?.threadId === current && <SourceChatArtifactPanel key={`${current}:${chatArtifact.id}`} call={call} overlay={sessionBody.narrow}
                threadId={current} artifactId={chatArtifact.id} initialVersion={chatArtifact.version} refreshKey={items.filter((row) => row.status === 'completed' && artifactToolCall(row)?.id === chatArtifact.id).length} listKey={items.filter((row) => row.status === 'completed' && artifactToolCall(row)).length}
                onClose={() => { setChatArtifact(null); restoreChatArtifactTrigger(); }} onSelect={(id) => setChatArtifact({ threadId: current, id, version: null })} onNotice={(message, variant) => { if (toasts) toasts.add(message, { variant }); else setError(message); }} />}
              <SessionRailColumn />
            </SessionRailRow>
            </div>
          </div>
          </SourcePaneDropZone>
          )} />
        </PaneWindowContext.Provider>
        )}
        </WebLinkContext.Provider>
        {/* oR: main.dframe-content ends with div.dframe-peek-nodrag (aria-hidden); shared-styles shows it only while the
            collapsed drawer is open (`.dframe-root[data-collapsed][data-hovering]:not([data-web]) .dframe-peek-nodrag{…
            width:var(--df-peek-width);app-region:no-drag;display:block;position:absolute;inset-inline-start:0}`), after
            the titlebars' drag regions in tree order, so the drawer over them takes clicks. */}
        <div className="dframe-peek-nodrag" aria-hidden="true" />
      </main>
      </SourceSplitHost>
      </SourceIncognitoShell>
      {/* cc43287c9 J$: the draft folder's issues through the user's gh; a pick becomes the draft's issue pill. */}
      {watchRecord.host}
      {issuePicker && issueFolder && <SourceGithubIssuePicker open onClose={() => { setIssuePicker(false); requestAnimationFrame(() => textarea.current?.focus()); }} onSelect={pickIssue}
        load={(query) => call("github-issues", { operation: "list", cwd: issueFolder, query })} />}
      {shownBypass.value && <SourceBypassDialog key={`bypass-${shownBypass.key}`} open={shownBypass.open} onExited={shownBypass.onExited} cwd={workdir || cwd} guide={bypassGuide(coreForEngine(boot?.core?.engine))} mode={bypassMode.confirmingMode} onConfirm={() => { const done = bypassMode.confirmingMode === "auto" ? autoSwitchDone.current : null; autoSwitchDone.current = null; if (done) { consentToAuto(); bypassMode.adopt("auto"); done(true); } else bypassMode.confirm(); }}
        onClose={() => { const done = bypassMode.confirmingMode === "auto" ? autoSwitchDone.current : null; autoSwitchDone.current = null; bypassMode.cancel(); done?.(false); }}/> }
      {/* w13-close-chat-composer (K4) / chat-home r1-05: the Chat / Cowork card's menu is shared-8 $H → KH (source-chat-model-menu.jsx), with the Effort submenu (shared-28 wE) and Chat's thinking rows (hE), rendered inside the card's own CDS Dropdown (renderMainComposer chatModelMenu), not here. */}
      {menu?.kind === "model" && mode !== "code" ? null
      : menu?.kind === "model" ? <SourceModelMenu key={menu.token ?? "model"} anchor={menu.anchor} models={models} selected={model} groupByProvider={modelMenuByProvider} defaultModel={boot?.config?.model || null} onSelect={m => { Promise.resolve(chooseModel({model:m.model, effort:m.defaultReasoningEffort})).catch(modelChangeFailed(model)); }} fastTier={fastTier} fastMode={fastEnabled} speedTiers={speedTiers} speed={activeTier?.key ?? STANDARD_SPEED} onSpeedChange={value=>changeSpeed(value).catch(fastModeFailed)} fastDisabled={fastSaving || sending || !boot?.connected} fastSaving={fastSaving} onFastModeChange={value=>changeFastMode(value).catch(fastModeFailed)} onClose={closeMenu} initialHighlight={menu.entry} effortOpen={!!menu.data?.effortOpen}
        effort={menu.anchor?.closest?.("[data-env-bar-host], .sc-composer") && efforts.length > 0 ? { levels: markDefaultEffort(efforts, chosen?.defaultReasoningEffort), value: effort, onPick: pickEffort,
          ultracode: ultracodeOffered ? { label: t("Ultracode"), checked: ultracodeOn, onToggle: setUltracode } : null } : null}
        permissionSubmenu={mode === "code" && !current && menu.anchor?.closest?.("[data-quiet-bar]") ? {
          value: effectivePermission,
          label: permissionLabel(effectivePermission),
          options: PERMISSION_OPTIONS.filter(option => option.value !== "bypass" || bypassMode.available),
          onChange: (value) => bypassMode.select(value),
        } : null} /> : menu?.kind === "permission" ? <SourcePermissionMenu key={menu.token ?? "permission"} anchor={menu.anchor} value={effectivePermission} defaultValue={permission} bypassEnabled={bypassMode.available} bypassKept={bypassMode.kept}
        bypassOffer={bypassOffer({ enabled: bypassOptIn && !bypassRefusal, availability: bypassOptIn ? bypassRefusal : bypassRequirements })}
        onEnableBypass={() => { closeMenu(); setSettings("code#bypass"); }} onChange={value => bypassMode.select(value)} onClose={closeMenu} onSelectComplete={() => textarea.current?.focus()} initialHighlight={menu.entry}
        agents={primaryAgents?.rows ?? null} agentValue={agentChoice ?? primaryAgents?.defaultAgent ?? null} defaultAgent={primaryAgents?.defaultAgent ?? null}
        onAgentChange={(name) => setAgentChoices((choices) => ({ ...choices, [current || ""]: name }))} /> : menu?.kind === "session-title" && (mode === "chat" || mode === "cowork") ? null /* sidebar-titlebar r4-03 / new#6: SourceTitlebar titleMenu (CDS) */ : ["session", "session-title", "titlebar", "move-model"].includes(menu?.kind) ? <SourceSidebarMenu key={menu.token ?? menu.kind} anchor={menu.anchor} point={menu.point} kind={menu.kind} onClose={closeMenu} initialHighlight={menu.entry} align={menu.kind === "session-title" && mode !== "chat" ? "start" : undefined}>{menuContent()}</SourceSidebarMenu> : menu?.kind === "account" ? null /* r2 sidebar-titlebar-r2-03: the account menu is the official CDS Dropdown under frame-sidebar-host.jsx AccountMenu (frameHost.account.menuItems) */ : menu?.kind === "add" ? null /* composer-12: Chat, Cowork, and Code "+" menus all use CDS Dropdown (chatAddMenu / codeAddMenu) */ : menu?.kind === "effort" ? <SourceEffortPopover key={menu.token ?? "effort"} anchor={menu.anchor} levels={markDefaultEffort(efforts, chosen?.defaultReasoningEffort)} value={effort}
        onChange={pickEffort} onClose={closeMenu} />
      : menu?.kind === "usage" ? <SourceUsagePopover key={menu.token ?? "usage"} anchor={menu.anchor}
        usage={cloudViewActive ? activeCloudUsage : state.usage[current]}
        fresh={cloudViewActive ? !activeCloudUsage : !current}
        plan={planUsage} onViewUsage={() => { closeMenu(); setSettings("usage"); }}
        onSeeDetails={current ? () => executeCommand("status") : undefined} onClose={closeMenu}
        // c360a9e1c :4136-4139 hd: oe = an onCompact for an open session; ae closes the popover, then compacts
        // (performOperation('compact') through executeCommand). Tw's inputs: replying, detached, compacting.
        onCompact={cloudViewActive
          ? undefined
          : current && !session?.archived && !unsupportedMethods?.includes("thread/compact/start") ? () => { closeMenu(); executeCommand("compact"); } : undefined}
        compactState={{
          running: cloudViewActive ? (activeCloudSnapshot?.responding ?? activeCloudSession.responding ?? false) : (running || (actionPending && operation?.operation !== "compact")),
          connected: cloudViewActive ? activeCloudSession.status === "running" : !!boot?.connected,
          compacting: !cloudViewActive && operation?.operation === "compact" && actionPending,
          autoCompact: autoCompactHint(boot?.core, cloudViewActive ? activeCloudUsage : state.usage[current]),
        }} />
      : menu?.kind === "home-environment" || menu?.kind === "home-folder" ? <React.Fragment key={menu.token ?? menu.kind}>{menuContent()}</React.Fragment>
      : ENV_MENUS[menu?.kind] ? <SourceMenu.Popup key={menu.token ?? menu.kind} anchor={menu.anchor} {...ENV_MENUS[menu.kind]} label={t(ENV_MENUS[menu.kind].label)}
        onClose={closeMenu} initialHighlight={menu.kind === "home-environment" ? null : menu.entry}>{menuContent()}</SourceMenu.Popup>
      : null}
      {newProjectFor && <SourceNewProjectDialog key={`new-project-${newProjectFor.sessionId ?? "draft"}`} call={call} initialName={newProjectFor.name} onClose={() => setNewProjectFor(null)}
        onCreated={async (project) => { // w13-close-chat-projects-memory: xf's handleProjectCreated — the session (or the draft) goes into the new project
          setBoot((value) => ({ ...value, config: { ...value.config, localProjects: [...(value.config.localProjects ?? []), project] } }));
          if (newProjectFor.sessionId) { const result = await call("local-projects", { action: "assign", id: project.id, threadId: newProjectFor.sessionId }); if (result?.state) applySidebarState(result.state); }
          else if (newProjectFor.draft) { projectDraftRef.current = project.id; setProjectDraftId(project.id); }
          setNewProjectFor(null);
        }} />}
      <EnvironmentDeleteQuestionHost />
      {environmentEditor && <SourceSavedEnvironmentDialog {...environmentEditor} environments={savedEnvironments.environments} recentFolders={recentFolderList.rows} recentRepos={recentCloudRepos} cloudEnabled={antigravityCloudEnabled} call={call}
        onClose={() => setEnvironmentEditor(null)} onVariables={() => setLocalEnvOpen(true)}
        onSave={async value => { const result = await savedEnvironments.run({ op: 'save', id: environmentEditor.editing?.id, value }); await selectSavedEnvironment(result.environment.id); }}
        onDelete={id => savedEnvironments.run({ op: 'delete', id })} onDeleteAsk={askDeleteEnvironment} />}
      {/* c3f9f1667 Ae → Ne/Pe: "Edit local environment". Saving only closes the dialog, with no toast (W14-code fr6-02); the
          main process restarts the idle core before the next new session (core-restart.cjs), so the variables apply there. */}
      {localEnvOpen && <SourceLocalEnvironmentDialog onClose={() => setLocalEnvOpen(false)}
        load={() => call("local-environment", { op: "get" })}
        save={(variables) => call("local-environment", { op: "save", variables })}
        onError={(message) => { if (toasts) toasts.add(message, { variant: "danger" }); else setError(message); }} />}
      {/* R05 GR (cc43287c9 :28413-28421 mounted with ge): onResolved → D(le) records the target; Cancel keeps the branch. */}
      {shownBranchSwitch.value && <SourceBranchSwitchDialog key={`branch-switch-${shownBranchSwitch.key}`} open={shownBranchSwitch.open} onExited={shownBranchSwitch.onExited}
        currentBranch={shownBranchSwitch.value.currentBranch} targetBranch={shownBranchSwitch.value.targetBranch} status={shownBranchSwitch.value.status}
        otherSessionCount={otherSessionCount(sessions, shownBranchSwitch.value.cwd, { exclude: current })}
        onResolve={(mode) => call("branch-switch-resolve", { cwd: shownBranchSwitch.value.cwd, mode, currentBranch: shownBranchSwitch.value.currentBranch })}
        onResolved={() => { const { targetBranch, currentBranch } = shownBranchSwitch.value;
          recordBranch(targetBranch, currentBranch); setBranchSwitch(null); refreshChanges(); }}
        onCancel={() => cancelBranchSwitch({ dialog: shownBranchSwitch.value, recordBranch, setBranchSwitch })}
        onError={() => { if (toasts) toasts.add(t(WORKING_TREE_ERROR), { variant: "danger" }); else setError(t(WORKING_TREE_ERROR)); }} />}
      {/* w13-close-main-jsx-tests (surfaces-shortcuts-01/02): route is the open session's own kind (shared-52 Mv), not the
          sidebar mode; rewind reads its metadata (a core Cowork session has no Esc Esc); Te's rows follow the sidebar. */}
      {shownActionDialog.value?.kind === "shortcuts" && <KeyboardShortcutsDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("shortcuts")} fastMode={models.some(m => speedTiersForModel(m).length > 0)} sideChat={commandContext.sideQuestions !== false} rewind={codeRewindServed(current, boot?.core?.capabilities, sessionMetadata)} surface={mode} route={current && section === "new" ? sessionSurface(current, sessionMetadata) : null} sidebarChord={!NO_SIDEBAR} onClose={()=>setActionDialog(null)}/>}
      {shownActionDialog.value?.kind === "sign-out" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("sign-out")}
        title={t("Sign out")} body={signOutConfirmText(boot?.core)} confirmLabel={t("Confirm sign out")} onClose={() => setActionDialog(null)}
        onConfirm={() => call("account-auth", { operation: "logout", confirmed: true })} />}
      {/* A core's public share page (OpenCode /share) and OpenCode's /cd with uncommitted changes: the app's
          Claude-styled sheets, not native confirm() boxes (English OK/Cancel). */}
      {shownActionDialog.value?.kind === "switch-core" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("switch-core")}
        title={t("Switch to {core}?", { core: coreLabel(shownActionDialog.value.core) })} body={t("A response is running or waiting for your approval. Switching stops {from} and ends it.", { from: coreName(boot?.core) })}
        confirmLabel={t("Switch")} onClose={() => setActionDialog(null)}
        onConfirm={() => { const { id, core } = shownActionDialog.value; setActionDialog(null); if (id) void openForeignSession(id, core, { confirmed: true }); else void startInCore(core, { confirmed: true }); }} />}
      {shownActionDialog.value?.kind === "move-core" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("move-core")}
        title={t("Continue in {core}?", { core: coreLabel(shownActionDialog.value.core) })} body={t("A response is running or waiting for your approval. Switching stops {from} and ends it.", { from: coreName(boot?.core) })}
        confirmLabel={t("Switch")} onClose={() => setActionDialog(null)}
        onConfirm={() => { const { id, core, model, modelName } = shownActionDialog.value; setActionDialog(null); void moveSessionToCore(id, core, { confirmed: true, model, modelName }); }} />}
      {shownActionDialog.value?.kind === "import-core" && <ImportCoreDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("import-core")} desktopCall={call}
        running={boot?.connected ? coreEngine(boot.core) : null} inSidebar={navCores.map((core) => core.id)} removable={sidebarCores} chatCounts={coreChatCounts}
        onAdd={addCoreToSidebar} onRemove={removeCoreFromSidebar} onSwitch={(id) => { setActionDialog(null); void startInCore(id); }}
        onHide={hideCoreFromSidebar} onDelete={deleteCoreFromSidebar} onClose={() => setActionDialog(null)} />}
      {side === 0 && <SidebarCoreDropPanel enabled={mode === "code"} coreOf={sessionCoreOf}
        loadTargets={async (from) => moveTargets(await loadMoveCores(), from, coreLabel)} onDrop={(id, core, point) => void moveSessionToCore(id, core, { point })} />}
      {side === 0 && !NO_SIDEBAR && <SidebarLongPressMultiSelect enabled={!NO_SIDEBAR} collapsed={effectiveCollapsed} mode={mode}
        sessions={sessions} sessionMetadata={sessionMetadata} onSessionAction={sessionAction}
        onConfirmDelete={(target) => void requestSessionDelete(target)}
        isPinned={(id) => !!sessionMetadata[id]?.pinned || (mode === "code" && !!isNavCodeSessionStarred(id))} />}
      {side === 0 && <CoreSwitchTransition state={coreSwitch} />}
      {shownActionDialog.value?.kind === "share" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("share")}
        title={t("Share this conversation?")} body={t("Anyone with the link can read it on {core}’s public share page until you stop sharing.", { core: coreName(boot?.core) })}
        confirmLabel={t("Share conversation")} onClose={() => setActionDialog(null)} onConfirm={() => sessionAction("share", shownActionDialog.value.target, { confirmed: true })} />}
      {/* w13-close-cowork-sidebar (chatui-sidebar-star-02): the Chat title menu's Delete, shared-16 hm kind "chat" (mm.chat). */}
      {shownActionDialog.value?.kind === "delete-chat" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("delete-chat")}
        {...(() => { const copy = chatDeleteConfirmCopy(); return { title: t(copy.title), body: t(copy.body), confirmLabel: t(copy.confirmLabel), danger: true }; })()}
        onClose={() => setActionDialog(null)} onConfirm={() => sessionAction("delete", shownActionDialog.value.target)} />}
      {shownActionDialog.value?.kind === "move-changes" && <MoveChangesDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("move-changes")}
        changes={shownActionDialog.value.changes} folder={shownActionDialog.value.folder} onClose={() => setActionDialog(null)} onChoose={(moveChanges) => shownActionDialog.value.run(moveChanges)} />}
      {shownActionDialog.value?.kind === "goal-replace" && <SourceConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("goal-replace")}
        title={t("Replace goal?")} body={t("The current goal “{current}” isn’t finished. Replace it with “{objective}” and start that now?", { current: shownActionDialog.value.current.length > 200 ? `${shownActionDialog.value.current.slice(0, 200)}…` : shownActionDialog.value.current, objective: shownActionDialog.value.objective.length > 200 ? `${shownActionDialog.value.objective.slice(0, 200)}…` : shownActionDialog.value.objective })}
        confirmLabel={t("Replace goal")} onClose={() => setActionDialog(null)} onConfirm={() => shownActionDialog.value.run()} />}
      {/* W14-code r2 fr2-01: shared-20 BA, the nested sessions question (askNestedSessions from sessionAction). */}
      {side === 0 && <SourceNestedSessionsConfirm />}
      {/* W14-code r2 fr2-02: shared-16 G_, the split draft's Discard draft? question (closeSplitSide). One per window. */}
      {side === 0 && <SourceDiscardDraftDialog />}
      {shownWorktreeConfirm.value && worktreeConfirmVariant(shownWorktreeConfirm.value) === "sessions" && <SidebarBulkWorktreeConfirm key={`worktree-${shownWorktreeConfirm.key}`} open={shownWorktreeConfirm.open} onExited={shownWorktreeConfirm.onExited}
        sessions={shownWorktreeConfirm.value.sessions} more={worktreeQueue.slice(1).some((entry) => entry.status?.changes > 0)} guardSince={worktreeQueueAdvanced.current} openedAt={shownWorktreeConfirm.value.openedAt}
        onClose={() => settleWorktreeConfirm(shownWorktreeConfirm.value, false)} onConfirm={() => settleWorktreeConfirm(shownWorktreeConfirm.value, true)} />}
      {shownWorktreeConfirm.value && worktreeConfirmVariant(shownWorktreeConfirm.value) === "changes" && <SourceWorktreeDirtyDialog key={`worktree-${shownWorktreeConfirm.key}`} open={shownWorktreeConfirm.open} onExited={shownWorktreeConfirm.onExited}
        action={shownWorktreeConfirm.value.action} status={shownWorktreeConfirm.value.status}
        more={worktreeQueue.slice(1).some((entry) => entry.status?.changes > 0)} guardSince={worktreeQueueAdvanced.current} openedAt={shownWorktreeConfirm.value.openedAt}
        onClose={() => settleWorktreeConfirm(shownWorktreeConfirm.value, false)} onConfirm={() => settleWorktreeConfirm(shownWorktreeConfirm.value, true)} />}
      {shownActionDialog.value?.kind === "help" && <SlashHelp key={`action-${shownActionDialog.key}`} {...actionDialogProps("help")} onClose={()=>setActionDialog(null)}
        commands={matchCommands("", commandContext)} coreLabel={commandContext.coreName} docsUrl={runningCore ? coreForEngine(typeof runningCore === "string" ? runningCore : runningCore.engine).homepage ?? null : null}
        onShortcuts={() => setActionDialog({ kind: "shortcuts" })} onSettings={(page) => setSettings(page)} onWhatsNew={() => setWhatsNew(true)}
        onOpenLink={(url) => call("external", { url }).catch(actionFailed("open-link"))}/>}
      {shownActionDialog.value?.kind === "codex-feedback" && <CodexFeedbackDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("codex-feedback")} rpc={rpc} onOpenLink={(url) => call("external", { url }).catch(actionFailed("open-link"))}
        threadId={shownActionDialog.value.threadId} initialNote={shownActionDialog.value.note} onClose={() => setActionDialog(null)}
        {...(shownActionDialog.value.core ? { coreLabel: shownActionDialog.value.core, logsSupported: false } : {})} />}
      {shownActionDialog.value?.kind === "resume" && <SourceResumeDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("resume")} desktopCall={call} fullText={coreSupports(boot?.core, "threadSearch")}
        cwd={workdir || cwd || ""} initialQuery={shownActionDialog.value.query} onClose={() => setActionDialog(null)}
        onOpened={async (id) => { setActionDialog(null); await refreshSession(id); navigate(id); }} />}
      {shownActionDialog.value?.kind === "claude-import" && <ClaudeImportDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("claude-import")} desktopCall={call}
        cwds={[workdir || cwd].filter(Boolean)} onDone={() => { void customizeStore?.loadSkills?.({ cwd: workdir || cwd, force: true }); void customizeStore?.loadMcp?.({ cwd: workdir || cwd, threadId: current ?? null, force: true }); }} onClose={() => setActionDialog(null)} />}
      {shownActionDialog.value?.kind === "import-history" && <ImportHistoryDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("import-history")} desktopCall={call}
        coreLabel={coreName(boot?.core)} sessionMetadata={sessionMetadata} onImported={importDone}
        onOpenThread={async (id) => { setActionDialog(null); await refreshSession(id); navigate(id); }}
        onImportSettings={commandContext.claudeImport ? () => setActionDialog({ kind: "claude-import" }) : null} onClose={() => setActionDialog(null)} />}
      {shownActionDialog.value?.kind === "feedback-share" && <FeedbackShareDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("feedback-share")} text={shownActionDialog.value.text}
        onConfirm={async () => { const run = shownActionDialog.value.run; setActionDialog(null); await run(); }} onClose={() => setActionDialog(null)} />}
      {shownActionDialog.value?.kind === "rewind" && <RewindPicker key={`action-${shownActionDialog.key}`} {...actionDialogProps("rewind")} turns={shownActionDialog.value.turns}
        onSelect={(turn) => { const picker = shownActionDialog.value; setActionDialog(null); requestRewind(picker.threadId, turn.id, turn.text, picker.rows); }} onClose={()=>setActionDialog(null)}/>}
      {shownActionDialog.value?.kind === "rewind-confirm" && <RewindConfirmDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("rewind-confirm")} targetText={shownActionDialog.value.text}
        preview={shownActionDialog.value.preview} restoreItems={rewindRestoreItems({ codeOnly: shownActionDialog.value.codeOnly, resend: shownActionDialog.value.resend })}
        files={shownActionDialog.value.files ?? null} resend={!!shownActionDialog.value.resend} noUndo={!!shownActionDialog.value.noUndo} codeOff={shownActionDialog.value.codeOff ?? null}
        restoreNote={shownActionDialog.value.restoreNote ?? null} tried={shownActionDialog.value.tried ?? "both"} sideChatNotice={shownActionDialog.value.sideChatNotice ?? null}
        initialChoice={shownActionDialog.value.initialChoice ?? "both"} onConfirm={(choice) => confirmRewind(shownActionDialog.value, choice)} onClose={()=>setActionDialog(null)}/>}
      {shownActionDialog.value?.kind === "review" && <ReviewDialog key={`action-${shownActionDialog.key}`} {...actionDialogProps("review")} initialInstructions={shownActionDialog.value.instructions} workspaceInfo={workspaceInfo} core={boot?.core} permission={effectivePermission}
        onClose={() => setActionDialog(null)} onSubmit={async target => { const dialog = actionDialog; await performOperation("review", {target}); setActionDialog(value => value === dialog ? null : value); }} />}
      {shownWhatsNew.value && <LocalReleaseNotes key={`whats-new-${shownWhatsNew.key}`} open={shownWhatsNew.open} onExited={shownWhatsNew.onExited} onClose={() => setWhatsNew(false)} />}
      {languagePicker && <SourceLanguagePicker open onClose={() => setLanguagePicker(false)} onSave={updatePreferences} />}
      {/* G9 (E63 chatfn-branches-09): a Chat conversation mounts ca2ef848d T1 (`lc`), not the Code card below. Branch to new chat
          pushes `/new?q=…`: a new chat with that prompt in its composer (c5e8ef052 fills, it does not send). Split view: only the
          focused pane's panel is offered (T1 is `fixed bottom-4 end-4`, one per window; ⌘; and View › Side Chat act on that pane);
          an unfocused pane's T1 stays mounted but renders nothing (p1 enabled false), so its answer keeps streaming. */}
      {mode === "chat" && current && !PANE_WINDOW && section === "new" && !settings && <SourceChatSideChat conversationId={current} rpc={rpc}
        enabled={!!commandContext.sideQuestions && splitActive} inheritedMessageCount={chatSideChatInheritedCount(items)}
        onBranch={text => { navigate(null, { surface: "chat" }); setTimeout(() => setDraft(text), 0); }} />}
      {current && !PANE_WINDOW && mode !== "chat" && <SourceSideChat threadId={current} open={sideChat.open && !sideChatPoppedOut && (!btwEligible || sideChat.legacy)} rpc={rpc}
        assistantName={coreName(boot?.core)} searchFiles={searchSideMentionFiles} mentionActions={mentionActions} cwd={workdir} onOpenFileRef={openFileRef}
        pending={sideChatPoppedOut ? null : sideChat.pending} onPendingTaken={() => setSideChat(value => ({ ...value, pending: null }))}
        // B27 (cccc2cf0a AT H → openPopout {type: "side-chat", initialBounds}): the conversation moves into its own window.
        // Not from a session popout: AT w gates onDetach on !xn() (shared-frame Wa: rendered outside the main window).
        onPopOut={api && boot?.connected && !SESSION_POPOUT ? popOutSideChat : null}
        onClose={closeSideChat} />}
      {workflowLaunch&&<WorkflowLaunch initial={workflowLaunch} onClose={()=>setWorkflowLaunch(null)} onPick={()=>call('workflow-pick')} onStart={async options=>{const run=await call('workflow-start',{...options,threadId:workflowLaunch.threadId,model:workflowLaunch.model,effort:workflowLaunch.effort,cwd:workflowLaunch.cwd,permission:workflowLaunch.permission,mode:workflowLaunch.mode,after:workflowLaunch.after});setWorkflowRuns(old=>mergeWorkflow(old,run));if(currentRef.current===run.threadId)openWorkflow(run.id);}}/>}
      {onboarding && <SourceOnboarding key={onboarding} startAt={onboarding} desktopCall={call} onDone={finishOnboarding} onSkip={skipOnboarding} onCoreChosen={chooseOnboardingCore}
        signIn={signInCore?.login ? { core: signInCore, auth: boot?.auth, account: boot?.account?.account ?? null, connected: !!boot?.connected,
          onLogin: (type, extra) => call("login", { type, ...extra }), onAccountAction: p => call("account-auth", p), onOpenExternal: url => call("external", { url }).catch(() => {}),
          // Codex through a relay: setup ends and Settings › Models opens at the Codex endpoint (codexProvider), with
          // Custom endpoint chosen and the Base URL field focused (requestCodexCustomEndpoint).
          ...(coreSupports(boot?.core, "codexProvider") ? { onCustomEndpoint: () => { requestCodexCustomEndpoint(); skipOnboarding(); setSettings("models#codex-provider"); } } : {}) } : null}
        onOpenExternal={url => call("external", { url }).catch(() => {})} />}
      {/* R3b-settings cov0-04 (2.42304.0 shared-23 O6 → cf615570b DesktopLowDiskToast): once per main window, after boot. */}
      {side === 0 && !NO_SIDEBAR && <DesktopLowDiskToastMount ready={!!boot} toasts={toasts} onManageStorage={() => { setMenu(null); setSettings("general#open-storage"); }} />}
      {<SourceSettings open={!!settings} config={{...boot?.config,...localPreferences,theme,displayName,fastMode:fastEnabled,speed}} model={model} effort={effort} permission={permission}
        boot={boot} busy={running || sending || actionPending}
        coreBusy={hasLiveWork(state) || sending || actionPending} onSave={updatePreferences} onClose={()=>setSettings(false)}
        initialSection={typeof settings === "string" ? settings : undefined} surface={mode} readUsage={readAccountUsageDetails} initialUsage={initialUsageSnapshot} usageActions={usageActions} desktopCall={call}
        onQuickSetup={() => { setSettings(false); setOnboarding("connect"); }}
        customize={customize}
        onFolder={async()=>{const dir=await call("folder");if(dir){setBoot(b=>({...b,config:{...b.config,cwd:dir}}));setCwd(dir);navigate(null);}}}
        onReconnect={reconnect} onSwitchCore={switchCore} onLogin={(type, extra) => call("login", { type, ...extra })} onAccountAction={p=>call("account-auth",p)} onRefreshAccount={()=>call("account-auth",{operation:"refresh"})}
        onReveal={target=>call("reveal-settings",{target})} />}
      {/* B29 nY: a worktree start without a working git (send() catch) says why and offers the download. */}
      {shownGitDialog.value && <SourceGitRequiredDialog key={`git-${shownGitDialog.key}`} failure={shownGitDialog.value} open={shownGitDialog.open} onExited={shownGitDialog.onExited}
        platform={/Win/i.test(navigator.platform) ? "win32" : /Linux/i.test(navigator.platform) ? "linux" : "darwin"}
        onDownload={(url) => call("external", { url }).catch(actionFailed("open-link"))} onClose={() => setGitDialog(null)}
        // KJ (dM 'error_fix'): a tab of this side's terminal pane in the folder with the install command typed, not run.
        onOpenTerminal={terminalAvailable ? async (command) => {
          const sessionId = currentRef.current ?? null, homeWorkspace = sessionId ? null : workdir, owner = ownerKeyOf(sessionId, homeWorkspace);
          await terminalStore().load(owner, sessionId, homeWorkspace).catch(() => null);
          const info = await terminalStore().create(owner, sessionId, homeWorkspace, {}, { cwd: workdir });
          openPaneTile("terminal");
          terminalStore().input(info.id, command);
          setTerminalFocus(nextTerminalFocusRequest());
          return true;
        } : undefined} />}
      {/* shared-19 FK/IK + BK: one "Delete session?" confirm that checks the session's worktree on Delete and turns into
          the uncommitted-changes copy and file list in place (source-worktree-dispose-dialog.jsx). */}
      {shownConfirmDelete.value && <SourceSessionDeleteDialog key={`confirm-delete-${shownConfirmDelete.key}`} open={shownConfirmDelete.open} onExited={shownConfirmDelete.onExited}
        {...deleteConfirmCopy([shownConfirmDelete.value])} onClose={() => setConfirmDelete(null)}
        showChecking={!!sessionMetadata[shownConfirmDelete.value.id]?.originCwd}
        probe={() => nestedFamilyProbes.current.get(shownConfirmDelete.value.id)?.statusFor(shownConfirmDelete.value.id) ?? call("worktree-status", { threadId: shownConfirmDelete.value.id })}
        onDelete={({ probe }) => sessionAction("delete", shownConfirmDelete.value, { worktreeChecked: true, worktree: probe?.worktree ?? null,
          ...(deleteNestedAnswer.current?.id === shownConfirmDelete.value.id && { nestedAnswer: deleteNestedAnswer.current.answer }) })} />}
      {/* shared-16 Jd (5027-5120): the shared Dialog at size sm with a header and no close button (showClose false),
          a form whose field is labelled 'Rename session' (initial focus; its first focus selects the whole name), and a
          footer with Cancel and Save (disabled while the name is blank). Escape and the backdrop dismiss it. */}
      {shownRename.value && renameShown && (
        <SourceDialog key={`rename-${shownRename.key}`} open={shownRename.open} onExited={shownRename.onExited} size="sm" title={t("Rename session")}
          showClose={false} initialFocusRef={renameInput} onClose={() => setRename(null)} className="rename-session-dialog">
          {/* W14-code r3 css3-dialog-text-fields: shared-16 `u("form", { className: "grid gap-2", onSubmit: M, children: [F, I, V] })`,
              F = `a(L, { "data-testid": "name-session", ref: y, "aria-label": O, defaultValue: d, onChange: P, onFocus: E })` with
              L = shared-frame vs (TextInput: cds-input, bg-fill-field, shadow-field-ring, hover shadow-field-hover). */}
          <form className="rename-session-form grid gap-2" onSubmit={(e) => { e.preventDefault(); submitRenameDialog(); }}>
            <CdsTextInput
              ref={renameInput}
              data-testid="name-session"
              aria-label={t("Rename session")}
              value={renameShown.name}
              onChange={(e) => setRename((current) => current && { ...current, name: e.target.value })}
              onFocus={(e) => { if (!renameSelected.current) { renameSelected.current = true; e.target.select(); } }}
            />
            <SourceDialogFooter>
              <CdsButton onClick={() => setRename(null)}>{t("Cancel")}</CdsButton>
              <CdsButton type="submit" variant="primary" data-testid="name-session-submit" disabled={!renameSubmittable(renameShown.name)}>{t("Save")}</CdsButton>
            </SourceDialogFooter>
          </form>
        </SourceDialog>
      )}
      {/* 'Sign in to Claude again' (claude-signin-model.mjs): Try again resends the failed turn while its session is open. */}
      {shownClaudeSignIn.value && <SourceClaudeSignInDialog key={`claude-signin-${shownClaudeSignIn.key}`} open={shownClaudeSignIn.open} onExited={shownClaudeSignIn.onExited}
        prompt={shownClaudeSignIn.value} auth={boot?.auth} connected={!!boot?.connected}
        onSignIn={() => call("login", { type: "chatgpt", codeDesktop: { provider: CLAUDE_PROVIDER } })}
        onAccountAction={(payload) => call("account-auth", payload)}
        onRetry={shownClaudeSignIn.value.turnId && shownClaudeSignIn.value.threadId === current ? () => retryFailedTurn(shownClaudeSignIn.value.turnId) : undefined}
        onOpenSettings={() => setSettings("account#account")} onClose={closeClaudeSignIn} />}
    </HostFrameRoot>
  );
}
// Popped-out pane window (?popout=<sessionId>&pane=<kind>&cwd=<dir>): the same
// pane component over the same scoped IPC; approvals/events stay with the
// primary window. Plan data is pushed by the primary through popout-sync.
function PopoutApp({ sessionId, pane, cwd }) {
  // U-1: c5638815a bt's pane window is a plain div.epitaxy-root…epitaxy-pane-window under the window root, no density of
  // its own; its main.epitaxy-root reads the window root's resolved density (shared-frame Ja) as App's does.
  const windowDensity = useCdsDensity();
  const [connected, setConnected] = useState(null);
  const [error, setErrorText] = useState("");
  const setError = useCallback((value) => setErrorText(typeof value === "string" ? cleanErrorReason(value) : value), []);
  const [plan, setPlan] = useState(null);
  const [gitStatus, setGitStatus] = useState(null);
  const [gitDiff, setGitDiff] = useState(null);
  const [sessionDiff, setSessionDiff] = useState(null);
  const [gitError, setGitError] = useState("");
  const [gitDismissedKey, setGitKey] = useState(0);
  // The saved appearance (main.cjs popout-state, then every config-updated emitConfig also sends this window).
  const [appearanceConfig, setAppearanceConfig] = useState(null);
  // eE: the header pin toggles setPopoutAlwaysOnTop for this window; main answers with the stored value. popout-state
  // seeds it, so a pinned window restored at launch shows the pin pressed (shared-18 mx/hx).
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  useEffect(() => {
    let live = true;
    call("popout-state").then((state) => {
      if (!live || !state) return;
      // config-updated carries the whole shared config, so one that arrived first is newer than this read.
      if (state.config && typeof state.config === "object") setAppearanceConfig((value) => value ?? state.config);
      if (typeof state.alwaysOnTop === "boolean") setAlwaysOnTop(state.alwaysOnTop);
    }).catch(() => {});
    call("init").then((boot) => {
      if (!live) return;
      setConnected(!!boot?.connected);
      if (boot?.error) setError(boot.error);
    }).catch((reason) => { if (live) { setConnected(false); setError(reason.message); } });
    const unsubscribe = api?.onEvent((event) => {
      // Replaced, not merged: a reset custom theme is a key the saved config no longer has (preferences.mjs deletes it).
      if (event.kind === "config-updated" && event.config && typeof event.config === "object") setAppearanceConfig(event.config);
      if (event.kind === "popout-data" && event.pane === "plan") {
        setPlan(event.data ?? null);
        // The comments the main window holds for this session (it sends them with the plan's Revise).
        if (Array.isArray(event.comments)) planCommentsStore.replace(sessionId, event.comments);
      }
      if (event.kind === "popout-data" && event.pane === "changes") setSessionDiff(typeof event.data?.diff === "string" && event.data.diff ? event.data.diff : null);
      if (event.kind === "popout-refresh") setGitKey((value) => value + 1);
    });
    return () => { live = false; unsubscribe?.(); };
  }, []);
  // The window's own refresh of the repository state, as the main window's (focus, a 10s poll while it is shown): no
  // event from main announces the agent's edits. An unchanged status keeps its object, so only a change (counts or a
  // file's stamp) re-reads the diff below.
  const [gitPoll, setGitPoll] = useState(0), gitReadKey = useRef(null);
  useEffect(() => {
    if (pane !== "changes") return undefined;
    const refresh = () => setGitPoll((value) => value + 1);
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || (typeof document.hasFocus === "function" && !document.hasFocus())) return;
      refresh();
    }, GIT_STATUS_RESPONDING_INTERVAL);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [pane]);
  useEffect(() => {
    if (pane !== "changes" || !cwd) return undefined;
    let live = true;
    // A Refresh (or the first read) always takes the fresh object, which re-reads the diff as before.
    const key = JSON.stringify([cwd, sessionId, gitDismissedKey]), polled = gitReadKey.current === key;
    gitReadKey.current = key;
    call("workspace-git-status", { cwd, sessionId })
      .then((status) => {
        if (!live) return;
        setGitStatus((previous) => polled && sameGitStatus(previous, status) ? previous : status);
      })
      .catch((reason) => { if (live) setGitError(t("Could not read repository changes: {reason}", { reason: reason.message })); });
    return () => { live = false; };
  }, [pane, cwd, sessionId, gitDismissedKey, gitPoll]);
  // F12: the popped-out Changes pane has its own zm diff scope (default "All changes vs {base}").
  const popoutScope = useDiffScope({ call, cwd, sessionId, status: gitStatus, active: pane === "changes", refreshKey: gitDismissedKey });
  const popoutScopeKey = JSON.stringify([popoutScope.param ?? null, popoutScope.base ?? null]);
  // B15: as the main pane, the previous scope's comparison stays (dimmed) while the new scope loads.
  const [popoutLoadedScope, setPopoutLoadedScope] = useState(null);
  useEffect(() => {
    if (pane !== "changes" || !cwd || !gitStatus?.isRepo) return undefined;
    let live = true;
    const loaded = { key: popoutScopeKey, param: popoutScope.param };
    call("workspace-git-diff", { cwd, sessionId, completeContext: true, scope: popoutScope.param, ...(popoutScope.base ? { base: popoutScope.base } : {}),
      ...(lazyDiffScope(popoutScope.param) ? INLINE_PATCH_BUDGET : {}) })
      .then((diff) => { if (live) { setGitDiff(diff); setPopoutLoadedScope(loaded); } })
      .catch((reason) => { if (live) setGitError(t("Could not read repository changes: {reason}", { reason: reason.message })); });
    return () => { live = false; };
    // gitStatus is a fresh object per status read (popout-refresh / Refresh), which re-reads the diff as before.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane, cwd, sessionId, gitStatus, popoutScopeKey]);
  const popoutDiff = carriedOverDiff(gitDiff, popoutLoadedScope, popoutScopeKey);
  // The pane window has no preference state of its own: main sets
  // nativeTheme.themeSource from the saved theme, so this window's
  // prefers-color-scheme is the app's resolved mode and follows every change.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => { writeThemeMode(document, resolveThemeMode("system", media.matches)); };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // GL2 (cd377abb5 Yn: a popout mirrors the opener's html attributes and code-theme/diff properties): this window is
  // its own renderer, so it writes the same appearance from the same saved preferences as App does: interface and code
  // fonts, code themes, Reduce motion, transcript size/width, and the custom theme.
  const [popoutFontRevision, setPopoutFontRevision] = useState(0);
  useEffect(() => {
    const onStorage = (event) => {
      if (!event?.key || event.key === PERSISTED_INTERFACE_FONT_KEY || event.key === CHAT_FONT_STORAGE_KEY) setPopoutFontRevision((n) => n + 1);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const rawAppearance = appearancePreferences(appearanceConfig ?? {});
  const appearance = { ...rawAppearance, interfaceFont: resolveInterfaceFont(rawAppearance.interfaceFont, tileStorage) };
  useEffect(() => {
    if (!appearanceConfig) return;
    applyAppearanceRoot(document.documentElement, appearance, { setThemes: setCodeThemes, colors: codeThemeColors, storage: tileStorage });
    window.dispatchEvent(new Event("local-motion-change"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appearanceConfig !== null, JSON.stringify(appearance), popoutFontRevision]);
  useEffect(() => { if (appearanceConfig) applyCustomTheme(document, appearanceConfig); }, [JSON.stringify(appearanceConfig?.customTheme ?? null), appearanceConfig !== null]);
  // D1: 'Add to prompt' in this window (a changed-line comment, plan comments) has no composer here; main relays it to
  // the main window showing this session (popout-add-to-prompt). Taking the event tells the pane the comment landed.
  useEffect(() => {
    const relay = (event) => {
      const text = typeof event?.detail?.text === "string" ? event.detail.text.trim() : "";
      if (!text || event.defaultPrevented) return;
      event.preventDefault();
      call("popout-add-to-prompt", { text }).catch((reason) => setError(reason.message));
    };
    window.addEventListener(ADD_TO_PROMPT_EVENT, relay);
    return () => window.removeEventListener(ADD_TO_PROMPT_EVENT, relay);
  }, [setError]);
  // A plan comment made here goes to the main window showing this session (main.cjs popout-plan-comments), where the plan
  // card sends it with Revise and a docked Plan pane shows it; the main window mirrors its list back (popout-data).
  useEffect(() => {
    if (pane !== "plan") return undefined;
    return planCommentsStore.relayTo(({ threadId, ...change }) => {
      if (threadId === sessionId) call("popout-plan-comments", { change }).catch((reason) => setError(reason.message));
    });
  }, [pane, sessionId, setError]);
  const dock = () => { if (guardFileEdits(dock, { sessionId })) return; return call("popout-dock", { sessionId, pane }).catch((reason) => setError(reason.message)); };
  const toggleAlwaysOnTop = () => call("popout-always-on-top", { value: !alwaysOnTop })
    .then((value) => setAlwaysOnTop(value === true)).catch((reason) => setError(reason.message));
  useEffect(() => { document.title = `${PANE_NAMES[pane] ?? t("Pane")} — OpenClaude Desktop`; }, [pane]);
  // W14-code r4 r4pa-c03 (cd377abb5 lr): this Files / Changes / Plan window's popout props (macOS; the window has no zoom
  // state of its own, so --df-popout-zoom-out stays 1).
  const popoutFrame = popoutFrameProps({ trafficLights: isMacPlatform() });
  return (
    // W14-code r4 r4pa-c03 (E90 / E95, GUI check): c3af3d0ed S `div.dframe-root` with cd377abb5 lr's containerProps
    // around c5638815a Ct's `epitaxy-pane-window`; the pane fills the window and its header clears the traffic lights
    // (PaneWindowContext → data-top-left + drag strip). The switch closed, the old 36px band and 8px inset stay.
    <div className={"popout-root" + (popoutFrame ? " dframe-root" : "")} data-popout-pane={pane} data-popout-session={sessionId} data-connected={connected}
      data-popout={popoutFrame?.["data-popout"]} style={popoutFrame?.style}>
      <PaneWindowContext.Provider value={!!popoutFrame}>
      <main className={"workspace epitaxy-root cds-root popout-workspace" + (popoutFrame ? " epitaxy-pane-window" : "")} data-density={windowDensity} data-font={cdsFontFor(appearance)} data-platform="desktop">
        {error && <p className="source-panel-error popout-error" role="alert">{error}</p>}
        <div data-pane-root="" className="popout-tile source-side-tile">
          <FilePanel
            cwd={cwd}
            sessionId={sessionId}
            searchPane="main"
            tab={pane}
            diffNoRepo={gitStatus?.isRepo === false}
            plan={plan?.plan ?? null}
            planDocument={plan?.document ?? null}
            planCommentsEnabled={plan?.commentsEnabled === true}
            diff={gitStatus?.isRepo ? popoutDiff.diff : sessionDiff}
            diffScope={popoutScope.param}
            diffScopeControl={popoutScope.control}
            diffStale={gitStatus?.isRepo && popoutDiff.carriedOver ? { scope: popoutDiff.scope } : null}
            // B34 View image in the popped-out Changes pane (same IPC as the docked pane, POPOUT_ACTIONS).
            diffFileActions={pane === "changes" && gitStatus?.isRepo ? { root: gitStatus.cwd, fetchImage: ({ path, side }) => call("workspace-git-image",
              { cwd, sessionId, path, side, scope: popoutScope.param, ...(popoutScope.base ? { base: popoutScope.base } : {}) }),
              // R4i-files FI2: the popped-out pane reads a withheld file's patch over the same IPC (POPOUT_ACTIONS).
              ...(lazyDiffScope(popoutScope.param) ? { fetchFilePatch: ({ filePath, previousPath }) => call("workspace-git-file-patch",
                { cwd, sessionId, path: filePath, ...(previousPath ? { previousPath } : {}), scope: popoutScope.param, ...(popoutScope.base ? { base: popoutScope.base } : {}) }) } : {}) } : null}
            diffCommits={pane === "changes" ? popoutScope.commits : null}
            loading={pane === "changes" && !gitError && (gitStatus === null || (gitStatus.isRepo && popoutDiff.diff === null))}
            diffError={gitError}
            onClose={dock}
            onRefresh={() => { setGitError(""); setGitKey((value) => value + 1); }}
            closeIfRestoredGone={false}
            paneControls={({ menuSections, leading }) => <SourcePopoutControls paneName={PANE_NAMES[pane]} menuSections={menuSections} leading={leading} onDock={dock}
              alwaysOnTop={alwaysOnTop} onToggleAlwaysOnTop={toggleAlwaysOnTop} />}
          />
        </div>
      </main>
      </PaneWindowContext.Provider>
    </div>
  );
}
// titlebar relink T1: shared-46 St's experimental `v={theme:u,fizzyLake:_,automaticDelayedBusy:h}` with `_=A()` (A = shared-92
// sv = ib, memoised for the first render; ib keeps its own rb cache, so the parts object is stable). theme (u = St's theme store)
// and automaticDelayedBusy (h = U(), growthbook gate __gb__3526081406, off without a growthbook client) are left unset: the host
// has neither, which is St's unset default.
class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error: error || new Error("Unexpected render error") };
  }
  componentDidCatch(error, info) {
    console.error("[OpenClaude Desktop] Unhandled root render error:", error, info?.componentStack);
    reportRenderError(error, {
      source: "root_error_boundary",
      component: "RootErrorBoundary",
      componentStack: info?.componentStack,
    });
  }
  render() {
    if (!this.state.error) return this.props.children;
    const message = this.state.error?.message || String(this.state.error);
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100vh", padding: 24, gap: 12, fontFamily: "system-ui, -apple-system, sans-serif", color: "var(--cds-text-primary, #1f1f1f)", background: "var(--cds-surface-1, #ffffff)", textAlign: "center" }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{t("Something went wrong")}</div>
        <div style={{ fontSize: 13, opacity: 0.72, maxWidth: 480, wordBreak: "break-word" }}>{message}</div>
        <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 4, padding: "6px 14px", borderRadius: 6, border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer", fontSize: 13 }}>{t("Reload")}</button>
      </div>
    );
  }
}
function installMotionRestController({
  window = globalThis.window,
  document = globalThis.document,
  Element = globalThis.Element,
} = {}) {
  if (!document?.documentElement) return null;
  if (document.__openClaudeMotionRest) {
    document.__openClaudeMotionRest.sync();
    return document.__openClaudeMotionRest;
  }
  const isSpriteStrip = (el) =>
    typeof Element === "function" &&
    el instanceof Element &&
    (el.hasAttribute("data-cds-spark-strip") || el.closest?.('[data-cds="WorkingMark"]') !== null);
  const pausedSprites = new Set();
  const controller = { resting: false, pausedSprites, isSpriteStrip, sync: null };
  const SPRITE_CONTROLLER = Symbol.for("openclaude.motionRestSpriteController");
  if (typeof Element === "function" && typeof Element.prototype?.animate === "function") {
    Element.prototype[SPRITE_CONTROLLER] = controller;
    if (!Element.prototype.animate.__motionRestWrapped) {
      const rawAnimate = Element.prototype.animate;
      const wrappedAnimate = function animate(...args) {
        const anim = rawAnimate.apply(this, args);
        const active = Element.prototype[SPRITE_CONTROLLER];
        if (anim && active?.resting && active.isSpriteStrip(this)) {
          anim.pause?.();
          active.pausedSprites.add(anim);
        }
        return anim;
      };
      Object.defineProperty(wrappedAnimate, "__motionRestWrapped", { value: true });
      Element.prototype.animate = wrappedAnimate;
    }
  }
  const syncWindowHidden = () => {
    document.documentElement.toggleAttribute?.("data-window-hidden", document.visibilityState === "hidden");
  };
  const syncMotionRest = () => {
    syncWindowHidden();
    const resting =
      document.visibilityState === "hidden" ||
      (typeof document.hasFocus === "function" && !document.hasFocus());
    controller.resting = resting;
    document.documentElement.toggleAttribute?.("data-motion-rest", resting);
    if (resting) {
      const animations = document.getAnimations?.() || [];
      for (const anim of animations) {
        if (
          anim &&
          !pausedSprites.has(anim) &&
          anim.playState !== "paused" &&
          anim.playState !== "finished" &&
          anim.playState !== "idle" &&
          isSpriteStrip(anim.effect?.target)
        ) {
          anim.pause?.();
          pausedSprites.add(anim);
        }
      }
    } else if (pausedSprites.size > 0) {
      for (const anim of pausedSprites) {
        if (anim.effect?.target?.isConnected !== false) {
          try { anim.play?.(); } catch { /* disposed animation */ }
        }
      }
      pausedSprites.clear();
    }
  };
  controller.sync = syncMotionRest;
  Object.defineProperty(document, "__openClaudeMotionRest", { value: controller, configurable: true });
  syncMotionRest();
  document.addEventListener?.("visibilitychange", syncMotionRest);
  window?.addEventListener?.("focus", syncMotionRest);
  window?.addEventListener?.("blur", syncMotionRest);
  return controller;
}
if (typeof document !== "undefined" && document.documentElement) {
  installMotionRestController();
}
const cdsWindowExperimental = { fizzyLake: readFizzyLakeParts() };
const popoutQuery = new URLSearchParams(window.location.search);
const popoutSession = popoutQuery.get("popout");
createRoot(document.getElementById("root")).render(
  // Files, Changes and Plan windows run PopoutApp; a pane window (B27: Tasks, Terminal, Side chat) runs App.
  // R4i-graph GR2: every window's CDS controls read the host's labels (the root has no CdsRoot; nested CdsRoots chain to it).
  // w11-sweep-rest: likewise the CDS locale (3.6556.2 frame-shell-chrome Ji passes CdsRoot `locale:r.locale`), which
  // useCdsLocale readers (date fields, meters, transcript rows) and nested CdsRoots read.
  // host-wiring root: those two stay for the 3.6556.2 regions; the 4.16336.0 window root is the official CdsRoot as the
  // main window renders it: index XQ wraps the app in kE (shared-46 St, export o), which renders Ef (shared-frame xo) as
  // `s,{mode:g,font:m,router:c,labels:d,locale:f,pageBackground:C,experimental:v,className:"contents"}` with C =
  // shared-23 FD "surface-1" (frame-shell-chrome tte is the artifact iframe shell's root, not this one). Host values:
  // labels cdsLabels (Rl's (key, defaultMessage, params) contract, unchanged in 4.16336.0 ui); locale getLocale();
  // pageBackground "surface-1" (St's FD: the root inlines --cds-page-bg:var(--cds-surface-1) over the sheet's .cds-root
  // surface-0, as html.cds-root does in style.css); className "contents" (no box of its own). Like St: no direction and
  // no density (Root's density Context defaults to comfortable, what html.cds-root carries). platform "desktop" stays
  // explicit (St passes none and Root reads the UA, /\b(?:Claude(?:Nest|Gov)?|Electron)\//, which Electron matches; the
  // explicit value keeps it equal to html[data-platform] outside Electron too). Left out on purpose: mode (St's mode
  // setting lives in App / PopoutApp state; without the prop Root follows the closest [data-mode], html[data-mode] that
  // theme-command-model writes), font (Root follows html[data-font], shared-frame Ir/Fr: "system" stays, the 3.6556.2
  // "sans" reads as "anthropic", which is shared-92 Ox's answer), router (the host has no in-app router). experimental is
  // cdsWindowExperimental (titlebar relink T1): St's {theme, fizzyLake: sv(), automaticDelayedBusy: U()} with fizzyLake =
  // shared-92 ib (sv), which reads html[data-cds-fizzy-lake] ("color panels type" in index.html, as in ion-dist/index.html);
  // theme and automaticDelayedBusy stay unset (no theme store; U() is growthbook gate __gb__3526081406, off without a client).
  // Root (shared-frame xo) unions those parts into rr (cr) and, with panels set, resolves its density to comfortable.
  <RootErrorBoundary><CdsLocaleContext.Provider value={getLocale()}><CdsLabelsContext.Provider value={cdsLabels}><CdsCoreRoot className="contents" labels={cdsLabels} locale={getLocale()} pageBackground="surface-1" platform="desktop" experimental={cdsWindowExperimental}><SourceToastProvider><SourceFileEditGuard /><PierreWorkerPoolProvider>{popoutSession && !PANE_WINDOW && PANE_KINDS.includes(popoutQuery.get("pane"))
    ? <PopoutApp sessionId={popoutSession} pane={popoutQuery.get("pane")} cwd={popoutQuery.get("cwd") || ""} />
    : <SessionRailShownScope popout={SESSION_POPOUT}><SourceSplitRoot renderSide={(side, secondary) => <App side={side} initialSession={secondary?.sessionId ?? null} />} /></SessionRailShownScope>}</PierreWorkerPoolProvider></SourceToastProvider></CdsCoreRoot></CdsLabelsContext.Provider></CdsLocaleContext.Provider></RootErrorBoundary>,
);
