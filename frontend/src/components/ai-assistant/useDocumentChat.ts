import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import type { ChatMessage, Conversation } from '../../types';

// Mounted once per PDF. A late reply for a previous PDF cannot update this chat.
export function useDocumentChat(documentId?: string) {
  const [chats, setChats] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [pending, setPending] = useState<ChatMessage | null>(null);
  const [busy, setBusy] = useState(!!documentId);
  const [error, setError] = useState('');
  const composer = useRef<HTMLInputElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const active = chats.find(chat => chat.id === activeId);
  const messages = active?.messages ?? [];

  useEffect(() => {
    if (!documentId) return;
    let mounted = true;
    api.getConversations(documentId).then(items => {
      if (!mounted) return;
      setChats(items);
      setActiveId(items[0]?.id ?? '');
    }).catch(() => {
      if (mounted) setError('Could not load chat history. Reopen this PDF to retry.');
    }).finally(() => { if (mounted) setBusy(false); });
    return () => { mounted = false; };
  }, [documentId]);

  useEffect(() => {
    const box = transcript.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [activeId, messages.length, pending]);

  function selectChat(id: string) {
    setActiveId(id);
    setChatInput('');
    setError('');
    composer.current?.focus();
  }

  async function clearChat() {
    if (!documentId || !active || busy || pending) return;
    if (!window.confirm('Clear this chat? All messages in this conversation will be permanently deleted.')) return;
    setBusy(true);
    try {
      await api.clearConversation(documentId, active.id);
      setChats(previous => previous.filter(chat => chat.id !== active.id));
      selectChat('');
    } catch {
      setError('Could not clear this chat. Please try again.');
    } finally { setBusy(false); }
  }

  async function handleSendMessage(event: React.FormEvent) {
    event.preventDefault();
    const content = chatInput.trim();
    if (!documentId || !content || busy || pending) return;
    const user: ChatMessage = { id: crypto.randomUUID(), role: 'user', content, created_at: new Date().toISOString() };
    setError('');
    setChatInput('');
    setPending(user);
    try {
      const result = await api.sendChatMessage(documentId, content, active?.id);
      const reply: ChatMessage = {
        id: crypto.randomUUID(), role: 'assistant', content: result.answer,
        citations: result.citations, created_at: new Date().toISOString(),
      };
      const chat = {
        id: result.conversation_id, title: active?.title ?? content.slice(0, 72),
        messages: [...messages, user, reply],
      };
      setChats(previous => [chat, ...previous.filter(item => item.id !== chat.id)]);
      setActiveId(chat.id);
    } catch {
      setChatInput(content);
      setError('Could not send your message. Please try again.');
    } finally { setPending(null); }
  }

  return {
    chats, activeId, selectChat, clearChat, composer, transcript, error,
    messages: pending ? [...messages, pending] : messages,
    chatInput, setChatInput, handleSendMessage,
    chatLoading: !!pending, disabled: busy || !!pending || !documentId,
  };
}
