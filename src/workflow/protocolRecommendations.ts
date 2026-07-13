import {
  getThoughtRecordFromCase,
  listThoughtReviewsFromCase,
  listAdaptiveThoughtsFromCase,
  listBeliefsFromCase,
  listAdaptiveBeliefsFromCase,
  listDownwardArrowsFromCase,
} from "../cbt/caseModelV3Runtime";
import type { SessionContext } from "../cbt/sessionContext";
import type { WorkflowStep } from "./steps";

export interface ProtocolRecommendation {
  protocol: WorkflowStep;
  reason: string;
  priority: number;
  prerequisitesMet: boolean;
}

export function suggestNextProtocols(sessionContext: SessionContext): ProtocolRecommendation[] {
  const episode = getThoughtRecordFromCase(sessionContext);
  const hasThoughtRecord = Boolean(episode.situation && episode.thoughts.length > 0);
  const thoughtReviews = listThoughtReviewsFromCase(sessionContext);
  const adaptiveThoughts = listAdaptiveThoughtsFromCase(sessionContext);
  const hasCognitiveEvaluation = thoughtReviews.length > 0 || adaptiveThoughts.length > 0;
  const beliefs = listBeliefsFromCase(sessionContext);
  const adaptiveBeliefs = listAdaptiveBeliefsFromCase(sessionContext);
  const hasBeliefWork = beliefs.length > 0 || adaptiveBeliefs.length > 0;
  const arrows = listDownwardArrowsFromCase(sessionContext);

  const recommendations: ProtocolRecommendation[] = [];

  // After thought record: cognitive evaluation or observation
  if (hasThoughtRecord && !hasCognitiveEvaluation) {
    const thoughtCount = episode.thoughts.length;

    if (thoughtCount > 0) {
      recommendations.push({
        protocol: "cognitive-evaluation",
        reason: thoughtCount === 1
          ? "Выделена конкретная автоматическая мысль — можно переоценить"
          : `Выделены ${thoughtCount} автоматических мысли — можно оценить каждую`,
        priority: 90,
        prerequisitesMet: true,
      });
    }

    if (!hasThoughtRecord && episode.emotions.length > 0) {
      recommendations.push({
        protocol: "thought-record",
        reason: "Собрать ещё один эпизод для более полной картины",
        priority: 60,
        prerequisitesMet: true,
      });
    }
  }

  // After cognitive evaluation: downward arrow or behavioral experiment
  if (hasCognitiveEvaluation) {
    if (beliefs.length === 0 && arrows.length === 0) {
      recommendations.push({
        protocol: "belief-work",
        reason: "В нескольких эпизодах повторяется тема — можно исследовать глубинное убеждение",
        priority: 80,
        prerequisitesMet: true,
      });
    }

    if (adaptiveThoughts.length > 0) {
      const hasTestableThought = adaptiveThoughts.some(
        (t) => t.text && !t.text.includes("гипотеза"),
      );
      if (hasTestableThought) {
        recommendations.push({
          protocol: "thought-record",
          reason: "Собрать новый эпизод для проверки адаптивной мысли на практике",
          priority: 70,
          prerequisitesMet: true,
        });
      }
    }
  }

  // After belief work: behavioral experiment
  if (hasBeliefWork) {
    const hasCoreBelief = beliefs.some(
      (b) => b.type === "core" || (b.confidence0to100 !== undefined && b.confidence0to100 < 40),
    );
    if (hasCoreBelief) {
      recommendations.push({
        protocol: "thought-record",
        reason: "Наблюдать за ситуациями, где активируется глубинное убеждение",
        priority: 75,
        prerequisitesMet: true,
      });
    }
  }

  // Always allow thought record restart
  if (hasThoughtRecord && recommendations.every((r) => r.protocol !== "thought-record")) {
    recommendations.push({
      protocol: "thought-record",
      reason: "Собрать новый эпизод или обновить существующий",
      priority: 40,
      prerequisitesMet: true,
    });
  }

  // Sort by priority descending
  return recommendations.sort((a, b) => b.priority - a.priority);
}
