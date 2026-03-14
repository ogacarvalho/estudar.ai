type RichPart =
  | { type: "text"; value: string }
  | { type: "code"; value: string };

export function parseRichContent(content: string): RichPart[] {
  const parts: RichPart[] = [];
  const regex = /```(?:\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while (true) {
    match = regex.exec(content);
    if (!match) break;

    const textChunk = content.slice(lastIndex, match.index).trim();
    if (textChunk) {
      parts.push({ type: "text", value: textChunk });
    }

    const codeChunk = (match[1] || "").trim();
    if (codeChunk) {
      parts.push({ type: "code", value: codeChunk });
    }

    lastIndex = regex.lastIndex;
  }

  const tail = content.slice(lastIndex).trim();
  if (tail) {
    parts.push({ type: "text", value: tail });
  }

  return parts.length ? parts : [{ type: "text", value: content }];
}

type RichContentProps = {
  content: string;
  textClassName: string;
  codeClassName: string;
};

export function RichContent({ content, textClassName, codeClassName }: RichContentProps) {
  const parts = parseRichContent(content);

  return (
    <div className="mt-2 space-y-3">
      {parts.map((part, index) =>
        part.type === "text" ? (
          <p key={`part-text-${index}`} className={textClassName}>
            {part.value}
          </p>
        ) : (
          <pre key={`part-code-${index}`} className={codeClassName}>
            <code>{part.value}</code>
          </pre>
        )
      )}
    </div>
  );
}
