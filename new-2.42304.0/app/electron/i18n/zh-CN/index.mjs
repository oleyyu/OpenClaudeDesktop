// Simplified Chinese. One file per UI area (merged here) so areas can be
// translated independently; keys are the exact English source strings.
import surfaces from './surfaces.mjs';
import common from './common.mjs';
import app from './app.mjs';
import session from './session.mjs';
import sidebar from './sidebar.mjs';
import customize from './customize.mjs';
import settings from './settings.mjs';
import panes from './panes.mjs';
import models from './models.mjs';
import menus from './menus.mjs';
import windows from './windows.mjs';
import terminal from './terminal.mjs';
import preview from './preview.mjs';
import workflows from './workflows.mjs';
import agentTools from './agent-tools.mjs';
import computerUse from './computer-use.mjs';
import chatImport from './import.mjs';
import cowork from './cowork.mjs';
import artifactsProjects from './artifacts-projects.mjs';
import codePortRoutines from './code-port-routines.mjs';
import codePortNotices from './code-port-notices.mjs';
import codePortDialogs from './code-port-dialogs.mjs';
import quickEntry from './quick-entry.mjs';
import settingsPort from './settings-port.mjs';
import shellPort from './shell-port.mjs';
import chat from './chat.mjs';
import persona from './persona.mjs';
import codeTranscript from './code-transcript.mjs';
import transcriptRest from './transcript-rest.mjs';
import multiCore from './multi-core.mjs';
import dictation from './dictation.mjs';
import claudeSignIn from './claude-signin.mjs';

// common.mjs is merged last: its wording wins where areas disagree.
// Newly synced v0.3 tables are spread first so existing 0.2 translations are never overwritten.
export default Object.freeze({ ...persona, ...codeTranscript, ...transcriptRest, ...multiCore, ...dictation, ...claudeSignIn, ...app, ...session, ...sidebar, ...customize, ...settings, ...panes, ...models, ...menus, ...terminal, ...windows, ...preview, ...workflows, ...agentTools, ...computerUse, ...chatImport, ...cowork, ...artifactsProjects, ...codePortRoutines, ...codePortNotices, ...codePortDialogs, ...quickEntry, ...settingsPort, ...shellPort, ...chat, ...surfaces, ...common });
