'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Readout } from '@/components/ui/readout';
import { TextareaField } from '@/components/ui/textarea-field';
import { analyzeText, formatDuration } from '../engines/text';
import { useToolRuntime } from '../runtime';

export default function WordCounterTool() {
  const { reportUse } = useToolRuntime();
  const [text, setText] = useState('');
  const deferred = useDeferredValue(text);
  const stats = useMemo(() => analyzeText(deferred), [deferred]);

  useEffect(() => {
    if (stats.words > 0) reportUse();
  }, [stats.words, reportUse]);

  const n = (value: number) => value.toLocaleString('en-US');

  return (
    <div className="flex flex-col gap-5">
      <dl
        className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-4 lg:grid-cols-7"
        aria-live="polite"
      >
        <Readout label="Words" value={n(stats.words)} />
        <Readout label="Characters" value={n(stats.characters)} />
        <Readout label="No spaces" value={n(stats.charactersNoSpaces)} />
        <Readout label="Sentences" value={n(stats.sentences)} />
        <Readout label="Paragraphs" value={n(stats.paragraphs)} />
        <Readout label="Reading" value={formatDuration(stats.readingMinutes)} />
        <Readout label="Speaking" value={formatDuration(stats.speakingMinutes)} />
      </dl>
      <TextareaField
        label="Your text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type or paste text here."
        className="[&_textarea]:min-h-72 [&_textarea]:font-sans"
      />
      <p className="text-xs text-fg-muted">
        Reading time assumes 238 words per minute; speaking time assumes 183.
      </p>
    </div>
  );
}
