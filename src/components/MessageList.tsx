import type { ChatMessage } from "../cbt/sessionContext";

interface MessageListProps {
  messages: ChatMessage[];
  isBusy?: boolean;
}

export function MessageList({ messages, isBusy }: MessageListProps) {
  return (
    <div className="message-list">
      <div className="message-stack">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`message ${
              message.role === "user"
                ? "message-user"
                : message.role === "system"
                  ? "message-system"
                  : "message-bot"
            }`}
          >
            {message.text}
          </div>
        ))}
        {isBusy ? (
          <div className="message message-bot message-pending" aria-live="polite" aria-busy="true">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
