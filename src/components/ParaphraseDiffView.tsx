import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { analyzeChanges } from './groqDiffService'

interface Substitution {
    original: string
    replacement: string
    difference: number // 0 (near-identical meaning) - 100 (substantially different meaning)
}

interface ParagraphAnalysis {
    substitutions: Substitution[]
    keptKeyTerms: string[] // important words unchanged between original and paraphrase
    addedKeyTerms: string[] // important words newly introduced in the paraphrase
    removedKeyTerms: string[] // important words dropped from the original, not replaced
}


type Side = 'original' | 'paraphrased'
type SegmentKind = 'plain' | 'substitution' | 'kept' | 'added' | 'removed'

interface TextSegment {
    text: string
    kind: SegmentKind
    difference?: number
}

interface PhraseEntry {
    phrase: string
    kind: SegmentKind
    difference?: number
}

interface ColoredTextProps {
    text: string
    analysis: ParagraphAnalysis
    side: Side
}

interface ParaphraseDiffViewProps {
    originalText: string
    paraphrasedText: string
    groqApiKey: string
}

type ParagraphStatus = 'loading' | 'ready' | 'error'

const EMPTY_ANALYSIS: ParagraphAnalysis = {
    substitutions: [],
    keptKeyTerms: [],
    addedKeyTerms: [],
    removedKeyTerms: [],
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Blue (#6fa8dcff, least change) -> Red (#e06666ff, most change)
function diffToColor(percentage: number): string {
    const p = Math.max(0, Math.min(100, percentage)) / 100
    const blue: [number, number, number] = [0xa4, 0xc2, 0xf4] // #a4c2f4
    const red: [number, number, number] = [0xea, 0x99, 0x99] // #ea9999
    const rgb = blue.map((b, i) => Math.round(b + (red[i] - b) * p))
    return `rgb(${rgb.join(',')})`
}

function buildPhraseEntries(analysis: ParagraphAnalysis, side: Side): PhraseEntry[] {
    const entries: PhraseEntry[] = []

    analysis.substitutions.forEach((s) => {
        const phrase = side === 'original' ? s.original : s.replacement
        if (phrase) entries.push({ phrase, kind: 'substitution', difference: s.difference })
    })

    analysis.keptKeyTerms.forEach((term) => {
        if (term) entries.push({ phrase: term, kind: 'kept' })
    })

    if (side === 'paraphrased') {
        analysis.addedKeyTerms.forEach((term) => {
            if (term) entries.push({ phrase: term, kind: 'added' })
        })
    }

    if (side === 'original') {
        analysis.removedKeyTerms.forEach((term) => {
            if (term) entries.push({ phrase: term, kind: 'removed' })
        })
    }

    return entries
}

function buildSegments(text: string, analysis: ParagraphAnalysis, side: Side): TextSegment[] {
    const entries = buildPhraseEntries(analysis, side).sort((a, b) => b.phrase.length - a.phrase.length)

    if (entries.length === 0) return [{ text, kind: 'plain' }]

    const pattern = new RegExp(`(${entries.map((e) => escapeRegExp(e.phrase)).join('|')})`, 'gi')
    return text.split(pattern).map((segment) => {
        const match = entries.find((e) => e.phrase.toLowerCase() === segment.toLowerCase())
        if (!match) return { text: segment, kind: 'plain' }
        return { text: segment, kind: match.kind, difference: match.difference }
    })
}

function ColoredText({ text, analysis, side }: ColoredTextProps) {
    const segments = useMemo(() => buildSegments(text, analysis, side), [text, analysis, side])

    return (
        <span>
            {segments.map((seg, i) => {
                switch (seg.kind) {
                    case 'substitution':
                        return (
                            <span
                                key={i}
                                className="px-1"
                                style={{ backgroundColor: diffToColor(seg.difference ?? 0), color: '#000' }}
                                title={`${seg.difference}% semantic difference`}
                            >
                                {seg.text}
                            </span>
                        )
                    case 'kept':
                        return (
                            <span key={i} className="fst-italic text-decoration-underline" title="Key term kept unchanged">
                                {seg.text}
                            </span>
                        )
                    case 'added':
                        return (
                            <strong key={i} title="Key term added">
                                {seg.text}
                            </strong>
                        )
                    case 'removed':
                        return (
                            <span key={i} className="text-decoration-line-through" title="Key term removed">
                                {seg.text}
                            </span>
                        )
                    default:
                        return <span key={i}>{seg.text}</span>
                }
            })}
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
    const [analysisByIndex, setAnalysisByIndex] = useState<Record<number, ParagraphAnalysis>>({})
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
        setAnalysisByIndex({})

        paraphrasedParagraphs.forEach((para, idx) => {
            analyzeChanges(originalParagraphs[idx] || '', para, groqApiKey)
                .then((analysis) => {
                    if (cancelled) return
                    setAnalysisByIndex((prev) => ({ ...prev, [idx]: analysis }))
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
            .then((analysis) => {
                setAnalysisByIndex((prev) => ({ ...prev, [idx]: analysis }))
                setStatusByIndex((prev) => ({ ...prev, [idx]: 'ready' }))
            })
            .catch((err) => {
                console.error(`Retry failed for paragraph ${idx}:`, err)
                setStatusByIndex((prev) => ({ ...prev, [idx]: 'error' }))
            })
    }

    const handleMouseEnter = useCallback((idx: number) => {
        const node = paragraphRefs.current[idx]
        setHoveredTop(node?.offsetTop ?? 0)
        setHoveredIndex(idx)
    }, [])

    const handleMouseLeave = useCallback((idx: number) => {
        setHoveredIndex((prev) => (prev === idx ? null : prev))
    }, [])

    const hoveredOriginal = hoveredIndex !== null ? originalParagraphs[hoveredIndex] || '' : null
    const hoveredAnalysis = hoveredIndex !== null ? analysisByIndex[hoveredIndex] || EMPTY_ANALYSIS : EMPTY_ANALYSIS

    return (
        <div className="container-fluid py-4">
            <p className="text-muted small mb-2">
                Hover over a paragraph to see its original version.
            </p>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-4 small">
                <span className="px-2 py-1" style={{ backgroundColor: diffToColor(0), color: '#000' }}>
                    close synonym
                </span>
                <span className="px-2 py-1" style={{ backgroundColor: diffToColor(50), color: '#000' }}>
                    shifted nuance
                </span>
                <span className="px-2 py-1" style={{ backgroundColor: diffToColor(100), color: '#000' }}>
                    very different
                </span>
                <span className="fst-italic text-decoration-underline">key term kept</span>
                <strong>key term added</strong>
                <span className="text-decoration-line-through">key term removed</span>
            </div>

            {/* position: relative makes this the offsetParent for both columns' children,
          so the floating original panel's `top` lines up with the hovered paragraph. */}
            <div style={{ position: 'relative', display: 'flex', gap: '1.5rem' }}>
                {/* Original text — 1/3 width, floats to match the hovered paragraph's height */}
                <div style={{ flex: '0 0 33.333%', position: 'relative' }}>
                    <div
                        className="border p-3 bg-body-tertiary shadow-sm"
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
                            <ColoredText text={hoveredOriginal} analysis={hoveredAnalysis} side="original" />
                        ) : (
                            <span className="text-muted small fst-italic">Hover a paragraph to compare.</span>
                        )}
                    </div>
                </div>

                {/* Paraphrased text — 2/3 width, continuous flow, no per-paragraph borders */}
                <div style={{ flex: '0 0 66.666%' }}>
                    {paraphrasedParagraphs.map((para, idx) => {
                        const analysis = analysisByIndex[idx] || EMPTY_ANALYSIS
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
                                className={`mb-3 p-2 ${isHovered ? 'bg-light' : ''}`}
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
                                <ColoredText text={para} analysis={analysis} side="paraphrased" />
                            </p>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
