import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import { motion } from "framer-motion";

// --- Data Interfaces ---
export interface Message {
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
}

export type ChatMode = "geo-mode" | "cot-mode";

interface ChatInterfaceProps {
  messages: Message[];
  loading: boolean;
  onQuerySubmit: (query: string, mode: ChatMode) => Promise<void>;
}

// --- Animated Thinking Component ---
const thinkingSteps = [
  { text: "Parsing user query...", progress: 20 },
  { text: "Connecting to PostGIS...", progress: 40 },
  { text: "Running spatial analysis...", progress: 60 },
  { text: "Generating summary...", progress: 80 },
  { text: "Loading response...", progress: 100 },
];

const ThinkingAnimation = ({ currentStepIndex }: { currentStepIndex: number }) => {
  const step = thinkingSteps[currentStepIndex];

  return (
    <div className="flex justify-start">
      <div className="max-w-[70%] w-full px-4 py-3 rounded-2xl shadow-md bg-slate-800 text-slate-100 rounded-bl-none">
        <motion.div
          key={currentStepIndex}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex items-center space-x-2 text-sm text-slate-300 mb-2"
        >
          <span>{step.text}</span>
        </motion.div>
        <div className="w-full bg-slate-700 rounded-full h-1.5">
          <motion.div
            className="bg-sky-500 h-1.5 rounded-full"
            initial={{ width: "0%" }}
            animate={{ width: `${step.progress}%` }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
          />
        </div>
      </div>
    </div>
  );
};

// --- Main Chat Component ---
export default function ChatInterface({
  messages,
  loading,
  onQuerySubmit,
}: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ChatMode>("geo-mode");
  const [thinkingStep, setThinkingStep] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const thinkingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => scrollToBottom(), 50);
    return () => clearTimeout(timer);
  }, [messages, scrollToBottom]);

  // Handle starting/stopping the thinking animation based on the loading prop
  useEffect(() => {
    if (loading) {
      setThinkingStep(0);
      thinkingIntervalRef.current = setInterval(() => {
        setThinkingStep(prev => (prev < thinkingSteps.length - 1 ? prev + 1 : prev));
      }, 1500); // Cycle through steps
    } else {
      if (thinkingIntervalRef.current) {
        clearInterval(thinkingIntervalRef.current);
        thinkingIntervalRef.current = null;
      }
    }
    // Cleanup interval on unmount
    return () => {
      if (thinkingIntervalRef.current) {
        clearInterval(thinkingIntervalRef.current);
      }
    };
  }, [loading]);

  const handleSubmit = () => {
    if (!input.trim() || loading) return;
    onQuerySubmit(input, mode);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !loading) {
      handleSubmit();
    }
  };

  const toggleMode = () => {
    setMode((prev) => (prev === "geo-mode" ? "cot-mode" : "geo-mode"));
    // We no longer clear messages here, as the parent component manages the message list
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      <div className="p-4 bg-slate-900 border-b border-slate-800 flex justify-between items-center">
        <h2 className="text-lg font-semibold">
          {mode === "geo-mode" ? "Geospatial" : "CoT Analysis"}
        </h2>
        <button
          onClick={toggleMode}
          className={`px-3 py-1.5 text-sm rounded-full transition-all duration-300 ${
            mode === "geo-mode"
              ? "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/30"
              : "bg-purple-500 hover:bg-purple-600 shadow-purple-500/30"
          } text-white font-medium shadow-lg`}
        >
          Switch to {mode === "geo-mode" ? "CoT Mode" : "Geo Mode"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, index) => (
          <div
            key={index}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[75%] px-4 py-2.5 rounded-2xl shadow-md prose prose-invert prose-sm ${
                msg.role === "user"
                  ? "bg-sky-600 text-white rounded-br-none"
                  : msg.isError
                  ? "bg-slate-800 text-amber-400 rounded-bl-none"
                  : "bg-slate-800 text-slate-100 rounded-bl-none"
              }`}
            >
              {/* Render markdown only if content is not empty */}
              {msg.content ? <ReactMarkdown>{msg.content}</ReactMarkdown> : null}
            </div>
          </div>
        ))}
        
        {loading && <ThinkingAnimation currentStepIndex={thinkingStep} />}

        <div ref={messagesEndRef} />
      </div>

      <div className="p-3 bg-slate-900 border-t border-slate-800">
        <div className="flex items-center space-x-2 bg-slate-800 rounded-full p-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask something in ${mode === "geo-mode" ? "Geospatial Mode" : "CoT Mode"}...`}
            disabled={loading}
            className="flex-1 px-4 py-2 bg-transparent text-white focus:outline-none focus:ring-0 disabled:opacity-70"
          />
          <button
            onClick={handleSubmit}
            disabled={loading || !input.trim()}
            className="p-2 rounded-full bg-sky-600 text-white font-medium hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            aria-label="Send message"
          >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-send"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

