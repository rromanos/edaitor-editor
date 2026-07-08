import { useState, useEffect, useMemo, useCallback } from 'react';
import { analyzeChanges } from './groqDiffService';

interface WordChange {
    original: string;
    replacement: string;
    difference: number; // 0 (near-identical meaning) - 100 (substantially different meaning)
}

type ChangeField = 'original' | 'replacement';

interface TextSegment {
    text: string;
    difference: number | null;
}

interface ColoredTextProps {
    text: string;
    changes: WordChange[];
    field: ChangeField;
}

interface ParaphraseDiffViewProps {
    originalText: string;
    paraphrasedText: string;
    groqApiKey: string;
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Blue (close) -> Red (far), driven entirely by the Groq-assigned difference score
function diffToColor(percentage: number): string {
    const p = Math.max(0, Math.min(100, percentage)) / 100;
    const blue: [number, number, number] = [13, 110, 253]; // bootstrap primary
    const red: [number, number, number] = [220, 53, 69]; // bootstrap danger
    const rgb = blue.map((b, i) => Math.round(b + (red[i] - b) * p));
    return `rgb(${rgb.join(',')})`;
}

function buildSegments(text: string, changes: WordChange[], field: ChangeField): TextSegment[] {
    const phrases = changes
        .map((c) => c[field])
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);

    if (phrases.length === 0) return [{ text, difference: null }];

    const pattern = new RegExp(`(${phrases.map(escapeRegExp).join('|')})`, 'gi');
    return text.split(pattern).map((segment) => {
        const match = changes.find((c) => c[field]?.toLowerCase() === segment.toLowerCase());
        return { text: segment, difference: match ? match.difference : null };
    });
}

function ColoredText({ text, changes, field }: ColoredTextProps) {
    const segments = useMemo(() => buildSegments(text, changes, field), [text, changes, field]);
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
    );
}

export default function ParaphraseDiffView({
    originalText,
    paraphrasedText,
    groqApiKey,
}: ParaphraseDiffViewProps) {
    const originalParagraphs = useMemo(
        () => originalText.split(/\n\s*\n/).filter(Boolean),
        [originalText]
    );
    const paraphrasedParagraphs = useMemo(
        () => paraphrasedText.split(/\n\s*\n/).filter(Boolean),
        [paraphrasedText]
    );

    const [focusedIndex, setFocusedIndex] = useState<number>(0);
    const [changesByIndex, setChangesByIndex] = useState<Record<number, WordChange[]>>({});
    const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
    const [errorIndex, setErrorIndex] = useState<number | null>(null);

    const loadChanges = useCallback(
        async (idx: number) => {
            if (changesByIndex[idx] || idx === loadingIndex) return;
            setLoadingIndex(idx);
            setErrorIndex(null);
            try {
                const changes = await analyzeChanges(
                    originalParagraphs[idx] || '',
                    paraphrasedParagraphs[idx] || '',
                    groqApiKey
                );
                setChangesByIndex((prev) => ({ ...prev, [idx]: changes }));
            } catch (err) {
                console.error(err);
                setErrorIndex(idx);
            } finally {
                setLoadingIndex(null);
            }
        },
        [changesByIndex, loadingIndex, originalParagraphs, paraphrasedParagraphs, groqApiKey]
    );

    useEffect(() => {
        loadChanges(focusedIndex);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focusedIndex]);

    return (
        <div className="container py-4">
            <h4 className="mb-1">Review changes</h4>
            <p className="text-muted small mb-2">
                Click a paragraph to compare it with the original. Word color shows how different the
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

            {paraphrasedParagraphs.map((para, idx) => {
                const isFocused = idx === focusedIndex;
                const original = originalParagraphs[idx] || '';
                const changes = changesByIndex[idx] || [];
                const isLoading = loadingIndex === idx;
                const hasError = errorIndex === idx;

                return (
                    <div key={idx} className="row mb-3 g-3">
                        <div className="col-md-6">
                            {isFocused ? (
                                <div className="card border-secondary-subtle h-100">
                                    <div className="card-header bg-light small text-muted">Original</div>
                                    <div className="card-body">
                                        {isLoading && <span className="text-muted small">Analyzing changes…</span>}
                                        {hasError && (
                                            <span className="text-danger small">Couldn't load analysis. Click to retry.</span>
                                        )}
                                        {!isLoading && !hasError && (
                                            <ColoredText text={original} changes={changes} field="original" />
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setFocusedIndex(idx)}
                                    className="btn btn-light border h-100 w-100 text-muted small d-flex align-items-center justify-content-center"
                                >
                                    Click paragraph {idx + 1} to view original
                                </button>
                            )}
                        </div>

                        <div className="col-md-6">
                            <div
                                role="button"
                                tabIndex={0}
                                onClick={() => setFocusedIndex(idx)}
                                onKeyDown={(e) => e.key === 'Enter' && setFocusedIndex(idx)}
                                className={`card h-100 ${isFocused ? 'border-primary shadow-sm' : ''}`}
                            >
                                <div className="card-header d-flex justify-content-between align-items-center small">
                                    <span className="text-muted">Paragraph {idx + 1}</span>
                                    {isFocused && <span className="badge bg-primary">Comparing</span>}
                                </div>
                                <div className="card-body">
                                    {isFocused && isLoading && <span className="text-muted small">Analyzing changes…</span>}
                                    {isFocused && hasError && (
                                        <span className="text-danger small">Couldn't load analysis. Click to retry.</span>
                                    )}
                                    {(!isFocused || (!isLoading && !hasError)) && (
                                        <ColoredText text={para} changes={changes} field="replacement" />
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
