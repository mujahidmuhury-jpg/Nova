import test from "node:test";
import assert from "node:assert/strict";
import { parseAgentPlan, validateAgentPlan } from "./agent-core.mjs";
test("parses a valid JSON plan", () => {
  const plan = parseAgentPlan('{"title":"Prepare a project","steps":["Define the goal","Review the result"]}');
  assert.equal(plan.steps.length, 2);
});
test("accepts fenced JSON", () => {
  assert.equal(parseAgentPlan('```json\n{"title":"Plan","steps":["One"]}\n```').steps[0], "One");
});
test("limits plans to twelve steps", () => {
  const plan = validateAgentPlan({title:"Plan",steps:Array.from({length:15},(_,i)=>"Step "+i)});
  assert.equal(plan.steps.length,12);
});
test("rejects empty and malformed plans", () => {
  assert.throws(() => validateAgentPlan({title:"",steps:["One"]}));
  assert.throws(() => parseAgentPlan("not JSON"));
});
test("normalizes step whitespace and length", () => {
  assert.equal(validateAgentPlan({title:" T ",steps:["  first   step  "] }).steps[0],"first step");
});
