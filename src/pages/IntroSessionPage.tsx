import { useMemo } from "react";
import { BeliefWorkSummary } from "../components/BeliefWorkSummary";
import { Chat } from "../components/Chat";
import { CognitiveEvaluationSummary } from "../components/CognitiveEvaluationSummary";
import { DebugSessionContext } from "../components/DebugSessionContext";
import { FirebaseSessionPanel } from "../components/FirebaseSessionPanel";
import { TherapistSummary } from "../components/TherapistSummary";
import { WorkflowStepMenu } from "../components/WorkflowStepMenu";
import { getUiCopy } from "../i18n/ui";
import { useSessionStore } from "../store/sessionStore";
import {
  buildBeliefWorkSummary,
  buildCognitiveEvaluationSummary,
  formatRepairedEmotionPreview,
  hasSummaryRepairChanges,
  repairSessionContextForSummary,
} from "../utils/summary";
import { isBehavioralExperimentReady, isConsolidationReady, isCognitiveEvaluationReady, isDownwardArrowReady, isThoughtRecordReady } from "../workflow/steps";
import { suggestNextProtocols } from "../workflow/protocolRecommendations";

export function IntroSessionPage() {
  const {
    provider,
    uiLanguage,
    sessionId,
    currentWorkflowStep,
    sessionContext,
    messages,
    summaryMarkdown,
    saveVersion,
    history,
    historyIndex,
    replaySourceHistory,
    isBusy,
    error,
    setUiLanguage,
    sendMessage,
    restartThoughtRecord,
    openCognitiveEvaluation,
    openBeliefWork,
    openBehavioralExperiment,
    openDownwardArrow,
    openConsolidation,
    resetSession,
    restoreSession,
    goToPreviousSnapshot,
    goToNextSnapshot,
    goToSnapshot,
    reprocessNextStep,
  } = useSessionStore();
  const copy = getUiCopy(uiLanguage);
  const snapshotItems = history.map((snapshot, index) => ({
    index,
    stage: snapshot.sessionContext.meta.stage,
    messageCount: snapshot.sessionContext.meta.messageCount,
    hasSummary: snapshot.summaryMarkdown.trim().length > 0,
  }));
  const repairedContext = useMemo(() => repairSessionContextForSummary(sessionContext), [sessionContext]);
  const repairApplied = useMemo(() => hasSummaryRepairChanges(sessionContext, repairedContext), [sessionContext, repairedContext]);
  const repairPreview = useMemo(() => formatRepairedEmotionPreview(sessionContext, uiLanguage), [sessionContext, uiLanguage]);
  const cognitiveEvaluationSummary = useMemo(() => buildCognitiveEvaluationSummary(sessionContext, uiLanguage), [sessionContext, uiLanguage]);
  const beliefWorkSummary = useMemo(() => buildBeliefWorkSummary(sessionContext, uiLanguage), [sessionContext, uiLanguage]);
  const thoughtRecordReady = isThoughtRecordReady(sessionContext);
  const cognitiveEvaluationReady = isCognitiveEvaluationReady(sessionContext);
  const behavioralExperimentReady = isBehavioralExperimentReady(sessionContext);
  const downwardArrowReady = isDownwardArrowReady(sessionContext);
  const consolidationReady = isConsolidationReady(sessionContext);
  const recommendations = useMemo(
    () => suggestNextProtocols(sessionContext),
    [sessionContext],
  );

  return (
    <main className="app-shell">
      <Chat
        provider={provider}
        uiLanguage={uiLanguage}
        currentWorkflowStep={currentWorkflowStep}
        sessionContext={sessionContext}
        messages={messages}
        isBusy={isBusy}
        error={error}
        onLanguageChange={setUiLanguage}
        onSendMessage={sendMessage}
        onReset={resetSession}
      />
      <aside className="side-column">
        <WorkflowStepMenu
          language={uiLanguage}
          currentStep={currentWorkflowStep}
          thoughtRecordReady={thoughtRecordReady}
          cognitiveEvaluationReady={cognitiveEvaluationReady}
          behavioralExperimentReady={behavioralExperimentReady}
          downwardArrowReady={downwardArrowReady}
          consolidationReady={consolidationReady}
          recommendations={recommendations}
          onRestartThoughtRecord={restartThoughtRecord}
          onOpenCognitiveEvaluation={openCognitiveEvaluation}
          onOpenBeliefWork={openBeliefWork}
          onOpenBehavioralExperiment={openBehavioralExperiment}
          onOpenDownwardArrow={openDownwardArrow}
          onOpenConsolidation={openConsolidation}
        />
        <section className="panel side-section">
          <h3>{copy.sessionStatus}</h3>
          <div className="meta-list">
            <div>{copy.clientMessages}: {sessionContext.meta.messageCount}</div>
            <div>
              {copy.completedStages}:{" "}
              {sessionContext.meta.completedStages.length > 0
                ? sessionContext.meta.completedStages.join(", ")
                : copy.noneYet}
            </div>
            <div>
              {copy.unclearPoints}:{" "}
              {sessionContext.unclearPoints.length > 0
                ? sessionContext.unclearPoints.join("; ")
                : copy.none}
            </div>
          </div>
        </section>
        <TherapistSummary
          language={uiLanguage}
          summary={summaryMarkdown}
          repairPreview={repairPreview}
          repairApplied={repairApplied}
          sessionContext={sessionContext}
        />
        <CognitiveEvaluationSummary
          language={uiLanguage}
          summary={cognitiveEvaluationSummary}
          sessionContext={sessionContext}
        />
        <BeliefWorkSummary
          language={uiLanguage}
          summary={beliefWorkSummary}
          sessionContext={sessionContext}
        />
        <FirebaseSessionPanel
          provider={provider}
          language={uiLanguage}
          sessionId={sessionId}
          currentWorkflowStep={currentWorkflowStep}
          sessionContext={sessionContext}
          messages={messages}
          summaryMarkdown={summaryMarkdown}
          saveVersion={saveVersion}
          history={history}
          historyIndex={historyIndex}
          isBusy={isBusy}
          onRestoreSession={restoreSession}
        />
        <DebugSessionContext
          language={uiLanguage}
          historyIndex={historyIndex}
          historyLength={history.length}
          sessionContext={sessionContext}
          snapshotItems={snapshotItems}
          onPrevious={goToPreviousSnapshot}
          onNext={goToNextSnapshot}
          onReprocessStep={reprocessNextStep}
          canReprocessStep={historyIndex < ((replaySourceHistory?.length ?? history.length) - 1)}
          onJumpToSnapshot={goToSnapshot}
        />
      </aside>
    </main>
  );
}
