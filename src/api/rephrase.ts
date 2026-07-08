const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions'
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile'

type GroqChatResponse = {
    choices?: Array<{
        message?: {
            content?: string | null
        }
    }>
    error?: {
        message?: string
    }
}

function buildPrompt(text: string, instruction: string): string {
    return `Rewrite the following text according to this instruction: ${instruction}

Return only the rewritten text with no explanation, quotes, or markdown fences.

Text:
${text}`
}

function extractGroqText(data: GroqChatResponse): string {
    const content = data.choices?.[0]?.message?.content?.trim()

    if (content) {
        return content
    }

    if (data.error?.message) {
        throw new Error(data.error.message)
    }

    throw new Error('Groq did not return rephrased text.')
}

export async function rephraseText(text: string, instruction: string): Promise<string> {
    const apiKey = import.meta.env.VITE_GROQ_API_KEY
    const model = import.meta.env.VITE_GROQ_MODEL ?? DEFAULT_GROQ_MODEL

    if (!apiKey) {
        throw new Error('Groq API key is not configured. Add VITE_GROQ_API_KEY to your .env file.')
    }

    const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model,
            temperature: 0.4,
            messages: [
                {
                    role: 'system',
                    content:
                        'You are a writing assistant that rewrites text based on user instructions. Return only the rewritten text.',
                },
                {
                    role: 'user',
                    content: buildPrompt(text, instruction),
                },
            ],
        }),
    })

    const data = (await response.json()) as GroqChatResponse

    if (!response.ok) {
        throw new Error(data.error?.message ?? `Groq request failed with status ${response.status}.`)
    }

    return extractGroqText(data)
}
