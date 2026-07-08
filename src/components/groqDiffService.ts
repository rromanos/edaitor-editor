export interface WordChange {
    original: string;
    replacement: string;
    difference: number; // 0 (near-identical meaning) - 100 (substantially different meaning)
}

interface GroqChangeAnalysisResponse {
    changes: WordChange[];
}

interface GroqChatCompletionChoice {
    message: {
        content: string;
    };
}

interface GroqChatCompletionResponse {
    choices: GroqChatCompletionChoice[];
}

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Reuse whichever key-handling approach you already use for your paraphrase calls.
// NOTE: if your Groq key is currently called straight from the browser, keep in mind
// it's exposed client-side — fine for a prototype, but route it through a small
// backend/proxy before shipping.
export async function analyzeChanges(
    original: string,
    paraphrased: string,
    apiKey: string
): Promise<WordChange[]> {
    const schema = {
        type: 'object',
        properties: {
            changes: {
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
        },
        required: ['changes'],
        additionalProperties: false,
    };

    const systemPrompt = `You compare an original paragraph to its paraphrased version and identify meaningful word or short-phrase substitutions. Skip trivial function-word changes (the/a/an/is/of/and/etc).

For each substitution, score "difference" 0-100 based on how much the REPLACEMENT word changes the meaning/connotation versus the original word:
- 0-20: near-identical meaning, safe synonym
- 21-50: same general meaning, shifted nuance, tone, or register
- 51-80: noticeably different shade of meaning
- 81-100: substantially different meaning`;

    const userPrompt = `Original: """${original}"""\n\nParaphrased: """${paraphrased}"""`;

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
    });

    if (!response.ok) {
        throw new Error(`Groq API error: ${response.status}`);
    }

    const data: GroqChatCompletionResponse = await response.json();
    const content = data.choices?.[0]?.message?.content ?? '{"changes": []}';

    try {
        const parsed: GroqChangeAnalysisResponse = JSON.parse(content);
        return Array.isArray(parsed.changes) ? parsed.changes : [];
    } catch (err) {
        console.error('Failed to parse Groq response as JSON:', content);
        return [];
    }
}
