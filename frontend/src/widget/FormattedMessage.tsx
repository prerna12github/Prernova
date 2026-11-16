import React from "react";

interface FormattedMessageProps {
  content: string;
}

/**
 * Lightweight, zero-dependency Markdown renderer for Prernova.
 * Renders bold, code, links, line breaks, and bullet items cleanly.
 */
export const FormattedMessage: React.FC<FormattedMessageProps> = ({ content }) => {
  if (!content) return null;

  // Split into paragraphs / lines
  const lines = content.split("\n");

  const renderInline = (text: string): React.ReactNode[] => {
    // Handle inline formatting: **bold**, `code`, [link](url)
    const regex = /(\*\*.*?\*\*|`.*?`|\[.*?\]\(.*?\))/g;
    const parts = text.split(regex);

    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={idx}
            style={{
              fontFamily: "var(--pnova-font-mono)",
              background: "rgba(54, 200, 229, 0.12)",
              color: "var(--pnova-electric-cyan)",
              padding: "2px 5px",
              borderRadius: "4px",
              fontSize: "0.88em",
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith("[") && part.includes("](") && part.endsWith(")")) {
        const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
        if (linkMatch) {
          return (
            <a
              key={idx}
              href={linkMatch[2]}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "var(--pnova-electric-cyan)",
                textDecoration: "underline",
                textUnderlineOffset: "2px",
              }}
            >
              {linkMatch[1]}
            </a>
          );
        }
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="pnova-formatted-text" style={{ lineHeight: "1.55" }}>
      {lines.map((line, lineIndex) => {
        const trimmed = line.trim();

        // Empty line
        if (!trimmed) {
          return <div key={lineIndex} style={{ height: "8px" }} />;
        }

        // Bullet point
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div
              key={lineIndex}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "6px",
                marginTop: "3px",
                marginBottom: "3px",
              }}
            >
              <span
                style={{
                  color: "var(--pnova-electric-cyan)",
                  lineHeight: "1.4",
                  userSelect: "none",
                }}
              >
                •
              </span>
              <div style={{ flex: 1 }}>{renderInline(trimmed.slice(2))}</div>
            </div>
          );
        }

        // Standard line
        return (
          <div key={lineIndex} style={{ marginTop: lineIndex > 0 ? "2px" : 0 }}>
            {renderInline(line)}
          </div>
        );
      })}
    </div>
  );
};

export default FormattedMessage;
