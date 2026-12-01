/**
 * Capstone Content Generation Scenarios for Assignment #06 (Style Guide Agent)
 * Every scenario targets concrete content for "The Sporting Spirit! Peewee Soccer Stars!"
 */

export const SCENARIOS = Object.freeze([
  {
    id: "campaign_brief",
    artifactType: "CAMPAIGN_BRIEF",
    title: "Match 4: Blimp Stadium Cup — Pre-Match Story & Visual Scene Brief",
    generatorBrief:
      "Write a structured pre-match story intro, visual stage brief, and tactical spotlight for Match 4 ('Blimp Stadium Cup') of our youth soccer game. Include stadium atmosphere, team silhouettes, camera mode, tactical advice for players, and a brief feature callout.",
  },
  {
    id: "cosmetic_bundle",
    artifactType: "COSMETIC_ITEM",
    title: "Locker Room Update — 3 New Unlockable Cosmetics",
    generatorBrief:
      "Design a 3-item Locker Room cosmetic pack (one headgear, one trail, one celebration ball) for our youth soccer game. Provide id, name, category, costSp, proceduralPreset, description, and unlockNote for each item.",
  },
  {
    id: "coach_voice_pack",
    artifactType: "COACH_VOICE_PACK",
    title: "Sideline Coach — 3 New Event Voice Clips",
    generatorBrief:
      "Write 3 new spoken Coach voice clips (with id, triggerEvent, priority, script, and visualCue) for: (1) reminding kids about the Goal Kick setup, (2) celebrating a clean defensive steal, and (3) encouraging the team when trailing by 3 goals.",
  },
  {
    id: "quiz_card",
    artifactType: "QUIZ_CARD",
    title: "Dead-Ball Rule Quiz — New Corner Kick & Throw-In Teaching Cards",
    generatorBrief:
      "Create 2 new illustrated Dead-Ball Quiz cards (each with quizId, setPieceType, illustrationHeader, question, choices [3 items], correctIndex, and teachBackLine) to teach kids real U8 restart rules during matches.",
  },
]);

export function getScenarioById(id) {
  return SCENARIOS.find((s) => s.id === id) || null;
}
