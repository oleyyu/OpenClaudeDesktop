/**
 * ChatGPT sign-in (OpenCode 2.x token sharing) in every folder, not just the home one.
 *
 * OpenCode's ChatGPT plugin (core/src/plugin/provider/chatgpt.ts) runs once per location and only re-reads the
 * credential on Credential.Event.Switched. A location built while it could not see the sign-in keeps treating
 * `openai` as a plain API-key provider until it is built again: its catalog lists every models.dev OpenAI model
 * with prices, and its models lack the plugin's `compatibility.supportsEffortUpdates: false`. A request from that
 * folder still goes out with the ChatGPT token, so a mid-session effort change (Message.effort → Responses
 * `configuration_update` input item) is refused with 400 subscription_sharing_unsupported_capability
 * ("This request uses a feature ChatGPT token sharing doesn't support").
 *
 * Seen 2026-11-27: the home location had the 18 ChatGPT models, the OneDrive and LDBEscaper locations the stale
 * catalog; DELETE /api/debug/location of the stale folder brought the ChatGPT models back at once.
 *
 * So before an `openai` turn the bridge compares the turn's folder with the home location (where it signs in):
 * when home has the ChatGPT mark and the folder does not, the idle folder is reloaded (reloadDirectoryV2) first.
 */
import { pathKey, sameRealHostPath } from '../win-paths.js'

const HOME_TTL_MS = 30_000
// A folder that is still stale right after its reload is not reloaded again for a while.
const RETRY_MS = 5 * 60_000

const findModel = (list, modelID) => (Array.isArray(list) ? list : []).find((entry) => entry?.providerID === 'openai' && entry?.id === modelID)
/** The ChatGPT plugin's mark on an openai model (it sets it only while a ChatGPT sign-in is active there). */
export const chatgptActive = (model) => model?.compatibility?.supportsEffortUpdates === false

export const CHATGPT_LOCATION_V2 = {
  /**
   * @param {string} directory the turn's folder
   * @param {{providerID: string, modelID: string} | null} model the turn's model
   * @returns {Promise<boolean>} whether the folder was reloaded
   */
  async chatgptLocationV2(directory, model) {
    if (!this.v2 || !directory || model?.providerID !== 'openai' || !model.modelID) return false
    const home = this.homeDir()
    if (sameRealHostPath(directory, home)) return false
    const api = await this.v2Api()
    const here = findModel(await api.get('/api/model', { location: directory }), model.modelID)
    if (!here || chatgptActive(here)) return false
    const cached = this.chatgptHomeV2
    let signedIn = cached && Date.now() - cached.at < HOME_TTL_MS && cached.modelID === model.modelID ? cached.signedIn : null
    if (signedIn === null) {
      signedIn = chatgptActive(findModel(await api.get('/api/model', { location: home }), model.modelID))
      this.chatgptHomeV2 = { at: Date.now(), modelID: model.modelID, signedIn }
    }
    if (!signedIn) return false
    const tried = (this.chatgptReloadsV2 ??= new Map())
    const dirKey = pathKey(directory)
    if (Date.now() - (tried.get(dirKey) ?? 0) < RETRY_MS) return false
    tried.set(dirKey, Date.now())
    this.log(`chatgpt: ${directory} lost the ChatGPT sign-in (home has it), reloading the location`)
    return this.reloadDirectoryV2(directory)
  },
}
