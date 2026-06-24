import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Filter,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
  Send,
} from "lucide-react";
import Button from "../UI/button";
import { getChat, sendChatMessage } from "../../services/api";
import { resolveBackendAssetUrl } from "../../utils/backendAssetUrl";

function initialsFor(name = "") {
  return String(name || "User")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";
}

function formatContactTime(value) {
  const date = new Date(String(value || "").replace(" ", "T"));

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();

  if (sameDay) {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
  }).format(date);
}

function formatMessageTime(value) {
  const date = new Date(String(value || "").replace(" ", "T"));

  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
}

function Avatar({ contact, size = "md" }) {
  const imageUrl = resolveBackendAssetUrl(contact?.profileImage);
  const sizeClass = size === "lg" ? "h-12 w-12 text-base" : "h-10 w-10 text-sm";
  const name = contact?.name || contact?.username || "User";

  return (
    <div className={`${sizeClass} grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-200 font-bold text-slate-600`}>
      {imageUrl ? (
        <img src={imageUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span>{initialsFor(name)}</span>
      )}
    </div>
  );
}

function EmptyConversation({ contacts, onStart }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 text-center">
      <div className="relative mb-7 h-24 w-24">
        <div className="absolute left-1 top-7 rounded-lg bg-blue-600 px-4 py-2 shadow-lg">
          <span className="block h-1.5 w-10 rounded-full bg-white" />
          <span className="mt-1.5 block h-1.5 w-7 rounded-full bg-white/80" />
        </div>
        <div className="absolute right-0 top-2 grid h-16 w-16 place-items-center rounded-xl border-2 border-slate-900 bg-white shadow-sm">
          <MessageSquareText size={34} className="text-slate-900" />
        </div>
        <div className="absolute bottom-0 right-4 grid h-12 w-12 place-items-center rounded-xl border-2 border-slate-900 bg-white shadow-sm">
          <MessageCircle size={26} className="text-slate-900" />
        </div>
      </div>
      <h2 className="m-0 max-w-[360px] text-2xl font-semibold leading-tight text-slate-950">
        Message someone and chat right now!
      </h2>
      <Button className="mt-7 min-w-[170px] rounded-full" disabled={!contacts.length} onClick={onStart}>
        Send Message
      </Button>
    </div>
  );
}

