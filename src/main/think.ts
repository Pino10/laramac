/**
 * One way for Laramac to ask an AI something, whichever AI you chose: Claude Code with your account,
 * DeepSeek, OpenAI, a model in LM Studio or Ollama, or any other server you added. The question goes out
 * with no tools: the AI can answer, it cannot do anything.
 */
import type { ChildProcess } from 'child_process'
import type { AiChoice, AiThinker } from '../shared/types'
import { findCli } from './aitools'
import { chatWith, detectLlms, listServers, saveServer, speaksAnthropic } from './models'
import { askOpenCode } from './opencode'
import type { ModelChoice } from './seckit/modelplan'
import { getSettings } from './settings'
import { askClaude } from './webruns'

export const isChoice = (v: unknown): v is AiChoice => {
  const x = v as AiChoice
  return !!x && typeof x === 'object' && (x.kind === 'claude' || (x.kind === 'opencode' && typeof x.model === 'string' && /^([\w.:/-]{1,150})?$/.test(x.model)) || (x.kind === 'model' && typeof x.baseUrl === 'string' && x.baseUrl.length < 300 && typeof x.model === 'string' && !!x.model && x.model.length < 200))
}
const local = (u: string): boolean => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(u)

/** Only a server on this Mac, or one you added yourself: a page can never point your data somewhere else. */
export function checkChoice(v: unknown): AiChoice {
  if (!isChoice(v)) return defaultThinker()
  if (v.kind === 'claude') return { kind: 'claude' }
  if (v.kind === 'opencode') return { kind: 'opencode', model: v.model }
  const known = local(v.baseUrl) || listServers().some((s) => s.baseUrl === v.baseUrl)
  if (!known) throw new Error('That AI is not one you added. Add it on the AI tools page first.')
  return { kind: 'model', baseUrl: v.baseUrl, model: v.model }
}

/** What was used last, else Claude Code when it is here, else the model chosen under AI tools. */
export function defaultThinker(): AiChoice {
  const s = getSettings()
  if (isChoice(s.thinker)) return s.thinker
  if (!findCli(['claude']) && s.llm.model) return { kind: 'model', baseUrl: s.llm.baseUrl, model: s.llm.model }
  return { kind: 'claude' }
}

/** Every AI that can be picked right now, Claude first. */
export async function thinkers(): Promise<AiThinker[]> {
  const out: AiThinker[] = [{ choice: { kind: 'claude' }, name: 'Claude Code', about: 'Your Claude account. The strongest choice.', ready: !!findCli(['claude']), remote: true, models: [] }]
  if (findCli(['opencode'])) out.push({ choice: { kind: 'opencode', model: '' }, name: 'OpenCode', about: 'The model you set up in OpenCode, with all of its tools switched off.', ready: true, remote: true, models: [] })
  // DeepSeek has two addresses, one for each format. Here they are one AI: either answers the same.
  const seen = new Set<string>()
  for (const l of await detectLlms()) {
    const host = /^https:\/\/api\.deepseek\.com/i.test(l.baseUrl) ? 'deepseek' : `${l.baseUrl}`
    if (seen.has(host)) continue
    seen.add(host)
    const model = l.loaded[0] ?? l.models[0]
    out.push({ choice: { kind: 'model', baseUrl: l.baseUrl, model: model ?? '' }, name: host === 'deepseek' ? 'DeepSeek' : l.provider, about: l.remote ? 'The text it needs is sent to this provider.' : 'Runs on this Mac. Nothing leaves it.', ready: !!model && l.online !== false, remote: l.remote, models: l.models.slice(0, 60) })
  }
  await Promise.all(
    out.map(async (t) => {
      if (t.choice.kind !== 'model' || !t.ready) return
      const ds = t.name === 'DeepSeek' ? listServers().find((s) => s.api === 'anthropic' && s.hasKey && /^https:\/\/api\.deepseek\.com(\/|$)/i.test(s.baseUrl)) : undefined
      if (ds) t.agent = ds.baseUrl
      else if (await speaksAnthropic(t.choice.baseUrl)) t.agent = t.choice.baseUrl
    })
  )
  return out
}

export const thinkerName = (c: AiChoice): string => (c.kind === 'claude' ? 'Claude' : c.kind === 'opencode' ? 'OpenCode' : (c.model.split('/').pop() ?? c.model))

/** Asks, and takes a model's own thinking out loud off the answer. */
export async function think(prompt: string, choice: AiChoice, models: ModelChoice, onChild: (c: ChildProcess) => void = () => undefined, minutes = 10): Promise<string> {
  if (choice.kind === 'claude') return askClaude(prompt, models, onChild, minutes)
  if (choice.kind === 'opencode') return askOpenCode(prompt, choice.model, onChild, minutes)
  const text = await chatWith(choice.baseUrl, choice.model, [{ role: 'user', content: prompt }], minutes * 60_000)
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  if (!clean) throw new Error(`${thinkerName(choice)} gave an empty answer. Try again, or pick another AI.`)
  return clean
}

/** One key, both of DeepSeek's addresses: the chat one, and the one Claude Code can use for Omega. */
export function addDeepSeek(key: string): void {
  const k = key.trim()
  if (!/^sk-[A-Za-z0-9_-]{16,200}$/.test(k)) throw new Error('A DeepSeek key starts with sk-. Copy it from platform.deepseek.com, API keys.')
  for (const [name, baseUrl, api] of [['DeepSeek', 'https://api.deepseek.com', 'openai'], ['DeepSeek for Claude Code', 'https://api.deepseek.com/anthropic', 'anthropic']] as const) {
    const was = listServers().find((s) => s.api === api && /^https:\/\/api\.deepseek\.com(\/|$)/i.test(s.baseUrl))
    saveServer({ id: was?.id, name: was?.name ?? name, baseUrl, api, key: k })
  }
}
