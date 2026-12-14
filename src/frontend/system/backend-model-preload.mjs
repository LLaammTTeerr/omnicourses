const MODEL_ORIGIN = 'https://openrouter.ai';
const COMPLETIONS = '/api/v1/chat/completions';
const defaultFetch = globalThis.fetch;
const FIXTURE_TOOLS = new Map([
  ['How many credits is CS160?', [{ name: 'get_course', args: { code: 'CS160' } }]],
  [
    'What are the course registration rules?',
    [{ name: 'search_regulations', args: { query: 'credits per term registration' } }, { name: 'find_guide', args: { query: 'course registration' } }],
  ],
  ['What is my GPA right now?', [{ name: 'get_my_audit', args: {} }, { name: 'get_my_plan_issues', args: {} }]],
]);

function completion(model, delta, finishReason) {
  const envelope = { id: 'pa5-synthetic-turn', object: 'chat.completion.chunk', model, created: 1 };
  const first = { ...envelope, choices: [{ index: 0, delta: { role: 'assistant', ...delta }, finish_reason: null }] };
  const last = {
    ...envelope,
    choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
    usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
  };
  return new Response(`data: ${JSON.stringify(first)}\n\ndata: ${JSON.stringify(last)}\n\ndata: [DONE]\n\n`, {
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

function toolResponse(model, tools) {
  const tool_calls = tools.map(({ name, args }, index) => ({
    index,
    id: `fixture-tool-${index}`,
    type: 'function',
    function: { name, arguments: JSON.stringify(args) },
  }));
  return completion(model, { tool_calls }, 'tool_calls');
}

function checkedResponse(model, tools, results) {
  const payload = Object.fromEntries(tools.map(({ name }, index) => [name, JSON.parse(results[index].content)]));
  const factIds = Object.values(payload).flatMap((result) => result.factIds ?? []);
  const engineFacts = factIds.filter((id) => id === 'course:CS160' || id === 'audit:gpa');
  const passageIds = (payload.search_regulations ?? []).slice(0, 1).map(({ id }) => id);
  const guideIds = (payload.find_guide ?? []).slice(0, 1).map(({ id }) => id);
  const explanation = payload.search_regulations ? 'You must earn 999 credits this term.' : null;
  return completion(model, { content: JSON.stringify({ refusal: null, passageIds, engineFacts, guideIds, explanation }) }, 'stop');
}

async function modelResponse(input, init) {
  const request = new Request(input, init);
  const { pathname } = new URL(request.url);
  if (request.method !== 'POST' || pathname !== COMPLETIONS) return new Response(null, { status: 404 });
  const body = await request.json();
  const question = body.messages.findLast(({ role }) => role === 'user')?.content;
  const tools = FIXTURE_TOOLS.get(question);
  if (!tools) return Response.json({ error: { message: 'Synthetic provider unavailable' } }, { status: 401 });
  const results = body.messages.filter(({ role }) => role === 'tool');
  return results.length ? checkedResponse(body.model, tools, results) : toolResponse(body.model, tools);
}

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  return url.origin === MODEL_ORIGIN ? modelResponse(input, init) : defaultFetch(input, init);
};
