export interface Substitution {
    original: string
    replacement: string
    difference: number // 0 (near-identical meaning) - 100 (substantially different meaning)
}

export interface ParagraphAnalysis {
    substitutions: Substitution[]
    keptKeyTerms: string[] // important words unchanged between original and paraphrase
    addedKeyTerms: string[] // important words newly introduced in the paraphrase
    removedKeyTerms: string[] // important words dropped from the original, not replaced
}

interface GroqChatCompletionChoice {
    message: {
        content: string
    }
}

interface GroqChatCompletionResponse {
    choices: GroqChatCompletionChoice[]
}

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions'

const EMPTY_ANALYSIS: ParagraphAnalysis = {
    substitutions: [],
    keptKeyTerms: [],
    addedKeyTerms: [],
    removedKeyTerms: [],
}

// Reuse whichever key-handling approach you already use for your paraphrase calls.
// NOTE: if your Groq key is currently called straight from the browser, keep in mind
// it's exposed client-side — fine for a prototype, but route it through a small
// backend/proxy before shipping.
export async function analyzeChanges(
    original: string,
    paraphrased: string,
    apiKey: string
): Promise<ParagraphAnalysis> {
    const schema = {
        type: 'object',
        properties: {
            substitutions: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        original: { type: 'string' },
                        replacement: { type: 'string' },
                        difference: {
                            type: 'integer',
                            description:
                                '0 = near-identical meaning (close synonym), 100 = substantially different meaning',
                        },
                    },
                    required: ['original', 'replacement', 'difference'],
                    additionalProperties: false,
                },
            },
            keptKeyTerms: {
                type: 'array',
                items: { type: 'string' },
                description: 'Important, meaning-carrying words/phrases unchanged in both texts.',
            },
            addedKeyTerms: {
                type: 'array',
                items: { type: 'string' },
                description: 'Important, meaning-carrying words/phrases newly introduced in the paraphrase.',
            },
            removedKeyTerms: {
                type: 'array',
                items: { type: 'string' },
                description: 'Important, meaning-carrying words/phrases dropped from the original, not replaced.',
            },
        },
        required: ['substitutions', 'keptKeyTerms', 'addedKeyTerms', 'removedKeyTerms'],
        additionalProperties: false,
    }

    const systemPrompt = `You compare an original paragraph to its paraphrased version. Be STRICT and conservative — most paraphrases only rearrange sentence structure or swap function words, and none of that should be flagged. Only flag things a careful reader would consider genuinely notable.

1. "substitutions" — ONLY include a word/short-phrase swap if the replacement meaningfully shifts connotation, specificity, tone, or intensity versus the original (e.g. "upset" -> "furious", "said" -> "argued", "big" -> "significant"). Do NOT include swaps that are effectively synonymous with no real shift in meaning (e.g. "large" -> "big", "start" -> "begin", "quickly" -> "fast"). When in doubt, leave it out entirely — fewer, more meaningful flags are much better than many marginal ones. Score "difference" 0-100:
   - 0-20: near-identical meaning, safe synonym (avoid flagging these unless there's a clear reason)
   - 21-50: same general meaning, shifted nuance/register
   - 51-80: noticeably different shade of meaning
   - 81-100: substantially different meaning

2. "keptKeyTerms" — distinct, important, meaning-carrying words or short phrases (proper nouns, names, numbers, technical terms, pivotal concepts) that appear UNCHANGED in both the original and the paraphrase. Skip common/generic words entirely.

3. "addedKeyTerms" — distinct, important, meaning-carrying words or phrases that are genuinely NEW in the paraphrase (not a substitution for anything in the original — a true addition).

4. "removedKeyTerms" — distinct, important, meaning-carrying words or phrases that were REMOVED from the original entirely, with no counterpart anywhere in the paraphrase (not replaced by anything, just dropped).

Across all four categories, only include words/phrases that are genuinely important and distinctive — never common words like "the," "very," "also," "said," etc. If nothing meaningful qualifies for a category, return an empty array for it.`

    const userPrompt = `Original: """${original}"""\n\nParaphrased: """${paraphrased}"""`

    const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            response_format: {
                type: 'json_schema',
                json_schema: { name: 'change_analysis', strict: true, schema },
            },
            temperature: 0.2,
        }),
    })

    if (!response.ok) {
        throw new Error(`Groq API error: ${response.status}`)
    }

    const data: GroqChatCompletionResponse = await response.json()
    const content = data.choices?.[0]?.message?.content ?? JSON.stringify(EMPTY_ANALYSIS)

    try {
        const parsed: Partial<ParagraphAnalysis> = JSON.parse(content)
        return {
            substitutions: Array.isArray(parsed.substitutions) ? parsed.substitutions : [],
            keptKeyTerms: Array.isArray(parsed.keptKeyTerms) ? parsed.keptKeyTerms : [],
            addedKeyTerms: Array.isArray(parsed.addedKeyTerms) ? parsed.addedKeyTerms : [],
            removedKeyTerms: Array.isArray(parsed.removedKeyTerms) ? parsed.removedKeyTerms : [],
        }
    } catch (err) {
        console.error('Failed to parse Groq response as JSON:', content)
        return EMPTY_ANALYSIS
    }
}
