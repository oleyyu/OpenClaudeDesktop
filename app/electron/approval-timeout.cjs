// Shared 90-second auto-timeout policy for user questions and approval requests across all cores.
const APPROVAL_TIMEOUT_MS = 90_000;
const APPROVAL_TIMEOUT_MESSAGE =
  "The user did not respond within 90 seconds, so this request was automatically rejected. Decide yourself whether to continue or stop.";

const TIMEOUT_METHODS = new Set([
  "item/tool/requestUserInput",
  "item/commandExecution/requestApproval",
  "item/fileChange/requestApproval",
  "item/permissions/requestApproval",
  "mcpServer/elicitation/request",
]);

function supportsApprovalTimeout(method) {
  return typeof method === "string" && TIMEOUT_METHODS.has(method);
}

function isTimedOutApproval(result) {
  return result?.codeDesktop?.timedOut === true;
}

/**
 * Computes the protocol-safe rejection response for a timed-out request and whether the
 * main process still needs to inform the model via turn/steer (with turn/start fallback
 * only when the turn cannot be steered while still running).
 */
function timeoutResponse(request, { local = false, message = APPROVAL_TIMEOUT_MESSAGE } = {}) {
  const method = request?.method;
  const params = request?.params;
  if (method === "item/commandExecution/requestApproval" || method === "item/fileChange/requestApproval") {
    if (params?.codeDesktop?.declineFeedback === true) {
      return {
        response: { decision: "decline", codeDesktop: { feedback: message, ...(local ? { timedOut: true } : {}) } },
        needsSteer: false,
        message,
      };
    }
    return {
      response: local ? { decision: "decline", codeDesktop: { feedback: message, timedOut: true } } : { decision: "decline" },
      needsSteer: true,
      message,
    };
  }
  if (method === "item/permissions/requestApproval") {
    return {
      response: { permissions: {}, scope: "turn" },
      needsSteer: true,
      message,
    };
  }
  if (method === "mcpServer/elicitation/request") {
    return {
      response: local ? { action: "decline", codeDesktop: { feedback: message, timedOut: true } } : { action: "decline" },
      needsSteer: true,
      message,
    };
  }
  if (method === "item/tool/requestUserInput") {
    const questions = Array.isArray(params?.questions) ? params.questions : [];
    const canFreeTextAll =
      questions.length > 0 &&
      questions.every(
        (question) =>
          typeof question?.id === "string" &&
          question.id &&
          (question.isOther !== false || !Array.isArray(question.options) || question.options.length === 0)
      );
    if (canFreeTextAll) {
      const answers = Object.fromEntries(questions.map((question) => [question.id, { answers: [message] }]));
      return {
        response: local ? { answers, codeDesktop: { timedOut: true, feedback: message } } : { answers },
        needsSteer: false,
        message,
      };
    }
    return {
      response: local ? { answers: {}, codeDesktop: { timedOut: true, feedback: message } } : { answers: {} },
      needsSteer: !local,
      message,
    };
  }
  return null;
}

module.exports = {
  APPROVAL_TIMEOUT_MS,
  APPROVAL_TIMEOUT_MESSAGE,
  TIMEOUT_METHODS,
  supportsApprovalTimeout,
  isTimedOutApproval,
  timeoutResponse,
};
