import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
    role: "user" | "assistant";
    content: string;
    isError?: boolean;
}

// Defining Task interface to be used in props
interface Task {
    id: number;
    description: string;
    status: "pending" | "completed";
    result?: string;
}

// Define the mode type
type ChatMode = "geo-mode" | "cot-mode";

interface ChatInterfaceProps {
    onGeoQuery?: (query: string, geojson: any) => void;
    onTaskGenerated: (tasks: Task[]) => void;
}

export default function ChatInterface({
    onGeoQuery,
    onTaskGenerated,
}: ChatInterfaceProps) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [mode, setMode] = useState<ChatMode>("geo-mode");
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, []);

    useEffect(() => {
        // Debounce scroll to prevent excessive calls during rapid streaming
        const timer = setTimeout(() => {
            scrollToBottom();
        }, 50); 
        return () => clearTimeout(timer);
    }, [messages, scrollToBottom]);

    const sendMessage = async () => {
        if (!input.trim()) return;

        const userQuery = input;
        const userMessage: Message = { role: "user", content: userQuery };
        // 1. Add user message
        setMessages((prev) => [...prev, userMessage]);
        setLoading(true);
        setInput(""); 

        // 2. Prepare assistant message holder
        let assistantMessageIndex: number;
        setMessages((prev) => {
            const initialAssistantMessage: Message = { role: "assistant", content: "" };
            assistantMessageIndex = prev.length + 1; // Index of the new message
            return [...prev, initialAssistantMessage];
        });
        
        let fullResponseText = "";
        let finalGeojson = null;
        let isStreaming = mode === "cot-mode";

        try {
            const response = await fetch("http://localhost:3001/api/geospatial", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ query: userQuery, mode }),
            });

            if (!response.ok) throw new Error("Server error");
            
            // --- Streaming Logic for CoT Mode ---
            if (isStreaming) {
                const reader = response.body?.getReader();
                const decoder = new TextDecoder();
                
                // Function to update the last assistant message
                const updateMessage = (newContent: string) => {
                    setMessages((prev) => {
                        const updated = [...prev];
                        // Ensure we update the correct message (the last one added)
                        if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
                            updated[updated.length - 1].content = newContent;
                        }
                        return updated;
                    });
                };

                let done = false;
                let buffer = "";
                
                // Read the stream
                while (!done) {
                    const { value, done: doneReading } = await reader!.read();
                    done = doneReading;
                    if (value) {
                        buffer += decoder.decode(value, { stream: true });

                        // Check for the delimiter
                        const parts = buffer.split("\n\n---OLLAMA-END-OF-STREAM---");
                        if (parts.length > 1) {
                            // Text part is before the delimiter
                            const streamText = parts[0];
                            // Structured data part is after the delimiter
                            const structuredDataPart = parts[1]; 
                            
                            fullResponseText = streamText;
                            updateMessage(fullResponseText); // Final update for the streamed text

                            try {
                                const finalData = JSON.parse(structuredDataPart.trim());
                                // We don't expect geojson in CoT mode, but this is where it would be parsed if needed.
                                console.log("Final structured data (CoT mode):", finalData);
                            } catch(e) {
                                console.error("Could not parse final structured data in stream.");
                            }
                            
                            done = true; // Stream fully processed
                        } else {
                            // No delimiter yet, just keep streaming the text
                            fullResponseText = buffer;
                            updateMessage(fullResponseText);
                        }
                    }
                }
                
                // Since geo-mode uses a standard JSON response after its execution, 
                // we set the geojson variable inside the main try/catch block for geo-mode.
                
            } else { 
                // --- Standard JSON Logic for Geo Mode (Non-streaming for reliability) ---
                const data = await response.json();
                fullResponseText = data.finalAnswer;
                finalGeojson = data.geojson;
                
                // Update the assistant message with the full answer
                setMessages((prev) => {
                    const updated = [...prev];
                    if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
                        updated[updated.length - 1].content = fullResponseText;
                    }
                    return updated;
                });
            }

            // 3. Handle map updates (after all data is received or streamed)
            if (finalGeojson) {
                onGeoQuery?.(userQuery, finalGeojson);
            } else {
                // Clear any existing map data if no geojson is returned (important for CoT mode)
                onGeoQuery?.(userQuery, null);
            }

        } catch (error) {
            console.error("Fetch error:", error);
            const errorMessage: Message = {
                role: "assistant",
                content: "⚠️ Sorry, something went wrong while processing your query.",
                isError: true,
            };
            
            // Overwrite the last message (the placeholder/partial stream) with the error
            setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = errorMessage;
                return updated;
            });
            
            // Also ensure the map is cleared on error
            onGeoQuery?.(userQuery, null);

        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && !loading) {
            sendMessage();
        }
    };

    const toggleMode = () => {
        setMode((prevMode) => (prevMode === "geo-mode" ? "cot-mode" : "geo-mode"));
        setMessages([]); // Clear chat history on mode switch for clarity
        onGeoQuery?.("", null); // Clear map data when switching modes
    };

    return (
        <div className="flex flex-col h-full bg-gray-950 text-gray-100">
            <div className="p-3 bg-gray-900 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-bold">Chat Mode: {mode === 'geo-mode' ? 'Geospatial' : 'CoT Analysis'}</h2>
                <button
                    onClick={toggleMode}
                    className={`px-3 py-1 text-sm rounded-full transition-colors ${
                        mode === "geo-mode"
                            ? "bg-green-600 hover:bg-green-700"
                            : "bg-purple-600 hover:bg-purple-700"
                    } text-white font-medium`}
                >
                    Switch to {mode === "geo-mode" ? "CoT Mode" : "Geo Mode"}
                </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg, index) => (
                    <div
                        key={index}
                        className={`flex ${
                            msg.role === "user" ? "justify-end" : "justify-start"
                        }`}
                    >
                        <div
                            className={`max-w-[70%] px-4 py-2 rounded-2xl shadow-md prose prose-invert prose-sm ${
                                msg.role === "user"
                                    ? "bg-blue-600 text-white rounded-br-none"
                                    : msg.isError
                                    ? "bg-gray-800 text-yellow-400 rounded-bl-none"
                                    : "bg-gray-800 text-gray-100 rounded-bl-none"
                            }`}
                        >
                            {/* **IMPORTANT:** No need to change MapView.tsx */}
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {msg.content}
                            </ReactMarkdown>
                        </div>
                    </div>
                ))}
                {loading && (
                    <div className="flex justify-start">
                        <div className="px-4 py-2 rounded-2xl bg-gray-800 text-gray-400">
                            ✨ Thinking...
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-3 bg-gray-900 border-t border-gray-800">
                <div className="flex space-x-2">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={`Ask me something in ${mode} ...`}
                        disabled={loading} // Disable input while loading
                        className="flex-1 px-4 py-2 rounded-2xl bg-gray-800 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-70"
                    />
                    <button
                        onClick={sendMessage}
                        disabled={loading}
                        className="px-4 py-2 rounded-2xl bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
}