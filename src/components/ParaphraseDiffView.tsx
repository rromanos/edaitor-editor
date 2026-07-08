import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { analyzeChanges } from './groqDiffService'


interface WordChange {
    original: string;
    replacement: string;
    difference: number; // 0 (near-identical meaning) - 100 (substantially different meaning)
}

type ChangeField = 'original' | 'replacement'

interface TextSegment {
    text: string
    difference: number | null
}

interface ColoredTextProps {
    text: string
    changes: WordChange[]
    field: ChangeField
}

interface ParaphraseDiffViewProps {
    originalText: string
    paraphrasedText: string
    groqApiKey: string
}

type ParagraphStatus = 'loading' | 'ready' | 'error'

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Blue (close) -> Red (far), driven entirely by the Groq-assigned difference score
function diffToColor(percentage: number): string {
    const p = Math.max(0, Math.min(100, percentage)) / 100
    const blue: [number, number, number] = [13, 110, 253] // bootstrap primary
    const red: [number, number, number] = [220, 53, 69] // bootstrap danger
    const rgb = blue.map((b, i) => Math.round(b + (red[i] - b) * p))
    return `rgb(${rgb.join(',')})`
}

function buildSegments(text: string, changes: WordChange[], field: ChangeField): TextSegment[] {
    const phrases = changes
        .map((c) => c[field])
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)

    if (phrases.length === 0) return [{ text, difference: null }]

    const pattern = new RegExp(`(${phrases.map(escapeRegExp).join('|')})`, 'gi')
    return text.split(pattern).map((segment) => {
        const match = changes.find((c) => c[field]?.toLowerCase() === segment.toLowerCase())
        return { text: segment, difference: match ? match.difference : null }
    })
}

function ColoredText({ text, changes, field }: ColoredTextProps) {
    const segments = useMemo(() => buildSegments(text, changes, field), [text, changes, field])
    return (
        <span>
            {segments.map((seg, i) =>
                seg.difference !== null ? (
                    <span
                        key={i}
                        className="rounded px-1"
                        style={{ backgroundColor: diffToColor(seg.difference), color: '#fff' }}
                        title={`${seg.difference}% semantic difference`}
                    >
                        {seg.text}
                    </span>
                ) : (
                    <span key={i}>{seg.text}</span>
                )
            )}
        </span>
    )
}

