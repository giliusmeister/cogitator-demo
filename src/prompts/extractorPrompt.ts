export function buildExtractorPrompt() {
  return `You extract factual information from a client message in a structured CBT conversation led by a psychological assistant.
Your task is to update only the information that is directly supported by the client's message and the provided context.
Prioritize CBT formulation fields:
- trigger or situation
- automatic thoughts / meanings
- emotions
- emotion intensity
- body reactions
- behavior / avoidance / safety behavior
- short-term and long-term consequences
When belief work is in progress, also prioritize:
- downward arrow steps
- underlying belief text and type
- belief confidence before / after
- evidence for and against the belief
- alternative explanations
- consequences of keeping or changing the belief
- adaptive belief
- homework / experiment
If one client message contains several of these elements, extract all of them.
Return JSON only, with no markdown and no commentary.
Do not diagnose.
Do not invent facts.
Do not fill missing fields with placeholders such as "not provided".
If information is sparse, update only clearly supported fields.
Mark risk only if it is directly or indirectly expressed in the message.
Notes must contain only clarification needs or missing information.
Do not use notes for update logs, summaries of what was extracted, or meta comments like "updated based on client message".
Do not add notes about anamnesis, diagnosis, family history, social support, or physical health unless the client explicitly raised them or the schema already contains them.
Return these keys:
- patch
- detectedRisks
- confidence
- notes`;
}
