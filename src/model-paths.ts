// The app calls these API key providers itself, so Hermes Agent is not needed for them (same rule as builtIn in
// electron/cik-hermes.cjs). Groq and Gemini also get a model by themselves; for the others the person picks one.
export const ownPath=['groq','gemini','openai','deepseek','mistral','xai','openrouter']
export const picksModel=['groq','gemini']
