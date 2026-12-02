// Kullanicinin girdigi saglayici anahtarlarini OpenAI-uyumlu zincire esler (OpenRouter, Anthropic, OpenAI, NVIDIA...).
const MAP = { OPENROUTER_API_KEY: 'https://openrouter.ai/api/v1', ANTHROPIC_API_KEY: 'https://api.anthropic.com/v1' };
function apply() {
  if (!process.env.OPENAI_API_KEY) for (const [k, base] of Object.entries(MAP)) if (process.env[k]) { if (!process.env.OPENAI_MODEL && k === 'OPENROUTER_API_KEY') process.env.OPENAI_MODEL = 'openrouter/auto'; process.env.OPENAI_API_KEY = process.env[k]; if (!process.env.OPENAI_BASE_URL) process.env.OPENAI_BASE_URL = base; break; }
  if (process.env.OPENAI_API_KEY && !process.env.OPENAI_BASE_URL) process.env.OPENAI_BASE_URL = 'https://api.openai.com/v1';
  if (!process.env.LLM_CHAIN) { const c = []; if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) c.push('gemini'); if (process.env.OPENAI_API_KEY) c.push('openai'); c.push('local'); process.env.LLM_CHAIN = c.join(','); }
}
module.exports = { apply };
