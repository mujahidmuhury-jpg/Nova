// NOVA's browser-side agent planning safety boundary.
// This module validates model-proposed plans; it never executes external actions.
export function validateAgentPlan(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The planner did not return a valid plan object.");
  const title = typeof value.title === "string" ? value.title.trim().slice(0, 120) : "";
  if (!title) throw new Error("The plan is missing a title.");
  if (!Array.isArray(value.steps) || value.steps.length < 1) throw new Error("The plan has no steps.");
  const steps = value.steps.slice(0, 12).map((step, index) => {
    const text = typeof step === "string" ? step : (step && typeof step.title === "string" ? step.title : "");
    if (!text.trim()) throw new Error("Plan step " + (index + 1) + " is invalid.");
    return text.trim().replace(/\s+/g, " ").slice(0, 180);
  });
  return { title, steps };
}
export function parseAgentPlan(raw) {
  if (typeof raw !== "string") throw new Error("The planner response was empty.");
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let parsed;
  try { parsed = JSON.parse(cleaned); }
  catch {
    const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("Could not read the plan format. Please try again.");
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  }
  return validateAgentPlan(parsed);
}