export default function BubbleChat({ user }) {
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeContact, setActiveContact] = useState(null);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);

  const loadChat = useCallback(async (contactId = selectedContactId) => {
    try {
      const result = await getChat(contactId);
      const nextContacts = result.contacts || [];

      setContacts(nextContacts);
      setMessages(result.messages || []);
      setActiveContact(result.activeContact || nextContacts.find((contact) => String(contact.id) === String(contactId)) || null);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load messages.");
    } finally {
      setLoading(false);
    }
  }, [selectedContactId]);

  useEffect(() => {
    setLoading(true);
    loadChat();
  }, [loadChat]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      loadChat();
    }, 10000);

    return () => window.clearInterval(intervalId);
  }, [loadChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, selectedContactId]);

  const filteredContacts = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();

    return contacts.filter((contact) => {
      const matchesSearch = !search || [
        contact.name,
        contact.username,
        contact.email,
        contact.role,
        contact.lastMessage,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));
      const matchesUnread = !unreadOnly || Number(contact.unreadCount || 0) > 0;

      return matchesSearch && matchesUnread;
    });
  }, [contacts, searchQuery, unreadOnly]);

  const handleSelectContact = (contact) => {
    setSelectedContactId(contact.id);
    setActiveContact(contact);
    setMessages([]);
  };

  const handleStartMessage = () => {
    const firstContact = filteredContacts[0] || contacts[0];

    if (firstContact) {
      handleSelectContact(firstContact);
    }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();

    const messageText = draft.trim();
    const receiverId = activeContact?.id || selectedContactId;

    if (!receiverId || messageText === "") {
      return;
    }

    setSending(true);
    try {
      const result = await sendChatMessage(receiverId, messageText);
      setDraft("");
      setContacts(result.contacts || []);
      setMessages(result.messages || []);
      setActiveContact(result.activeContact || activeContact);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid h-full grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-r border-slate-200 bg-white">
          <div className="flex min-h-14 items-center justify-between border-b border-slate-100 px-4">
            <h1 className="m-0 text-sm font-semibold text-slate-950">Message</h1>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                aria-label="Start message"
                onClick={handleStartMessage}
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                aria-label="More message options"
              >
                <MoreHorizontal size={17} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
            <button
              type="button"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              aria-label="Start new message"
              onClick={handleStartMessage}
            >
              <Plus size={15} />
            </button>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search message..."
                className="h-9 w-full rounded-lg border border-transparent bg-slate-50 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-200 focus:bg-white focus:ring-2 focus:ring-blue-100"
                aria-label="Search messages"
              />
            </div>
            <button
              type="button"
              className={`grid h-8 w-8 place-items-center rounded-lg transition ${
                unreadOnly
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
              aria-label="Show unread messages"
              onClick={() => setUnreadOnly((current) => !current)}
            >
              <Filter size={15} />
            </button>
          </div>

          {error ? (
            <p className="m-0 border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700">
              {error}
            </p>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <p className="m-0 px-4 py-5 text-sm text-slate-500">Loading messages...</p>
            ) : filteredContacts.length > 0 ? (
              filteredContacts.map((contact) => {
                const active = String(contact.id) === String(activeContact?.id || selectedContactId);
                const unreadCount = Number(contact.unreadCount || 0);

                return (
                  <button
                    type="button"
                    key={contact.id}
                    onClick={() => handleSelectContact(contact)}
                    className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition ${
                      active ? "bg-blue-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <Avatar contact={contact} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-950">
                        {contact.name || contact.username || "User"}
                      </span>
                      <span className="mt-1 block truncate text-xs text-slate-500">
                        {contact.lastMessage || contact.role || "No messages yet"}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {formatContactTime(contact.lastMessageAt)}
                      </span>
                      {unreadCount > 0 ? (
                        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold text-white">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="m-0 px-4 py-5 text-sm text-slate-500">No messages found.</p>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 flex-col bg-white">
          {activeContact ? (
            <>
              <header className="flex min-h-16 items-center gap-3 border-b border-slate-200 px-5">
                <Avatar contact={activeContact} size="lg" />
                <div className="min-w-0">
                  <h2 className="m-0 truncate text-base font-semibold text-slate-950">
                    {activeContact.name || activeContact.username || "User"}
                  </h2>
                  <p className="m-0 mt-1 truncate text-xs text-slate-500">
                    {[activeContact.role, activeContact.division].filter(Boolean).join(" - ") || activeContact.email}
                  </p>
                </div>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-5 py-5">
                {messages.length > 0 ? (
                  <div className="grid gap-3">
                    {messages.map((message) => (
                      <div
                        key={message.id}
                        className={`flex ${message.mine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[72%] rounded-2xl px-4 py-2.5 shadow-sm ${
                            message.mine
                              ? "rounded-br-md bg-blue-600 text-white"
                              : "rounded-bl-md border border-slate-200 bg-white text-slate-900"
                          }`}
                        >
                          <p className="m-0 whitespace-pre-wrap text-sm leading-6">{message.messageText}</p>
                          <p className={`m-0 mt-1 text-[11px] ${message.mine ? "text-blue-100" : "text-slate-400"}`}>
                            {formatMessageTime(message.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                    <span ref={messagesEndRef} />
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center text-center text-sm text-slate-500">
                    Start the conversation with {activeContact.name || activeContact.username || "this user"}.
                  </div>
                )}
              </div>

              <form onSubmit={handleSendMessage} className="flex items-end gap-3 border-t border-slate-200 bg-white px-5 py-4">
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={`Message ${activeContact.name || activeContact.username || "user"}...`}
                  className="min-h-11 max-h-32 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  rows={1}
                />
                <Button type="submit" icon={Send} loading={sending} disabled={!draft.trim()}>
                  Send
                </Button>
              </form>
            </>
          ) : (
            <EmptyConversation contacts={contacts} onStart={handleStartMessage} />
          )}
        </div>
      </div>
    </section>
  );
}
