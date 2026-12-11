"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { ArrowLeft, ImagePlus, LoaderCircle, MessageCircle, Send, ShieldAlert, ShieldCheck, UserRound, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest, API_URL, getImageUrl } from "../lib/api";

function messageTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function appendUnique(current, message) {
  if (current.some((item) => item.id === message.id)) return current;
  return [...current, message].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function ChatAttachmentImage({ attachment }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const token = window.localStorage.getItem("hyer-token");
    if (!token) return undefined;
    fetch(getImageUrl(attachment.url), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((response) => {
        if (!response.ok) throw new Error("This attachment is no longer available.");
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc("");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.url]);

  return src ? <img src={src} alt={attachment.name} loading="lazy" /> : <span className="attachment-loading">Loading private image…</span>;
}

export function MessagesClient() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryConversationId = searchParams.get("conversation") || "";
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(queryConversationId);
  const [conversationDetails, setConversationDetails] = useState(null);
  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [socket, setSocket] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const [reportReason, setReportReason] = useState("spam");
  const selectedIdRef = useRef(selectedId);
  const typingTimer = useRef(null);
  const messageEndRef = useRef(null);
  const fileInputRef = useRef(null);

  selectedIdRef.current = selectedId;
  const activeConversation = conversationDetails?.id === selectedId
    ? conversationDetails
    : conversations.find((conversation) => conversation.id === selectedId) || null;

  const refreshConversations = useCallback(async () => {
    const result = await apiRequest("/chat/conversations");
    setConversations(result.conversations);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setLoadingList(false);
      return;
    }
    let active = true;
    apiRequest("/chat/conversations")
      .then(({ conversations: results }) => {
        if (active) setConversations(results);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => { active = false; };
  }, [ready, user]);

  useEffect(() => {
    setSelectedId(queryConversationId);
  }, [queryConversationId]);

  useEffect(() => {
    if (!ready || !user) return;
    const token = window.localStorage.getItem("hyer-token");
    if (!token) return;
    const origin = /^https?:\/\//i.test(API_URL) ? new URL(API_URL).origin : window.location.origin;
    const connection = io(origin, { auth: { token }, transports: ["websocket", "polling"] });
    setSocket(connection);
    connection.on("connect", () => setSocketConnected(true));
    connection.on("disconnect", () => setSocketConnected(false));
    connection.on("connect_error", (connectionError) => {
      setSocketConnected(false);
      setError(connectionError.message || "Chat connection failed.");
    });
    connection.on("message:new", (message) => {
      if (message.conversationId === selectedIdRef.current) {
        setMessages((current) => appendUnique(current, message));
        if (message.senderId !== user.id) {
          connection.emit("messages:read", { conversationId: message.conversationId });
        }
      }
      setConversations((current) => {
        const updated = current.map((conversation) => conversation.id !== message.conversationId
          ? conversation
          : {
            ...conversation,
            lastMessage: message.text || "Photo attachment",
            lastMessageAt: message.createdAt,
            unreadCount: message.senderId === user.id || message.conversationId === selectedIdRef.current
              ? 0
              : conversation.unreadCount + 1,
          });
        return updated.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
      });
    });
    connection.on("messages:read", (receipt) => {
      if (receipt.readerId !== user.id) {
        setMessages((current) => current.map((message) => message.senderId === user.id
          ? { ...message, readAt: receipt.readAt }
          : message));
      }
    });
    connection.on("typing", (event) => {
      if (event.conversationId !== selectedIdRef.current || event.userId === user.id) return;
      setTyping(event.isTyping);
      clearTimeout(typingTimer.current);
      if (event.isTyping) typingTimer.current = setTimeout(() => setTyping(false), 2500);
    });
    connection.on("presence:update", ({ userId, isOnline }) => {
      setConversations((current) => current.map((conversation) =>
        conversation.participant?.id === userId
          ? { ...conversation, participant: { ...conversation.participant, isOnline } }
          : conversation
      ));
      setConversationDetails((current) => current?.participant?.id === userId
        ? { ...current, participant: { ...current.participant, isOnline } }
        : current);
    });
    connection.on("conversation:blocked", ({ conversationId }) => {
      setConversations((current) => current.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, isBlocked: true } : conversation
      ));
      setConversationDetails((current) => current?.id === conversationId
        ? { ...current, isBlocked: true }
        : current);
    });
    connection.on("conversation:unblocked", ({ conversationId }) => {
      setConversations((current) => current.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, isBlocked: false } : conversation
      ));
      setConversationDetails((current) => current?.id === conversationId
        ? { ...current, isBlocked: false }
        : current);
    });
    return () => {
      clearTimeout(typingTimer.current);
      connection.disconnect();
      setSocket(null);
    };
  }, [ready, user]);

  useEffect(() => {
    if (!socket || !socketConnected || !selectedId) return;
    socket.emit("conversation:join", { conversationId: selectedId }, (result) => {
      if (result?.error) setError(result.error);
      if (result?.onlineUsers && activeConversation?.participant) {
        const isOnline = result.onlineUsers.includes(activeConversation.participant.id);
        setConversationDetails((current) => current?.id === selectedId
          ? { ...current, participant: { ...current.participant, isOnline } }
          : current);
      }
    });
  }, [socket, socketConnected, selectedId, activeConversation?.participant?.id]);

  useEffect(() => {
    if (!ready || !user || !selectedId) {
      setConversationDetails(null);
      setMessages([]);
      setNextCursor(null);
      return;
    }
    let active = true;
    setLoadingMessages(true);
    setError("");
    Promise.all([
      apiRequest(`/chat/conversations/${selectedId}`),
      apiRequest(`/chat/conversations/${selectedId}/messages?limit=30`),
    ])
      .then(async ([conversationResult, messageResult]) => {
        if (!active) return;
        setConversationDetails(conversationResult.conversation);
        setMessages(messageResult.messages);
        setNextCursor(messageResult.nextCursor);
        await apiRequest(`/chat/conversations/${selectedId}/read`, { method: "POST" });
        if (active) {
          setConversations((current) => current.map((conversation) =>
            conversation.id === selectedId ? { ...conversation, unreadCount: 0 } : conversation
          ));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });
    return () => { active = false; };
  }, [ready, user, selectedId]);

  useEffect(() => {
    if (!loadingOlder) messageEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, loadingOlder]);

  function selectConversation(conversationId) {
    setError("");
    setSelectedId(conversationId);
    router.push(`/messages?conversation=${encodeURIComponent(conversationId)}`, { scroll: false });
  }

  async function loadOlder() {
    if (!nextCursor || loadingOlder || !selectedId) return;
    setLoadingOlder(true);
    try {
      const result = await apiRequest(
        `/chat/conversations/${selectedId}/messages?limit=30&before=${encodeURIComponent(nextCursor)}`
      );
      setMessages((current) => [...result.messages, ...current]);
      setNextCursor(result.nextCursor);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  function handleDraftChange(event) {
    const value = event.target.value;
    setDraft(value);
    if (socket?.connected && selectedId) {
      socket.emit("typing", { conversationId: selectedId, isTyping: Boolean(value.trim()) });
    }
  }

  function handleFiles(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (attachments.length + selected.length > 3) {
      setError("Attach up to three images to a message.");
      return;
    }
    if (selected.some((file) => !["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError("Choose JPG or PNG images no larger than 5 MB each.");
      return;
    }
    setError("");
    setAttachments((current) => [...current, ...selected]);
  }

  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && !attachments.length) || !selectedId || sending || activeConversation?.isBlocked) return;
    setSending(true);
    setError("");
    try {
      let message;
      if (attachments.length) {
        const body = new FormData();
        body.append("text", text);
        attachments.forEach((file) => body.append("images", file));
        const result = await apiRequest(`/chat/conversations/${selectedId}/messages`, {
          method: "POST",
          body,
        });
        message = result.message;
      } else if (socket?.connected) {
        message = await new Promise((resolve, reject) => {
          socket.timeout(8000).emit("message:send", { conversationId: selectedId, text }, (timeoutError, result) => {
            if (timeoutError) return reject(new Error("Chat connection timed out. Please try again."));
            if (result?.error) return reject(new Error(result.error));
            return resolve(result.message);
          });
        });
      } else {
        const result = await apiRequest(`/chat/conversations/${selectedId}/messages`, {
          method: "POST",
          body: JSON.stringify({ text }),
        });
        message = result.message;
      }
      setMessages((current) => appendUnique(current, message));
      setDraft("");
      setAttachments([]);
      socket?.emit("typing", { conversationId: selectedId, isTyping: false });
      await refreshConversations();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  }

  async function toggleBlock() {
    if (!activeConversation) return;
    const action = activeConversation.isBlocked ? "unblock" : "block";
    try {
      const result = await apiRequest(`/chat/conversations/${selectedId}/${action}`, { method: "POST" });
      const isBlocked = Boolean(result.blocked);
      setConversationDetails((current) => ({ ...current, isBlocked }));
      setConversations((current) => current.map((conversation) =>
        conversation.id === selectedId ? { ...conversation, isBlocked } : conversation
      ));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function reportUser() {
    try {
      await apiRequest(`/chat/conversations/${selectedId}/report`, {
        method: "POST",
        body: JSON.stringify({ reason: reportReason }),
      });
      setError("Report submitted. Our team will review it.");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  if (!ready) {
    return <div className="page-container messages-loading"><LoaderCircle className="spinner" size={22} /> Checking your sign-in...</div>;
  }
  if (!user) {
    return (
      <section className="page-container messages-auth">
        <MessageCircle size={30} />
        <h1>Your neighborhood conversations</h1>
        <p>Sign in to contact item reporters and view your messages.</p>
        <Link className="button button-primary" href="/login?next=/messages">Sign in</Link>
      </section>
    );
  }

  return (
    <section className="page-container messages-page">
      <div className={`messages-layout ${selectedId ? "has-selection" : ""}`}>
        <aside className="conversation-sidebar">
          <div className="messages-heading">
            <div><span className="eyebrow">Your inbox</span><h1>Messages</h1></div>
            <span className={`connection-indicator ${socketConnected ? "connected" : ""}`} title={socketConnected ? "Live chat connected" : "Connecting to live chat"} />
          </div>
          {error && <div className="notice notice-error messages-notice" role="alert">{error}</div>}
          {loadingList ? (
            <div className="messages-list-state"><LoaderCircle className="spinner" size={20} /> Loading conversations...</div>
          ) : conversations.length ? (
            <div className="conversation-list">
              {conversations.map((conversation) => (
                <button
                  type="button"
                  className={`conversation-row ${selectedId === conversation.id ? "selected" : ""}`}
                  key={conversation.id}
                  onClick={() => selectConversation(conversation.id)}
                >
                  <span className="conversation-avatar"><UserRound size={19} /><i className={conversation.participant?.isOnline ? "online" : ""} /></span>
                  <span className="conversation-row-copy">
                    <span className="conversation-row-title"><strong>{conversation.participant?.name || "Neighbor"}</strong><time>{conversation.lastMessageAt ? messageTime(conversation.lastMessageAt) : ""}</time></span>
                    <span className="conversation-item-name">{conversation.item?.name || "Item report"}</span>
                    <span className="conversation-row-preview">{conversation.lastMessage || "Start a conversation"}</span>
                  </span>
                  {conversation.unreadCount > 0 && <span className="unread-badge">{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="messages-empty-list">
              <span className="empty-icon"><MessageCircle size={23} /></span>
              <h2>No conversations yet</h2>
              <p>Open an item report and contact its owner to start a chat.</p>
              <Link href="/lost-items">Browse reports</Link>
            </div>
          )}
        </aside>

        <div className="chat-panel">
          {selectedId && activeConversation ? (
            <>
              <header className="chat-header">
                <button type="button" className="chat-back-button" onClick={() => selectConversation("")} aria-label="Back to conversations"><ArrowLeft size={18} /></button>
                <span className="conversation-avatar chat-avatar"><UserRound size={19} /><i className={activeConversation.participant?.isOnline ? "online" : ""} /></span>
                <div className="chat-header-title">
                  <strong>{activeConversation.participant?.name || "Neighbor"}</strong>
                  <span>{activeConversation.participant?.isOnline ? "Online" : "Offline"} · <Link href={`/items/${activeConversation.item?.id}`}>{activeConversation.item?.name || "Item report"}</Link></span>
                </div>
                <label className="chat-report-select">
                  <span className="visually-hidden">Report reason</span>
                  <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} aria-label="Report reason">
                    <option value="spam">Spam</option>
                    <option value="harassment">Harassment</option>
                    <option value="inappropriate">Inappropriate</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <button type="button" className="chat-icon-button" onClick={reportUser} title="Report user" aria-label="Report user"><ShieldAlert size={18} /></button>
                <button type="button" className="chat-icon-button" onClick={toggleBlock} title={activeConversation.isBlocked ? "Unblock user" : "Block user"} aria-label={activeConversation.isBlocked ? "Unblock user" : "Block user"}>
                  {activeConversation.isBlocked ? <ShieldCheck size={18} /> : <X size={18} />}
                </button>
              </header>
              <div className="chat-context">
                <span>Conversation about</span>
                <Link href={`/items/${activeConversation.item?.id}`}>{activeConversation.item?.name || "this item"}</Link>
              </div>
              <div className="chat-messages" aria-live="polite">
                {nextCursor && <button className="load-older-button" type="button" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder ? "Loading..." : "Load earlier messages"}</button>}
                {loadingMessages ? (
                  <div className="messages-list-state"><LoaderCircle className="spinner" size={20} /> Loading messages...</div>
                ) : messages.length ? messages.map((message) => {
                  const ownMessage = message.senderId === user.id;
                  return (
                    <article className={`message-row ${ownMessage ? "own-message" : ""}`} key={message.id}>
                      <div className="message-bubble">
                        {message.text && <p>{message.text}</p>}
                        {message.attachments.map((attachment) => (
                          <div className="message-attachment" key={attachment.id}>
                            <ChatAttachmentImage attachment={attachment} />
                          </div>
                        ))}
                        <span className="message-meta">{messageTime(message.createdAt)}{ownMessage && <small>{message.readAt ? "Read" : "Sent"}</small>}</span>
                      </div>
                    </article>
                  );
                }) : (
                  <div className="chat-first-message"><MessageCircle size={26} /><p>Say hello and coordinate a safe handoff.</p></div>
                )}
                {typing && <div className="typing-indicator">{activeConversation.participant?.name || "Neighbor"} is typing…</div>}
                <div ref={messageEndRef} />
              </div>
              {error && <div className="notice notice-error chat-error" role="alert">{error}</div>}
              {activeConversation.isBlocked ? (
                <div className="chat-blocked-notice">Messaging is blocked for this conversation.</div>
              ) : (
                <form className="message-composer" onSubmit={sendMessage}>
                  {attachments.length > 0 && (
                    <div className="pending-attachments">
                      {attachments.map((file, index) => (
                        <span key={`${file.name}-${index}`}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))}><X size={13} /></button></span>
                      ))}
                    </div>
                  )}
                  <div className="composer-row">
                    <button className="chat-icon-button attachment-button" type="button" onClick={() => fileInputRef.current?.click()} aria-label="Attach images" title="Attach JPG or PNG images"><ImagePlus size={19} /></button>
                    <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple onChange={handleFiles} />
                    <textarea
                      value={draft}
                      onChange={handleDraftChange}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                      maxLength={2000}
                      rows={1}
                      placeholder="Write a message..."
                      aria-label="Message"
                    />
                    <button className="button button-primary send-message-button" type="submit" disabled={sending || (!draft.trim() && !attachments.length)} aria-label="Send message">
                      {sending ? <LoaderCircle className="spinner" size={17} /> : <Send size={17} />}
                    </button>
                  </div>
                  <small>Never share sensitive account details. Arrange handoffs in a public place.</small>
                </form>
              )}
            </>
          ) : (
            <div className="chat-no-selection">
              <span className="empty-icon"><MessageCircle size={26} /></span>
              <h2>Choose a conversation</h2>
              <p>Select a neighbor’s chat or start one from an item report.</p>
              <Link href="/lost-items">Browse items</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
