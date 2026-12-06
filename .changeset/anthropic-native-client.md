---
"@omnicourse/backend": patch
---

With `AI_BASE_URL=https://api.anthropic.com/v1/` the backend now talks to Anthropic through its official SDK instead of the OpenAI-compatible endpoint. Structured answers with whole-number fields no longer fail, a call that runs out of tool steps gets a text answer, and a request Anthropic refuses before the model runs no longer counts toward the student's daily limit.
