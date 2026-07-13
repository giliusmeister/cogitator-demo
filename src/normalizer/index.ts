export {
  looksLikeBodyReaction,
  looksLikeNoBodyReaction,
  extractBodyReactions,
  normalizeBodyReaction,
  normalizeBodyReactions,
} from "./classifiers/bodyClassifier";

export {
  looksLikeBehavior,
} from "./classifiers/behaviorClassifier";

export {
  looksLikeConsequence,
} from "./classifiers/consequenceClassifier";

export {
  hasThoughtMarker,
  looksLikeThought,
  splitThoughtCandidates,
  extractPrimaryThought,
  extractAutomaticThoughts,
  classifyRawThoughtStatement,
  type ThoughtKind,
} from "./classifiers/thoughtClassifier";

export {
  extractAffectiveMatches,
  extractCanonicalEmotions,
  classifyAffectivePhrase,
  type CanonicalAffect,
  type AffectivePhraseKind,
  type AffectiveMatch,
} from "../utils/affectNormalizer";