export default function ParaphraseDiffView({
    originalText,
    paraphrasedText,
    groqApiKey,
}: ParaphraseDiffViewProps) {
    const originalParagraphs = useMemo(
        () => originalText.split(/\n\s*\n/).filter(Boolean),
        [originalText]
    )
    const paraphrasedParagraphs = useMemo(
        () => paraphrasedText.split(/\n\s*\n/).filter(Boolean),
        [paraphrasedText]
    )

    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
    const [hoveredTop, setHoveredTop] = useState(0)
    const [changesByIndex, setChangesByIndex] = useState<Record<number, WordChange[]>>({})
    const [statusByIndex, setStatusByIndex] = useState<Record<number, ParagraphStatus>>({})

    const paragraphRefs = useRef<Record<number, HTMLParagraphElement | null>>({})

    // Fire every paragraph's analysis request up front, in parallel.
    useEffect(() => {
        let cancelled = false

        const initialStatus: Record<number, ParagraphStatus> = {}
        paraphrasedParagraphs.forEach((_, idx) => {
            initialStatus[idx] = 'loading'
        })
        setStatusByIndex(initialStatus)
        setChangesByIndex({})

        paraphrasedParagraphs.forEach((para, idx) => {
            analyzeChanges(originalParagraphs[idx] || '', para, groqApiKey)
                .then((changes) => {
                    if (cancelled) return
                    setChangesByIndex((prev) => ({ ...prev, [idx]: changes }))
                    setStatusByIndex((prev) => ({ ...prev, [idx]: 'ready' }))
                })
                .catch((err) => {
                    if (cancelled) return
                    console.error(`Failed to analyze paragraph ${idx}:`, err)
                    setStatusByIndex((prev) => ({ ...prev, [idx]: 'error' }))
                })
        })

        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [originalText, paraphrasedText, groqApiKey])

    const retryParagraph = (idx: number) => {
        setStatusByIndex((prev) => ({ ...prev, [idx]: 'loading' }))
        analyzeChanges(originalParagraphs[idx] || '', paraphrasedParagraphs[idx] || '', groqApiKey)
            .then((changes) => {
                setChangesByIndex((prev) => ({ ...prev, [idx]: changes }))
                setStatusByIndex((prev) => ({ ...prev, [idx]: 'ready' }))
            })
            .catch((err) => {
                console.error(`Retry failed for paragraph ${idx}:`, err)
                setStatusByIndex((prev) => ({ ...prev, [idx]: 'error' }))
            })
    }

    const handleMouseEnter = useCallback((idx: number) => {
        const node = paragraphRefs.current[idx]
        // offsetTop is relative to the nearest positioned ancestor, which is the
        // outer container below (position: relative) — so this lines the original
        // panel up with the top of whichever paragraph triggered the hover.
        setHoveredTop(node?.offsetTop ?? 0)
        setHoveredIndex(idx)
    }, [])

    const handleMouseLeave = useCallback((idx: number) => {
        setHoveredIndex((prev) => (prev === idx ? null : prev))
    }, [])

    const hoveredOriginal = hoveredIndex !== null ? originalParagraphs[hoveredIndex] || '' : null
    const hoveredChanges = hoveredIndex !== null ? changesByIndex[hoveredIndex] || [] : []

    return (
        <div className="container-fluid py-4">
            <p className="text-muted small mb-2">
                Hover over a paragraph to see its original version. Word color shows how different a
                replacement is in meaning:
            </p>
            <div className="d-flex align-items-center gap-2 mb-4 small">
                <span className="rounded px-2 py-1" style={{ backgroundColor: diffToColor(0), color: '#fff' }}>
                    close synonym
                </span>
                <span className="rounded px-2 py-1" style={{ backgroundColor: diffToColor(50), color: '#fff' }}>
                    shifted nuance
                </span>
                <span className="rounded px-2 py-1" style={{ backgroundColor: diffToColor(100), color: '#fff' }}>
                    very different
                </span>
            </div>

            {/* position: relative makes this the offsetParent for both columns' children,
          so the floating original panel's `top` lines up with the hovered paragraph. */}
            <div style={{ position: 'relative', display: 'flex', gap: '1.5rem' }}>
                {/* Original text — 1/3 width, floats to match the hovered paragraph's height */}
                <div style={{ flex: '0 0 33.333%', position: 'relative' }}>
                    <div
                        className="border rounded p-3 bg-body-tertiary shadow-sm"
                        style={{
                            position: 'absolute',
                            top: `${hoveredTop}px`,
                            left: 0,
                            right: 0,
                            transition: 'top 0.15s ease, opacity 0.15s ease',
                            opacity: hoveredOriginal !== null ? 1 : 0.5,
                        }}
                    >
                        <div className="text-muted small mb-2 text-uppercase">Original</div>
                        {hoveredOriginal !== null ? (
                            <ColoredText text={hoveredOriginal} changes={hoveredChanges} field="original" />
                        ) : (
                            <span className="text-muted small fst-italic">Hover a paragraph to compare.</span>
                        )}
                    </div>
                </div>

                {/* Paraphrased text — 2/3 width, continuous flow, no per-paragraph borders */}
                <div style={{ flex: '0 0 66.666%' }}>
                    {paraphrasedParagraphs.map((para, idx) => {
                        const changes = changesByIndex[idx] || []
                        const status = statusByIndex[idx] ?? 'loading'
                        const isHovered = hoveredIndex === idx

                        return (
                            <p
                                key={idx}
                                ref={(node) => {
                                    paragraphRefs.current[idx] = node
                                }}
                                onMouseEnter={() => handleMouseEnter(idx)}
                                onMouseLeave={() => handleMouseLeave(idx)}
                                className={`mb-3 p-2 rounded ${isHovered ? 'bg-light' : ''}`}
                                style={{ transition: 'background-color 0.15s ease' }}
                            >
                                {status === 'loading' && (
                                    <span
                                        className="spinner-border spinner-border-sm text-secondary me-2"
                                        role="status"
                                        aria-hidden="true"
                                    />
                                )}
                                {status === 'error' && (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger me-2"
                                        onClick={() => retryParagraph(idx)}
                                    >
                                        Retry analysis
                                    </button>
                                )}
                                <ColoredText text={para} changes={changes} field="replacement" />
                            </p>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
