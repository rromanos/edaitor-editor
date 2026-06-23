type RephraseRequest = {
  text: string
  instruction: string
}

type RephraseResponse = {
  text?: string
  result?: string
}

function extractRephrasedText(data: unknown): string {
  if (typeof data === 'string') {
    return data.trim()
  }

  if (typeof data === 'object' && data !== null) {
    const response = data as RephraseResponse
    const text = response.text ?? response.result
    if (typeof text === 'string' && text.trim() !== '') {
      return text.trim()
    }
  }

  throw new Error('The AI response did not include rephrased text.')
}

export async function rephraseText(text: string, instruction: string): Promise<string> {
  const apiUrl = import.meta.env.VITE_AI_API_URL

  if (!apiUrl) {
    throw new Error('AI API URL is not configured. Add VITE_AI_API_URL to your .env file.')
  }

  const payload: RephraseRequest = {
    text,
    instruction,
  }

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(`AI request failed with status ${response.status}.`)
  }

  const data: unknown = await response.json()
  return extractRephrasedText(data)
}
